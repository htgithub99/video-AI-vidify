// Content formats: what kind of story a slot tells. Roles say what a post must achieve (comments,
// shares, clicks); formats keep the Page varied, the way the strongest reference Pages rotate
// tributes, family stories, timelines, news and votes instead of repeating one shape.
import type { FacebookPost, PageGrowthMode } from "../../../types/facebookVia";
import { published } from "./marketingAnalytics.js";
import type { TopicGroup } from "./topicProfiles.js";
import type { EditorialProfile } from "./editorialProfile.js";

export const contentFormats = {
  tribute: ["Tribute", "Say it first: who we lost and when (or how many years ago). Then one story that shows who they were."],
  anniversary: ["Anniversary", "Say it first: what happened and how many years ago today. Then the moment most fans never heard about."],
  birthday: ["Birthday", "Say it first: a warm birthday wish with the full name and age, then one true story or detail fans love."],
  family: ["Family and legacy", "Parents and children, three generations, a child who looks or works like a parent, a family that stood together."],
  friendship: ["Friendship and partnership", "One documented exchange between friends, collaborators, teammates or mentors. Distinguish working together from a confirmed friendship."],
  kindness: ["A concrete act", "Who helped whom, what they actually did and what changed. Check the account and respect privacy."],
  comeback: ["Setback and return", "One verified obstacle and the decision that followed. Avoid private diagnoses, assumed motives and invented triumphs."],
  milestone: ["Milestone", "A specific achievement, award, first appearance or change over time. Show why it mattered without manufacturing an anniversary."],
  then_now: ["Then and now", "Compare two documented moments, performances, versions or places. Explain what changed without judging appearance."],
  field_note: ["Observation", "Explain one observable clue, practical choice or result in its real setting and give the relevant limits."],
  impact: ["Consequences", "Identify who is affected, what changed and what is still uncertain. Separate primary evidence from interpretation."],
  secret: ["Story now public", "Something the person or a major outlet has made public: a hidden struggle, a quiet decision, a surprise reveal. Never rumours."],
  underdog: ["Underestimated", "Someone was told no, too old, too risky or not good enough, and proved it wrong."],
  backstage: ["Behind the scenes", "How a scene, song, play or deal really happened: an improvised line, a near-miss casting, a gamble."],
  project_news: ["Verified update", "A sourced announcement: a new project, a reunion, a sequel, a signing, a return. Say who confirmed it."],
  fan_whatif: ["Fans' what-if", "A casting or matchup fans are asking for, clearly framed as the fans' idea and tied to real news. Without such news ask a memory question instead and record \"memory_question\"."],
  matchup: ["This or that", "Two people, two films, two songs or two moments; readers pick one and say why."],
  vote: ["Vote among many", "Nine choices labelled A–I; make the differences easy to see without demanding a letter."],
  career_timeline: ["Career timeline", "Show career changes through dated milestones. For L20 use exactly nine verified screen roles in year order, each with title, year and character."],
  quote: ["Real quote", "One verified sentence the person said, with when and where, that readers feel."],
  memory_question: ["Memory question", "Invite a connection with one concrete detail, decision or shared experience. Avoid generic first-time prompts."],
  rare_photo: ["Rare photo", "One genuine photo few fans have seen, with the story behind it."],
} as const;
export type ContentFormat = keyof typeof contentFormats;
export const isContentFormat = (v: unknown): v is ContentFormat => typeof v === "string" && Object.hasOwn(contentFormats, v);

// Everyday formats each role can carry, best first. Birthday, anniversary and tribute are never
// rotated in: the event radar gives them to a slot only when there is a real event that day.
const byRole: Record<string, readonly ContentFormat[]> = {
  Q: ["memory_question", "quote", "fan_whatif"],
  C: ["memory_question", "rare_photo"],
  V: ["matchup", "vote", "career_timeline"],
  E: ["rare_photo", "quote", "family", "backstage"],
  S: ["family", "secret", "underdog", "backstage"],
  N: ["project_news"],
  G: ["backstage", "career_timeline", "rare_photo", "underdog"],
  I: ["family", "project_news", "backstage"],
  J: ["family", "project_news", "backstage"],
};
// Formats that do not fit a topic group (public affairs avoids what-ifs and fan votes on people).
const blocked: Record<TopicGroup, readonly ContentFormat[]> = {
  sports: [], music: [], entertainment: [],
  news: ["backstage", "underdog", "fan_whatif", "matchup", "vote", "career_timeline", "birthday", "family", "secret", "rare_photo"],
  general: ["backstage", "underdog", "tribute", "fan_whatif", "secret", "family", "birthday", "career_timeline"],
};

