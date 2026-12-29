// Content formats: what kind of story a slot tells. Roles say what a post must achieve (comments,
// shares, clicks); formats keep the Page varied, the way the strongest reference Pages rotate
// tributes, family stories, timelines, news and votes instead of repeating one shape.
import type { TopicGroup } from "./topicProfiles.js";

export const contentFormats = {
  tribute: ["Tribute", "Say it first: who we lost and when (or how many years ago). Then one story that shows who they were."],
  anniversary: ["Anniversary", "Say it first: what happened and how many years ago today. Then the moment most fans never heard about."],
  birthday: ["Birthday", "Say it first: a warm birthday wish with the full name and age, then one true story or detail fans love."],
  family: ["Family and legacy", "Parents and children, three generations, a child who looks or works like a parent, a family that stood together."],
  secret: ["Story now public", "Something the person or a major outlet has made public: a hidden struggle, a quiet decision, a surprise reveal. Never rumours."],
  underdog: ["Underestimated", "Someone was told no, too old, too risky or not good enough, and proved it wrong."],
  backstage: ["Behind the scenes", "How a scene, song, play or deal really happened: an improvised line, a near-miss casting, a gamble."],
  project_news: ["Verified update", "A sourced announcement: a new project, a reunion, a sequel, a signing, a return. Say who confirmed it."],
  fan_whatif: ["Fans' what-if", "A casting or matchup fans are asking for, clearly framed as the fans' idea and tied to real news. Without such news ask a memory question instead and record \"memory_question\"."],
  matchup: ["This or that", "Two people, two films, two songs or two moments; readers pick one and say why."],
  vote: ["Vote among many", "Six to nine labelled choices (A–I or names); readers vote with a letter and a reason."],
  career_timeline: ["Career timeline", "Four to nine roles, songs or seasons across the years, each with its year."],
  quote: ["Real quote", "One verified sentence the person said, with when and where, that readers feel."],
  memory_question: ["Memory question", "A question about the reader's own first time: first film, first concert, first game, who they watched it with."],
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
  // Link posts: family and verified-update stories earn clicks; the last one is a fallback for
  // topic groups that block family stories (public affairs, general).
  I: ["family", "project_news", "backstage"],
  J: ["family", "project_news", "backstage"],
};
// Formats that do not fit a topic group (public affairs avoids what-ifs and fan votes on people).
const blocked: Record<TopicGroup, readonly ContentFormat[]> = {
  sports: [], music: [], entertainment: [],
  news: ["fan_whatif", "matchup", "vote", "career_timeline", "birthday", "family", "secret", "rare_photo"],
  general: ["tribute", "fan_whatif", "secret", "family", "birthday", "career_timeline"],
};

/**
 * One format per slot: never two of the same on a day, and the least recently used first so no
 * format runs more than twice in three days while others are free.
 */
export function assignFormats(roles: readonly string[], group: TopicGroup, recent: readonly ContentFormat[], today: readonly ContentFormat[] = []) {
  const used = [...today];
  return roles.map((role) => {
    const options = (byRole[role] ?? byRole.S).filter((f) => !blocked[group].includes(f));
    const pool = options.length ? options : ["memory_question" as ContentFormat];
    const fresh = pool.filter((f) => !used.includes(f));
    const pickFrom = fresh.length ? fresh : pool;
    const count = (f: ContentFormat) => recent.filter((r) => r === f).length;
    const lastSeen = (f: ContentFormat) => recent.lastIndexOf(f);
    const chosen = [...pickFrom].sort((a, b) => count(a) - count(b) || lastSeen(a) - lastSeen(b))[0];
    used.push(chosen);
    return chosen;
  });
}

export const formatLabel = (f: ContentFormat) => f + " · " + contentFormats[f][0] + ": " + contentFormats[f][1];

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
    const options = (byRole[role] ?? byRole.S).filter((f) => !blocked[group].includes(f) && !dateBoundFormats.includes(f));
    const fallback = options.find((f) => !used.includes(f)) ?? options[0] ?? ("memory_question" as ContentFormat);
    used.push(fallback);
    return fallback;
  });
}
