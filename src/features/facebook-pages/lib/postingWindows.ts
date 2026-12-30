import type { FacebookPost } from "../../../types/facebookVia.js";
import { published, isLink } from "./marketingAnalytics.js";
import { actualLayout } from "./photoLayouts.js";
import { scanKey } from "./smartScan.js";

const minute = 60000;
export const preparation = 45,
  spacing = 90;
export const minuteOf = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
const clock = (m: number) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
export function holdsLink(p: FacebookPost) {
  return isLink(p) || (p.status !== "posted" && /\[LINK_BLOG\]/i.test(p.comment || ""));
}
export function commitments(posts: readonly FacebookPost[], date: string) {
  const start = Date.parse(date + "T00:00:00+07:00");
  const seen = new Set<string>();
  const entries = posts.flatMap((p) => {
    if (p.status !== "posted" && p.status !== "scheduled" && p.status !== "draft") return [];
    const at = p.status === "posted" ? published(p) : Date.parse(p.scheduledAt || "");
    const m = (at - start) / minute;
    if (!Number.isFinite(m) || m < -spacing || m >= 1440 + spacing) return [];
    const id = scanKey(p.postUrl) || p.folderName;
    if (id && seen.has(id)) return [];
    if (id) seen.add(id);
    const imageSourceMode = p.publishedWithoutImage ? undefined : p.imageSourceMode ?? (p.isAiImage ? "AI use, type unknown" : undefined);
    return [{ minute: m, album: !p.publishedWithoutImage && actualLayout(p) === "L10", status: p.status, imageSourceMode, link: holdsLink(p), pair: !p.publishedWithoutImage && p.layoutId && p.imageStyle ? p.layoutId + ":" + p.imageStyle : undefined }];
  });
  const day = entries.filter((x) => x.minute >= 0 && x.minute < 1440);
  return { busy: entries.map((x) => x.minute), count: day.length, hasAi: day.some((x) => x.imageSourceMode === "AI_GENERATED"), links: day.filter((x) => x.link).length, booked: day.map((x) => ({ ...x, time: clock(Math.floor(x.minute)) })) };
}
// Existing posts stay fixed. Pick the earliest free slot in each run, leaving
// one non-link post between placements, including previously scheduled links.
export function separatedLinkSlots(booked: readonly {minute:number; link:boolean}[], times: readonly string[], limit: number) {
  const slots = [
    ...booked.map(p => ({ minute: p.minute, link: p.link, candidate: false })),
    ...times.map(time => ({ minute: minuteOf(time), link: false, candidate: true })),
  ].sort((a,b) => a.minute - b.minute);
  const selected: string[] = [];
  for (const [i, slot] of slots.entries()) {
    if (selected.length >= limit) break;
    if (!slot.candidate || slots[i-1]?.link || slots[i+1]?.link) continue;
    slot.link = true;
    selected.push(clock(slot.minute));
  }
  return selected;
}
// Only new placements are movable. Two pre-existing links never invalidate an unrelated addition.
export function linksSeparated(booked: readonly {minute:number; link:boolean}[], additions: readonly {timeVn:string; isLinkSlot:boolean}[]) {
  const all = [...booked.map(p => ({minute:p.minute, link:p.link, added:false})),
    ...additions.map(p => ({minute:minuteOf(p.timeVn), link:p.isLinkSlot, added:true}))].sort((a,b) => a.minute-b.minute);
  return !all.some((p,i) => p.link && all[i-1]?.link && (p.added || all[i-1].added));
}

export function fitsWindow(m: number, date: string, now: number, busy: readonly number[]) {
  return m >= 420 && m <= 1410 && Date.parse(date + "T00:00:00+07:00") + m * minute >= now + preparation * minute && busy.every((t) => Math.abs(t - m) >= spacing);
}
// Sports test slot at 00:30 VN (US evening), outside the normal 07:00–23:30 window.
export const nightTrialMinute = 30;
export function fitsNightTrial(date: string, now: number, busy: readonly number[]) {
  return Date.parse(date + "T00:00:00+07:00") + nightTrialMinute * minute >= now + preparation * minute && busy.every((t) => Math.abs(t - nightTrialMinute) >= spacing);
}
export function capacity(date: string, now: number, busy: readonly number[]) {
  let count = 0;
  for (let m = 420; m <= 1410; m += 15)
    if (fitsWindow(m, date, now, busy)) {
      count++;
      m += spacing - 15;
    }
  return count;
}
// Evaluate the audience's local hour on the actual date, including daylight saving.
export function audienceNight(date: string, zone?: string) {
  const start = Date.parse(date + "T00:00:00+07:00");
  const fmt = zone ? new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", hourCycle: "h23" }) : null;
  return (m: number) => {
    if (!fmt) return false;
    const hour = Number(fmt.format(start + m * minute));
    return hour < 7 || hour >= 23;
  };
}
// First minimize overnight slots, then balance preferred hours and spacing.
export function planTimes(total: number, date: string, now: number, busy: readonly number[] = [], preferred?: number[], zone?: string, preferredGap = spacing) {
  const defaults = [[1080], [510, 1080], [450, 1080, 1350], [510, 750, 1080, 1335]][total - 1];
  if (!defaults) throw new Error("Số bài không hợp lệ.");
  const targets = preferred ?? defaults;
  const isNight = audienceNight(date, zone);
  // Keep the best schedule for each ending minute: a later slot can change the gap cost.
  const candidates: number[] = [];
  for (let m = 420; m <= 1410; m += 15) if (fitsWindow(m, date, now, busy)) candidates.push(m);
  const gapCost = (gap: number) => {
    const shortfall = Math.max(0, preferredGap - gap);
    return shortfall + (shortfall * shortfall) / 25;
  };
  const penalties = candidates.map((m) => {
    const overnight = isNight(m);
    const nearest = busy.reduce((min, t) => Math.min(min, Math.abs(t - m)), Infinity);
    return { overnight: overnight ? 1 : 0, cost: gapCost(nearest) };
  });
  type Schedule = { overnights: number; cost: number; times: number[] };
  let previous: Schedule[] = [{ overnights: 0, cost: 0, times: [] }];
  for (let i = 0; i < total; i++) {
    const next: Schedule[] = [];
    for (const [index, m] of candidates.entries()) {
      let winner: Schedule | undefined;
      let cost = Infinity;
      for (const prev of previous) {
        const gap = m - (prev.times.at(-1) ?? -Infinity);
        if (gap < spacing) continue;
        const candidate = prev.cost + gapCost(gap);
        if (!winner || prev.overnights < winner.overnights || (prev.overnights === winner.overnights && candidate < cost)) {
          winner = prev;
          cost = candidate;
        }
      }
      if (winner) next.push({ overnights: winner.overnights + penalties[index].overnight, cost: cost + Math.abs(m - targets[i]) + penalties[index].cost, times: [...winner.times, m] });
    }
    previous = next;
  }
  const result = previous.sort((a, b) => a.overnights - b.overnights || a.cost - b.cost)[0];
  if (!result) throw new Error("Không đủ thời gian đăng. Hãy chọn ngày khác.");
  return result.times.map(clock);
}