type Lens = EditorialProfile["lens"];
const additional: Record<string, readonly ContentFormat[]> = {
  Q: ["then_now", "friendship", "field_note", "impact"],
  C: ["then_now", "friendship"],
  E: ["kindness", "friendship", "milestone"],
  S: ["friendship", "kindness", "comeback", "milestone", "then_now", "rare_photo", "field_note", "impact"],
  G: ["then_now", "field_note", "impact"],
  I: ["impact", "field_note", "milestone", "kindness", "friendship"],
  J: ["comeback", "then_now", "milestone", "friendship", "kindness", "career_timeline", "impact"],
};
const preferred: Partial<Record<Lens, readonly ContentFormat[]>> = {
  film: ["backstage", "milestone", "friendship", "then_now", "kindness"],
  relationships: ["friendship", "family", "kindness", "then_now"],
  celebrity: ["milestone", "kindness", "family", "comeback"],
  country: ["backstage", "family", "comeback", "friendship"],
  metal: ["backstage", "then_now", "comeback", "friendship"],
  blues: ["then_now", "backstage", "friendship"],
};

// An editorial preference breaks ties only. A recent angle yields to fresh material.
export function formatOptions(role: string, group: TopicGroup, lens?: Lens): ContentFormat[] {
  const base = byRole[role] ?? byRole.S;
  const extra = additional[role] ?? [];
  const documentary = group === "news" || group === "general";
  const practical: ContentFormat[] = documentary && ["S", "G", "E", "I", "J"].includes(role)
    ? ["field_note", "impact", "then_now", "milestone"] : [];
  const options = [...new Set([...base, ...practical, ...extra.filter(f => !documentary || ["impact", "field_note", "then_now", "milestone"].includes(f))])]
    .filter(f => !blocked[group].includes(f) && !(lens === "relationships" && f === "career_timeline"));
  if (!lens) return options;
  if (lens === "relationships" && ["S","E","G","I","J","C","Q"].includes(role)) {
    const bond: ContentFormat[] = role === "Q" || role === "C"
      ? ["friendship","memory_question","then_now","family"]
      : ["friendship","family","kindness","then_now","milestone","rare_photo","comeback","backstage"];
    return bond.filter(f => options.includes(f) || f === "family");
  }
  if (role === "Q") {
    // Keep source-dependent quotes and hypotheticals as alternatives, not the default prompt.
    const questions: ContentFormat[] = documentary ? ["impact", "field_note", "then_now"] : ["memory_question", "then_now", "field_note"];
    return [...new Set([...questions.filter(f => options.includes(f)), ...options])];
  }
  const order: readonly ContentFormat[] = (lens && preferred[lens]) || (documentary ? ["impact", "field_note", "then_now", "project_news"]
    : group === "sports" ? ["comeback", "milestone", "impact", "friendship"] : ["backstage", "milestone", "then_now"]);
  return [...new Set([...order.filter(f => options.includes(f)), ...options])];
}

// Break freshness ties with the editorial objective. Never use mode to override a booking or history.
const objectives: Record<PageGrowthMode, readonly ContentFormat[]> = {
  auto: [],
  launch: ["then_now", "milestone", "memory_question", "field_note", "family"],
  recovery: ["memory_question", "friendship", "rare_photo", "family", "field_note"],
  growth: ["impact", "kindness", "comeback", "field_note", "then_now"],
  steady: ["milestone", "backstage", "friendship", "field_note", "family"],
  traffic: ["then_now", "field_note", "milestone", "backstage", "impact"],
  link_push: ["impact", "then_now", "milestone", "family", "field_note"],
};

