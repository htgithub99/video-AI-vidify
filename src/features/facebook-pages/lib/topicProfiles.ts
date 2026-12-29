// Per-topic operating profile derived from the reference Pages (_references, tong-hop-35-page)
// and the user's own Pages. Values are starting points; measured Page data always wins.
export type TopicGroup = "sports" | "music" | "entertainment" | "news" | "general";

const groupOf: Record<string, TopicGroup> = {
  nfl: "sports", soccer: "sports", basketball: "sports", baseball: "sports", sports: "sports",
  country: "music", music: "music",
  film: "entertainment", celebrity: "entertainment", entertainment: "entertainment",
  politics: "news", news: "news",
};
export const topicGroup = (topic?: string): TopicGroup => (topic && groupOf[topic]) || "general";

export type TopicProfile = {
  /** Launch days (1-based) that may carry one link test, still gated by 24h evidence. */
  launchLinkDays: readonly number[];
  /** Posts per launch day. */
  launchTotal: 2 | 3;
  /** Short identity/question/vote captions, words. */
  short: readonly [number, number];
  /** Story, news and explainer captions, words. */
  story: readonly [number, number];
  /** At most one direct question post per this many days (1 = no extra cap). */
  questionEveryDays: number;
  /** VN hours to test in addition to the default windows. */
  testHoursVN: string;
  /** When link posts usually start on the reference Pages. */
  linkStart: string;
  /** Highest link-ladder rung (3 = about half of posts). */
  maxRung: 1 | 2 | 3;
  /** Recurring series: name and the layouts that make it recognisable. */
  series: readonly (readonly [string, string])[];
  /** VN weekday (0 = Sunday) for the Fan stories invitation; null = not used. */
  fanStoriesWeekday: number | null;
};

export const topicProfiles: Record<TopicGroup, TopicProfile> = {
  sports: { launchLinkDays: [6, 8], launchTotal: 3, short: [5, 15], story: [80, 150], questionEveryDays: 1,
    testHoursVN: "00:30 VN (US evening) on alternate days, already placed in the slots when it applies", linkStart: "launch day 6–8", maxRung: 3,
    series: [["Throwback moment", "L13 or L05"], ["Game-day memory", "L03 or L06"], ["Fan of the week", "L02 or L16"]], fanStoriesWeekday: 2 },
  music: { launchLinkDays: [10, 12], launchTotal: 2, short: [10, 30], story: [80, 180], questionEveryDays: 2,
    testHoursVN: "09:00–12:00 and 18:00–21:00 VN", linkStart: "launch day 10", maxRung: 3,
    series: [["On this day", "L13 or L01 with the date"], ["Story behind the song", "L03 or L06"], ["Fan stories", "L02 or L16"]], fanStoriesWeekday: 0 },
  entertainment: { launchLinkDays: [], launchTotal: 2, short: [5, 25], story: [50, 120], questionEveryDays: 1,
    testHoursVN: "18:00–21:00 VN", linkStart: "after the 14-day launch (day 15+)", maxRung: 2,
    series: [["Behind the scenes", "L03 or L06"], ["Then and now", "L13"], ["Fan stories", "L16 or L02"]], fanStoriesWeekday: 5 },
  news: { launchLinkDays: [], launchTotal: 2, short: [5, 25], story: [60, 140], questionEveryDays: 1,
    testHoursVN: "21:00–24:00 VN", linkStart: "after the 14-day launch (day 15+), official sources only", maxRung: 2,
    series: [["Explained in 3 facts", "L14"], ["What changed this week", "L12 or L06"]], fanStoriesWeekday: null },
  general: { launchLinkDays: [10, 12], launchTotal: 2, short: [10, 30], story: [80, 180], questionEveryDays: 1,
    testHoursVN: "the default windows", linkStart: "launch day 10", maxRung: 3,
    series: [["Small detail, big story", "L03 or L14"], ["Then and now", "L13"], ["Fan stories", "L02 or L16"]], fanStoriesWeekday: 6 },
};
export const topicProfile = (topic?: string) => topicProfiles[topicGroup(topic)];

export function topicProfileBrief(topic?: string) {
  const g = topicGroup(topic), p = topicProfiles[g];
  return "Topic profile (" + g + "): short identity, question or vote captions " + p.short.join("–") + " words; story, news or explainer captions "
    + p.story.join("–") + " words. Links start " + p.linkStart + ". Extra timing test: " + p.testHoursVN + ", compared against the usual slot by reach and 24h interactions."
    + (p.questionEveryDays > 1 ? " At most one direct question post every " + p.questionEveryDays + " days; open stories with a scene or sound instead." : "");
}

