import type { FacebookPost, PageGrowthMode } from "../../../types/facebookVia.js";

import { day, decision, linkType, median, period, published } from "./marketingAnalytics.js";
import { vnPlanDate } from "./pageAnalysisOptions.js";
import { layoutStyles, type LayoutId, type Treatment } from "./photoLayouts.js";
import { checkpoint } from "./smartScan.js";
import { commitments, separatedLinkSlots } from "./postingWindows.js";
import { engagementBait } from "./engagementBait.js";
import { topicProfile } from "./topicProfiles.js";

type Pair = `${LayoutId}:${Treatment}`;
export const formats = {
  // L05:CLEAN: the reference Pages' winning shape (three big photos of one star, no text, one-line caption).
  Q: ["Direct question about a person or situation", "comments", ["L01:QUESTION","L02:QUESTION","L16:OVERLAY","L05:CLEAN"]],
  C: ["Community memory or fan experience", "comments", ["L02:SIGN","L02:QUESTION","L16:OVERLAY"]],
  V: ["Compare, predict or choose. Score predictions require OVERLAY. Use nine real options for L09.", "comments", ["L04:MATCHUP","L09:INFO","L20:INFO","L16:OVERLAY"]],
  E: ["One human moment grounded in an observable detail", "reactions", ["L01:HEADLINE","L21:INFO","L01:CLEAN","L02:CLEAN","L03:CLEAN","L13:CLEAN","L11:QUOTE"]],
  S: ["Standalone story with a turning point", "shares", ["L03:HEADLINE","L01:HEADLINE","L03:CLEAN","L05:CLEAN","L06:CLEAN","L07:CLEAN","L08:CLEAN","L10:CLEAN","L13:CLEAN","L19:INFO","L22:INFO","L18:INFO","L17:INFO","L21:INFO"]],
  N: ["Verified development or sourced statement", "shares", ["L04:HEADLINE","L12:NEWS","L11:QUOTE","L15:CLEAN","L05:CLEAN","L06:CLEAN"]],
  G: ["Explain one verified detail", "shares", ["L14:INFO","L14:CLEAN","L02:INFO","L06:CLEAN","L19:INFO","L20:INFO","L17:INFO"]],
  I: ["Article explaining a decision or consequence. NEWS only for real news.", "clicks", ["L14:INFO","L14:CLEAN","L06:CLEAN","L12:NEWS","L16:OVERLAY"]],
  J: ["Article adding context to a turning point or verified timeline", "clicks", ["L03:CLEAN","L05:CLEAN","L06:CLEAN","L13:CLEAN","L22:INFO","L19:INFO","L18:INFO"]],
} as const satisfies Record<string, readonly [string,string,readonly Pair[]]>;
export type Role = keyof typeof formats;
export const linkRole = (r: Role) => r === "I" || r === "J";
export const discussion = (r: Role) => r === "Q" || r === "V" || r === "C";

// Columns: sports, music, entertainment, public affairs, general. Each letter is a role, never a fixed layout.
const groups = {nfl:0,soccer:0,basketball:0,baseball:0,sports:0,country:1,music:1,film:2,celebrity:2,entertainment:2,politics:3,news:3,general:4} as const;
type Topic = keyof typeof groups;
const recovery = [["QC","SE","SQ","NQ","QE"],
  ["CE","EQ","ES","GN","CS"],
  ["VS","CS","QE","QG","EQ"],
  ["QE","SQ","SE","NG","QS"],
  ["VQ","ES","EC","GQ","GE"],
  ["CS","QE","CS","NS","CE"],
  ["QE","SE","SQ","QG","QE"]];
const launch = [["CQ","SE","SQ","NQ","QE"],
  ["VE","EC","ES","GN","SQ"],
  ["QS","ES","QE","QG","CS"],
  ["QC","SQ","ES","NG","EQ"],
  ["VG","SE","SV","GQ","GE"],
  ["CE","CS","SQ","NS","QS"],
  ["QV","ES","ES","QN","CE"],
  ["CS","SC","SE","NG","QS"],
  ["QG","EG","QS","QG","CG"],
  ["QI","EJ","EJ","NI","QI"],
  ["VC","SC","SQ","GQ","EC"],
  ["CJ","SI","QI","QJ","CJ"],
  ["VE","CS","ES","NG","GE"],
  ["QS","SE","SQ","QS","QE"]];
const recurring = {
  growth: ["CSV","SCE","SQE","NQG","QSE"],
  traffic: ["QIE","EJC","QJE","GIQ","CIE"],
  steady: ["QEG","SEQ","ESQ","NGQ","EQG"],
  link_push: ["ICJQ","JCIE","JQIE","IQJG","ICJQ"],
};