export function assignFormats(roles: readonly string[], group: TopicGroup, recent: readonly ContentFormat[], today: readonly ContentFormat[] = [], lens?: Lens, rotation = 0, mode: PageGrowthMode = "auto") {
  const used = [...today];
  return roles.map((role, index) => {
    // A source-dependent question stays in the editor's alternatives until a source exists.
    const options = formatOptions(role, group, lens)
      .filter(f => !lens || role !== "Q" || (f !== "quote" && f !== "fan_whatif"));
    // Research may justify these alternatives later. Avoid implying an announcement or a revelation in advance.
    const evergreen = options.filter(f => !lens || role === "N" ||
      (!["secret","project_news","quote","fan_whatif"].includes(f) && !(lens === "relationships" && f === "backstage")));
    const pool = evergreen.length ? evergreen : options.length ? options : ["memory_question" as ContentFormat];
    const fresh = pool.filter((f) => !used.includes(f));
    const pickFrom = fresh.length ? fresh : pool;
    const count = (f: ContentFormat) => recent.filter((r) => r === f).length;
    const lastSeen = (f: ContentFormat) => recent.lastIndexOf(f);
    const ranked = [...pickFrom].sort((a, b) => count(a) - count(b) || lastSeen(a) - lastSeen(b));
    // Rotate only equally fresh preferences. History always outranks the calendar.
    const tied = ranked.filter(f => count(f) === count(ranked[0]) && lastSeen(f) === lastSeen(ranked[0]));
    const variable = lens && role !== "V" && role !== "N";
    const priority = variable ? objectives[mode].filter(f => tied.includes(f)) : [];
    const favored = priority.slice(0, 2);
    const other = tied.filter(f => !favored.includes(f));
    const offset = Math.floor(rotation / 4) % Math.max(1, other.length);
    // Rotate the rest as well, so a long list never permanently hides the later choices.
    const shortlist = variable
      ? [...favored, ...other.slice(offset), ...other.slice(0, offset)].slice(0, 4)
      : tied.slice(0, 3);
    const chosen = shortlist[(rotation + (variable ? index : 0)) % shortlist.length];
    used.push(chosen);
    return chosen;
  });
}

/** Stable for a Page, day and objective across retries, even before a new Page has any history. */
export function dailyFormats(roles: readonly string[], group: TopicGroup, posts: readonly FacebookPost[], date: string, pageKey: string, lens: Lens, reserved: readonly ContentFormat[] = [], mode: PageGrowthMode = "auto") {
  const day = 86_400_000;
  const start = Date.parse(date + "T00:00:00+07:00");
  const history = posts.flatMap(p => {
    const at = p.status === "posted" ? published(p) : Date.parse(p.scheduledAt || "");
    return isContentFormat(p.contentFormat) && at >= start - 30 * day && at < start + day ? [{ at, format: p.contentFormat }] : [];
  }).sort((a, b) => a.at - b.at);
  const seed = Array.from(pageKey).reduce((n, c) => (31 * n + c.charCodeAt(0)) >>> 0, 0);
  return assignFormats(roles, group, history.filter(p => p.at < start).map(p => p.format),
    [...reserved, ...history.filter(p => p.at >= start).map(p => p.format)], lens, seed + Math.floor(start / day), mode);
}

const topicLabels: Partial<Record<TopicGroup, Partial<Record<ContentFormat, string>>>> = {
  news: {
    project_news: "Identify the authority, dated public record, confirmed change and unresolved questions. Separate a proposal from a decision in force.",
    then_now: "Compare the previous and current rule or situation on the same basis. Give dates and sources.",
    field_note: "Explain one verifiable detail from a primary record. Attribute it and state what it does not establish.",
    milestone: "Identify the documented step, who took it and what remains before implementation.",
    quote: "Attribute an exact statement to its speaker, date and original context. Check the claim separately.",
    memory_question: "Ask one neutral question about the documented change or a practical information need. Avoid partisan premises.",
  },
  general: {
    project_news: "Describe a verified development in this Page's subject, the source and what readers can use.",
    then_now: "Compare two documented stages or versions under comparable conditions. Explain the difference.",
    milestone: "Show a specific turning point in this subject and how to recognize it using evidence.",
    rare_photo: "Use an authentic image to identify an easily missed detail and why it matters.",
    matchup: "Compare two relevant options under the same conditions. Give readers a real reason to choose.",
    quote: "Use the original source and explain the observation in context. Avoid unsupported advice.",
  },
  music: {
    field_note: "Locate an audible detail in a named recording or performance. Verify the version and credits.",
    impact: "Show how one musical choice affected the arrangement, the live performance or a later recording.",
    then_now: "Compare the same passage in two verified versions. Give listeners a specific difference to hear.",
    backstage: "Trace a documented recording, rehearsal or performance choice to something listeners can hear.",
    project_news: "Use a dated announcement by the artist, label or venue. Separate confirmed details from expectations.",
    career_timeline: "Compare dated recordings or performances through a change listeners can hear.",
    fan_whatif: "Use a confirmed music development to ask a clearly hypothetical question about a collaboration or set list.",
  },
  sports: {
    field_note: "Isolate a play or technical detail visible in the footage. Give enough game context to understand it.",
    impact: "Trace a documented decision to a lineup, tactical adjustment or result. Separate outcomes from predictions.",
    then_now: "Compare two plays, games or seasons using the same measure and relevant game context.",
    backstage: "Use a verified practice, roster or coaching decision. Connect it to a specific play or tactical change.",
    project_news: "Check a league, team or athlete announcement. Distinguish an official result or signing from a report.",
    career_timeline: "Compare documented seasons or performances using the same measure and competition context.",
    fan_whatif: "Ground a hypothetical matchup or tactical question in confirmed sports news. Never invent a result.",
  },
};

