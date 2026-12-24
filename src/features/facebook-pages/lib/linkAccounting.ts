import type { FacebookPost, PageDevelopment, PageGrowthMode } from "../../../types/facebookVia.js";
import { decision, ladderLinks, linkType, published } from "./marketingAnalytics.js";
import { topicProfile } from "./topicProfiles.js";
import { developmentSchedule } from "./pageDevelopment.js";
import { vnPlanDate } from "./pageAnalysisOptions.js";
import { holdsLink } from "./postingWindows.js";
import { scanKey, linkTiming } from "./smartScan.js";

// Web publication is an estimate only. Never copy it into metrics.web.linkedAt.
export function publicationStamp(current: { publishedAt?: string; markedAt?: string }, before: string, after: string, provided: string | undefined, now: string) {
  if (after !== "uploaded" || before === "uploaded" || current.publishedAt || current.markedAt) return {};
  if (provided && (!Number.isFinite(Date.parse(provided)) || Date.parse(provided) > Date.parse(now))) throw new Error("Giờ đăng web không hợp lệ");
  return { markedAt: now, ...(provided ? { publishedAt: new Date(provided).toISOString() } : {}) };
}
export function webTime(post: FacebookPost, now = Date.now()) {
  const at = post.blogPublishedAt || post.blogMarkedAt;
  if (post.blogStatus !== "uploaded" || !at || !(Date.parse(at) <= now)) return;
  return { at, source: post.blogPublishedAt ? "published" : "marked", usable: post.status === "posted" && Date.parse(at) >= published(post) };
}

export function linkBudget(posts: readonly FacebookPost[], date: string, now: number, mode: PageGrowthMode, previous?: PageDevelopment, baseline = decision(posts, now), restartLaunch = false, topic?: string) {
  const schedule = developmentSchedule(posts, { mode, targetDate: date, restartLaunch, topic }, previous, now, false, baseline);
  // Auto follows the link ladder; manual modes and custom counts keep the user's choice.
  const limit = (schedule.day ?? 1) < 1 ? 0 : (schedule.mix?.links ?? Math.min(baseline.quota, ladderLinks(baseline, date, topicProfile(topic).maxRung)));
  const placed = new Set<string>(),
    reserved = new Set<string>(),
    unknown = new Set<string>(),
    untimed = new Set<string>();
  const dayOf = (at: number) => (Number.isFinite(at) ? vnPlanDate(at) : "");
  const actualDays = new Map<string, string>();
  const key = (p: FacebookPost) => scanKey(p.postUrl) || p.id || p.folderName || String(p.order);
  for (const p of posts) {
    if (p.status !== "posted" || (!p.metrics.web?.linkedAt && p.metrics.web?.delay == null)) continue;
    const time = linkTiming(p, now);
    if (time) actualDays.set(key(p), dayOf(Date.parse(time.at)));
  }
  for (const p of posts) {
    if (p.status !== "posted" && p.status !== "scheduled" && p.status !== "draft") continue;
    const id = key(p),
      actual = actualDays.get(id);
    if (actual) {
      if (actual === date) placed.add(id);
      continue;
    }
    if (dayOf(p.status === "posted" ? published(p) : Date.parse(p.scheduledAt || "")) !== date) continue;
    if (holdsLink(p)) {
      if (p.status !== "posted") reserved.add(id);
      else {
        placed.add(id);
        untimed.add(id);
      }
    } else if (linkType(p) === "Chưa rõ") unknown.add(id);
  }
  for (const id of placed) {
    reserved.delete(id);
    unknown.delete(id);
  }
  for (const id of reserved) unknown.delete(id);
  const used = placed.size + reserved.size;
  return { baseLimit: baseline.quota, limit, placed: placed.size, reserved: reserved.size, unknown: unknown.size, countedByPostDayWithoutExactTime: untimed.size, used, remaining: Math.max(0, limit - used), mode, day: schedule.day };
}
export function budgetLabel(b: ReturnType<typeof linkBudget>, en = false) {
  const detail = (b.unknown ? (en ? " · Unknown " : " · Chưa rõ ") + b.unknown : "") + (b.countedByPostDayWithoutExactTime ? (en ? " · Counted by post date " : " · Tạm tính theo ngày đăng ") + b.countedByPostDayWithoutExactTime : "");
  return (en ? `Base ${b.baseLimit} · Mode limit ${b.limit} · Linked ${b.placed} · Reserved ${b.reserved} · Remaining ${b.remaining}` : `Mức nền ${b.baseLimit} · Theo chế độ ${b.limit} · Đã gắn ${b.placed} · Đã xếp ${b.reserved} · Còn ${b.remaining}`) + detail;
}