const examples = [
  "Bears Spirit Hub #8: two opponents. Red Kingdom Wire #5: fan identity over a photo. Lone Star Field #17: fan sign. Transfer the motivation to the actual sport, never the team or slogans.",
  "Golden Hits Rewind #361: private life versus stage, 4853 comments. #124: turning point, 951 shares. #181: recording decision, 731 shares. #72: deeper artist story, 830 shares. Open with a scene or sound, not a generic question.",
  "Behind The Screen #12 and #5 and Silver Veil Stories #21 and #12: visual references only. Exclude their YES prompts from writing. For a still, tell a documented casting choice and its consequence, or a personal gesture and what changed. A short Academy clip opener works only when the clip supplies the scene.",
  "Beyond The Surface #32 and #40: legible question. Golden Aura #3: linked moments. Ask about concrete consequences, never partisan endorsement.",
  "No verified close match. Use a practical issue for this audience. Label any cross-topic transfer as a hypothesis, never invent reference IDs.",
];
export function sampleGuide(topic: Topic, lens?: string) {
  if (groups[topic] === 2 && (lens === "film" || lens === "relationships")) {
    const focus = lens === "film"
      ? "For a still, connect a visible performance detail to a verified production choice. A clip opener only works if the scene is visible."
      : "For a shared photograph, identify a public action and what the other person later said or did. Do not infer private feelings.";
    return "Reference examples (technique only, not news or Page metrics): Behind The Screen #12 and #5 and Silver Veil Stories #21 and #12: visual references only. Exclude their YES prompts from writing. " + focus;
  }
  return "Reference examples (technique only, not news or Page metrics): " + examples[groups[topic]];
}

function automatic(posts: readonly FacebookPost[], now: number, base: ReturnType<typeof decision>) {
  const window = (end: number) => period(posts,7,end).filter(p=>linkType(p)==="0-Link" && !engagementBait(p.caption))
    .flatMap(p=>checkpoint(p,24,now) ?? []);
  if (base.all.measured < 5) return "launch";
  const last = window(now-day), prior = window(now-8*day);
  if (last.length >= 5 && prior.length >= 5) {
    const middle = (a: typeof last, key: "comments"|"shares"|"reactions") => median(a.map(x=>x[key])) ?? 0;
    if (middle(last,"comments") < middle(prior,"comments") && middle(last,"reactions") < middle(prior,"reactions")) return "recovery";
    if (middle(last,"shares") > middle(prior,"shares")) return "growth";
  }
  if (base.quota && base.proof >= 3) return "traffic";
  return "steady";
}

/** A Page whose recent measured posts barely react: median reactions + comments under 5 at the latest scan (3+ posts, 14 days). */
export function coldPage(posts: readonly FacebookPost[], now: number) {
  const recent = period(posts, 14, now).filter(p => p.status === "posted" && p.metrics && !p.metrics.missing?.includes("reactions") && p.metrics.fetchedAt);
  if (recent.length < 3) return false;
  return (median(recent.map(p => (p.metrics.reactions || 0) + (p.metrics.comments || 0))) ?? 0) < 5;
}

// Turn the best non-discussion slot into a link: S/G first, otherwise the last story-like slot.
function toLink(roles: Role[]) {
  let i = roles.findIndex(r=>r==="S" || r==="G");
  if (i < 0) for (let k = roles.length-1; k >= 0; k--) if (!discussion(roles[k]) && !linkRole(roles[k])) { i = k; break; }
  if (i < 0) i = roles.length - 1;
  if (i >= 0) roles[i] = roles[i]==="S" || roles[i]==="E" ? "J" : "I";
}

// Extra launch posts per topic column, in order of preference.
const launchFill: readonly (readonly Role[])[] = [["S","V","E","G","Q"],["S","E","C","G","Q"],["S","E","V","C","G"],["N","G","E","S","Q"],["S","G","E","C","Q"]];
/** Launch volume: 3 posts on days 1–3, then 4, held at 3 while the newest posts fall well behind the ones before. */
export function launchVolume(dayNumber: number, posts: readonly FacebookPost[], now: number) {
  if (dayNumber <= 3) return 3;
  const score = (p: FacebookPost) => {
    if (p.metrics.views && p.metrics.views > 0) return p.metrics.views;
    const s = checkpoint(p, 24, now);
    return s ? s.reactions + s.comments + s.shares : undefined;
  };
  const window = (from: number, to: number) => posts.filter(p => p.status === "posted" && published(p) >= now - from * day && published(p) < now - to * day)
    .map(score).filter((v): v is number => v != null);
  const recent = window(4, 1), before = window(7, 4);
  return recent.length >= 3 && before.length >= 3 && median(recent) < 0.7 * median(before) ? 3 : 4;
}