// Layout preference per topic group and slot role. Entries are layout IDs or exact layoutId:imageStyle pairs.
// Order only changes priority inside the role's allowed pairs; measured Page results still move winners first.
type LayoutPrefs = { prefer: Record<string, readonly string[]>; avoid: readonly string[]; last?: readonly string[] };
export const layoutPrefs: Record<TopicGroup, LayoutPrefs> = {
  sports: { prefer: { Q: ["L16", "L02"], C: ["L02:SIGN"], V: ["L04:MATCHUP", "L16"], E: ["L01", "L03"], S: ["L05", "L06"], N: ["L12", "L06"], G: ["L14:INFO"], I: ["L14", "L06"], J: ["L06", "L03"] },
    avoid: [], last: ["L11"] },
  music: { prefer: { Q: ["L01", "L02"], C: ["L02", "L16"], V: ["L16"], E: ["L01", "L11"], S: ["L13", "L10", "L03"], N: ["L12", "L11"], G: ["L14", "L06"], I: ["L06", "L14"], J: ["L13", "L03", "L06"] },
    avoid: ["L04:MATCHUP", "L09"] },
  entertainment: { prefer: { Q: ["L01", "L16"], C: ["L16", "L02"], V: ["L09", "L04"], E: ["L01", "L03"], S: ["L13", "L10", "L06"], N: ["L12", "L15"], G: ["L14"], I: ["L06", "L14"], J: ["L13", "L06"] },
    avoid: ["L02:SIGN"] },
  news: { prefer: { Q: ["L16", "L01"], V: ["L16"], E: ["L01"], S: ["L06", "L15"], N: ["L12", "L15"], G: ["L14"], I: ["L14", "L12"], J: ["L06"] },
    avoid: ["L02:SIGN", "L04:MATCHUP", "L17", "L18", "L19", "L20", "L21", "L22", "L23"] },
  general: { prefer: { Q: ["L01", "L02"], C: ["L02"], V: ["L04"], E: ["L01"], S: ["L03", "L06"], N: ["L12"], G: ["L14"], I: ["L14", "L03"], J: ["L03"] },
    avoid: ["L17", "L18", "L19", "L20", "L21", "L22", "L23"] },
};
const shareFriendly = ["L05", "L06", "L10", "L13"];
const matches = (pair: string, entry: string) => pair === entry || pair.startsWith(entry + ":");

/** Order a slot's allowed pairs by topic, development mode and the Page's own winners. */
export function rankPairs(pairs: readonly string[], role: string, topic: string | undefined, mode: string,
  ctx: { winners: readonly string[]; linkWinners: readonly string[]; recent: readonly string[] }) {
  const prefs = layoutPrefs[topicGroup(topic)];
  const kept = pairs.filter((p) => !prefs.avoid.some((a) => matches(p, a)));
  const pool = kept.length ? kept : [...pairs];
  const link = role === "I" || role === "J";
  const score = (pair: string) => {
    const id = pair.slice(0, 3);
    const idx = (prefs.prefer[role] ?? []).findIndex((e) => matches(pair, e));
    let s = idx >= 0 ? 100 - idx * 10 : 0;
    if (prefs.last?.includes(id)) s -= 50;
    if (mode === "launch") { if (ctx.recent.includes(id)) s -= 40; }
    else if ((link ? ctx.linkWinners : ctx.winners).includes(id)) s += 60; // measured Page data wins
    if (mode === "growth" && shareFriendly.includes(id)) s += 15;
    return s;
  };
  return pool.map((p, i) => ({ p, i, s: score(p) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.p);
}

export const layoutModeRule: Record<string, string> = {
  launch: "Layouts: rotate families; never use the same layout family twice within 2 days so the audience's preference becomes measurable.",
  recovery: "Layouts: use the Page's proven layouts (listed first) for at least two thirds of today's posts.",
  growth: "Layouts: favour share-friendly stories (L05, L06, L10, L13) and the Page's proven layouts.",
  steady: "Layouts: mostly proven layouts; introduce at most one new layout every 3 days.",
  traffic: "Layouts: link posts use layouts with measured clicks (listed first) and keep the key fact readable on the image.",
  link_push: "Layouts: link posts use layouts with measured clicks (listed first); the two link posts must look different.",
  auto: "Layouts: follow the order given for each slot.",
};