const lensAngles: Partial<Record<Lens, Partial<Record<ContentFormat, string>>>> = {
  film: {
    field_note: "Point to a small detail in a specific performance, costume or scene that viewers can spot for themselves.",
    impact: "Show what a role or decision changed for the cast, the audience or a later film. Attribute claims about influence.",
    memory_question: "Use one unmistakable detail from a performance to invite a personal recollection.",
    matchup: "Compare two roles, scenes or interpretations through a specific difference in the performances.",
    backstage: "Connect one documented production choice to something viewers can see or hear in a particular scene.",
    friendship: "Show a documented exchange between colleagues and how their paths crossed. Separate the people from their characters.",
    family: "Use a public family recollection that changes how viewers understand the person behind a familiar role.",
    kindness: "Name the person helped and the specific action. Stop at the result they described.",
    milestone: "Start with a role, reunion or public recognition and show what changed for the performer or audience.",
    then_now: "Contrast two performances or career moments through one recognizable detail, without judging appearance.",
    comeback: "Tell how a documented choice brought someone back to the screen. Avoid a manufactured redemption arc.",
    rare_photo: "Use a sourced photograph to reveal a detail about the people, place or period viewers might miss.",
  },
  relationships: {
    family: "Show one family routine or decision from a public account. Include only details the people involved shared.",
    friendship: "Recount one specific exchange between friends or partners. Establish the real relationship from a source.",
    vote: "Compare documented shared traditions or moments. Avoid rating people or relationships.",
    kindness: "Show what one person did for the other and the practical difference it made. Avoid guessing feelings.",
    milestone: "Tell how they met or marked a shared milestone. Check dates and distinguish a partnership from a marriage.",
    then_now: "Connect two public moments in a marriage, family or friendship through a shared habit or choice. Verify the bond.",
    rare_photo: "Identify both people, the occasion and a visible detail. Verify the context without reading emotions into a photograph.",
    comeback: "Use an attributed account of how a partner or friend helped someone return to work or a shared activity.",
    backstage: "Follow a documented encounter at work that mattered to their off-screen relationship.",
    matchup: "Offer two moments or traditions readers can relate to. Never rank couples, marriages or personal worth.",
    memory_question: "Invite a memory of a specific gesture or tradition without asking for private disclosures.",
  },
};

export function formatLabel(f: ContentFormat, group?: TopicGroup, lens?: Lens) {
  return f + " · " + contentFormats[f][0] + ": " + ((lens && lensAngles[lens]?.[f]) ?? (group && topicLabels[group]?.[f]) ?? contentFormats[f][1]);
}

// Formats that are only true on some dates: a birthday, a round-number anniversary or a death.
export const dateBoundFormats: readonly ContentFormat[] = ["birthday", "anniversary", "tribute"];

/**
 * For each slot whose format depends on the date, the format to use when nothing verified falls on
 * that date: the role's first undated option that no other slot of the day uses.
 */
export function formatFallbacks(roles: readonly string[], group: TopicGroup, chosen: readonly ContentFormat[]) {
  const used = [...chosen];
  return roles.map((role, i) => {
    if (!dateBoundFormats.includes(chosen[i])) return undefined;
    const options = formatOptions(role, group).filter(f => !dateBoundFormats.includes(f));
    const fallback = options.find((f) => !used.includes(f)) ?? options[0] ?? ("memory_question" as ContentFormat);
    used.push(fallback);
    return fallback;
  });
}