export function dailyRoles(topic: Topic, mode: PageGrowthMode, date: string, start: string | undefined,
  posts: readonly FacebookPost[], now: number, base: ReturnType<typeof decision>, remaining: number) {
  const col = groups[topic] ?? 4;
  const profile = topicProfile(topic);
  const active = mode === "auto" ? automatic(posts, now, base) : mode;
  // Auto on sparse evidence uses launch day 1: two independent posts, no link.
  const elapsed = mode === "auto" && active === "launch" ? 0 : Math.max(0, Math.round((Date.parse(date)-Date.parse(start || date))/day));
  const index = active === "recovery" ? elapsed % 7 : elapsed;
  const sequence = active === "launch" ? launch[index] : active === "recovery" ? recovery[index] : recurring[active];
  const roles = Array.from(sequence[col]) as Role[];
  if (active === "steady") {
    const counts = new Map<string,number>();
    for (const p of period(posts,30,now)) {
      const d = vnPlanDate(published(p));
      if (d < date) counts.set(d,(counts.get(d) ?? 0)+1);
    }
    const recent = [...counts.keys()].sort().slice(-7).map(d=>counts.get(d)!);
    if (recent.filter(n=>n>=3).length <= recent.length/2 || (mode==="auto" && base.all.measured<5)) roles.length=2;
  }
  if ((active==="steady" || active==="growth") && remaining && base.proof && (mode!=="auto" || base.all.measured>=5)) toLink(roles);
  // Top ladder rung in auto: up to two links on four posts, separated by engagement posts.
  if (mode === "auto" && active !== "launch" && active !== "recovery" && remaining >= 2 && roles.filter(linkRole).length < 2) {
    if (roles.length < 4) roles.push("S");
    toLink(roles);
  }
  if (active === "launch") {
    // Launch link days follow the topic profile; the link budget still gates each test.
    const linkDay = mode !== "auto" && profile.launchLinkDays.includes(index+1);
    for (const [i,r] of roles.entries()) if (linkRole(r) && !linkDay) roles[i] = r === "I" ? "G" : "S";
    if (linkDay && !roles.some(linkRole)) toLink(roles);
    // Manual launch ramps up: more posts give Facebook more chances to test the Page with new people.
    if (mode !== "auto") {
      const target = launchVolume(index + 1, posts, now);
      while (roles.length < target) roles.push(launchFill[col].find(r => !roles.includes(r)) ?? "S");
    }
  }
  if (profile.questionEveryDays > 1) {
    // Music Pages: question posts underperform stories, so cap direct questions.
    const since = Date.parse(date+"T00:00:00+07:00") - (profile.questionEveryDays-1)*day;
    let asked = posts.some(p=>p.status==="posted" && published(p) >= since && published(p) < since + (profile.questionEveryDays-1)*day
      && (p.role ? p.role==="Q" : /\?/.test(p.caption || "")));
    for (const [i,r] of roles.entries()) if (r==="Q") {
      if (asked) roles[i] = roles.includes("S") ? "E" : "S";
      asked = true;
    }
  }
  if (coldPage(posts, now)) {
    // Cold Page: at least half of the non-link posts should be easy to answer.
    const nonLink = roles.filter(r => !linkRole(r));
    const easy = () => roles.filter(r => discussion(r)).length;
    const need = Math.ceil(nonLink.length / 2);
    for (let i = roles.length - 1; i >= 0 && easy() < need; i--) {
      if (linkRole(roles[i]) || discussion(roles[i])) continue;
      roles[i] = profile.questionEveryDays > 1 ? "C" : roles.includes("Q") ? "V" : "Q";
    }
  }
  return {active, cycleDay:active==="recovery" || active==="launch" ? index+1 : undefined, roles};
}

export function allowedPairs(role:Role, documentary:boolean, albumTaken:boolean) {
  return formats[role][2].filter(pair=>{
    const [id,style] = pair.split(":") as [LayoutId,Treatment];
    if (role==="Q" && id==="L05" && documentary) return false; // news questions keep the question on the image
    return !(albumTaken && id==="L10") && layoutStyles(id,documentary).includes(style);
  });
}

export function assignSlots(roles: Role[], booked: ReturnType<typeof commitments>["booked"], times: string[],
  remaining: number, push: boolean, documentary: boolean, albumTaken: boolean, practical = documentary) {
  const open = [...roles];
  // Consume the matching role first. Legacy posts can lack metadata.
  for (const p of [...booked].sort((a,b)=>Number(b.link)-Number(a.link))) {
    let index = open.findIndex(r=>linkRole(r)===p.link && p.pair && (formats[r][2] as readonly string[]).includes(p.pair));
    if (index<0) index = open.findIndex(r=>linkRole(r)===p.link);
    if (open.length) open.splice(Math.max(index,0),1);
  }
  const eligible = open.filter(linkRole).slice(0,remaining);
  const alternate = push || (eligible.length > 0 && booked.some(p => p.link));
  const links = alternate ? separatedLinkSlots(booked,times,eligible.length) :
    times.filter((_,i)=>linkRole(open[i])).slice(0,remaining);
  const others = open.filter(r=>!linkRole(r));
  return times.map((time,i)=>{
    let role = open[i];
    if (alternate) role = links.includes(time) ? eligible.shift()! : others.shift() ?? "Q";
    if (linkRole(role) && !links.includes(time)) {
      // A link role cannot occupy a non-link slot. Prefer the remaining
      // non-link role from the same daily plan before the generic question.
      const fallback = others.shift();
      role = fallback ?? (role === "I" ? "G" : "S");
    }
    const [purpose,metric] = formats[role];
    const focus = practical && role === "C" ? "Ask about one practical experience relevant to the evidence"
      : practical && role === "E" ? "Show one observable detail and its effect"
      : practical && role === "S" ? "Explain a documented change, its context and who or what it affects"
      : purpose;
    return {time,role,purpose:focus,metric,allowedPairs:allowedPairs(role,documentary,albumTaken)};
  });
}
