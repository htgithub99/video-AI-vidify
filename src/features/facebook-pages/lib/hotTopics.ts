// Timely angles for the copied plan: a short hot-news scan, the US calendar and "on this day".
// Everything here is guidance for the receiving AI; it decides what actually fits the Page.
import { topicGroup, type TopicGroup } from "./topicProfiles.js";
import { fitsWindow, minuteOf } from "./postingWindows.js";

const dayMs = 86400000;
type Occasion = { name: string; mood: "festive" | "family" | "remembrance" | "patriotic" | "romance" | "spooky" | "season" };

const fixed: Record<string, Occasion> = {
  "01-01": { name: "New Year's Day", mood: "festive" }, "02-14": { name: "Valentine's Day", mood: "romance" },
  "03-17": { name: "St. Patrick's Day", mood: "festive" }, "07-04": { name: "Independence Day", mood: "patriotic" },
  "10-31": { name: "Halloween", mood: "spooky" }, "11-11": { name: "Veterans Day", mood: "remembrance" },
  "12-24": { name: "Christmas Eve", mood: "family" }, "12-25": { name: "Christmas Day", mood: "family" },
  "12-31": { name: "New Year's Eve", mood: "festive" },
};
const nth = (y: number, m: number, weekday: number, n: number) => {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  return 1 + ((weekday - first + 7) % 7) + (n - 1) * 7;
};
const lastWeekday = (y: number, m: number, weekday: number) => {
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const last = new Date(Date.UTC(y, m - 1, days)).getUTCDay();
  return days - ((last - weekday + 7) % 7);
};
function easter(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return [month, day] as const;
}
const pad = (n: number) => String(n).padStart(2, "0");
function floating(y: number): Record<string, Occasion> {
  const [em, ed] = easter(y);
  return {
    [pad(em) + "-" + pad(ed)]: { name: "Easter", mood: "family" },
    ["05-" + pad(nth(y, 5, 0, 2))]: { name: "Mother's Day", mood: "family" },
    ["05-" + pad(lastWeekday(y, 5, 1))]: { name: "Memorial Day", mood: "remembrance" },
    ["06-" + pad(nth(y, 6, 0, 3))]: { name: "Father's Day", mood: "family" },
    ["09-" + pad(nth(y, 9, 1, 1))]: { name: "Labor Day", mood: "season" },
    ["11-" + pad(nth(y, 11, 4, 4))]: { name: "Thanksgiving", mood: "family" },
  };
}
/** US occasions from the day before to two days after the target date. */
export function occasionsAround(date: string) {
  const t = Date.parse(date + "T12:00:00Z");
  const out: { date: string; name: string; mood: Occasion["mood"]; offset: number }[] = [];
  for (let offset = -1; offset <= 2; offset++) {
    const d = new Date(t + offset * dayMs), key = pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
    const o = fixed[key] ?? floating(d.getUTCFullYear())[key];
    if (o) out.push({ date: d.toISOString().slice(0, 10), ...o, offset });
  }
  return out;
}

// Industry moments worth checking by month; exact dates change yearly, so the AI verifies them.
const seasons: Record<TopicGroup, Record<number, string>> = {
  sports: { 1: "NFL playoffs, college football bowls", 2: "Super Bowl week, NBA All-Star", 3: "March Madness, MLB spring training", 4: "NFL Draft, MLB opening weeks, NBA playoffs", 5: "NBA/NHL playoffs", 6: "NBA Finals, Stanley Cup Final", 7: "MLB All-Star Game, NFL training camps", 8: "NFL preseason", 9: "NFL season opener, college football", 10: "MLB postseason, World Series", 11: "Thanksgiving NFL games", 12: "Christmas Day NFL and NBA games, bowl season" },
  music: { 1: "Grammy nominations buzz", 2: "Grammy Awards", 3: "spring tours", 4: "ACM Awards", 6: "CMA Fest, summer tours", 9: "Grand Ole Opry anniversaries", 11: "CMA Awards, holiday albums", 12: "Christmas classics and holiday specials" },
  entertainment: { 1: "Golden Globes, awards season", 2: "Oscar nominations buzz", 3: "Academy Awards", 5: "Cannes Film Festival", 9: "Emmy Awards, fall premieres", 10: "Halloween classics", 11: "holiday movie season", 12: "Christmas classics, Kennedy Center Honors" },
  news: { 1: "new laws taking effect", 2: "State of the Union season", 11: "elections in election years", 12: "year-in-review" },
  general: { 3: "spring planting", 6: "summer season", 9: "back to school", 11: "holiday preparations", 12: "holiday traditions" },
};

const scanTargets: Record<TopicGroup, string> = {
  sports: "injuries, trades, signings, records, retirements, deaths or health news of current and former players and coaches, viral game moments, team milestones",
  music: "deaths or health news, tour or album announcements, award wins, anniversaries of famous songs or albums, viral performances, family news shared publicly",
  entertainment: "deaths or health news, weddings, anniversaries, divorces confirmed by the people involved, award wins, casting news, reunions, viral interviews",
  news: "official announcements and verified developments from the last 6–24 hours on the Page's subjects",
  general: "seasonal news, notable anniversaries and widely shared stories that match the Page's subject",
};
const occasionAngle: Record<TopicGroup, string> = {
  sports: "a game played on that day, a player's tradition or charity visit, a classic moment from the same date",
  music: "the story behind a classic song for the occasion, an artist's real tradition, a performance from that date",
  entertainment: "a classic film for the occasion and its behind-the-scenes story, a star's real family tradition, a moment from the same date",
  news: "only a factual, useful angle for the occasion (what changes, what is open, safety); no forced greeting",
  general: "a practical seasonal tip or a real tradition tied to the occasion",
};

/** First free VN time on the date for one extra time-critical post, or undefined when the day is full. */
export function extraPostTime(date: string, now: number, busy: readonly number[], planned: readonly string[]) {
  const taken = [...busy, ...planned.map(minuteOf)];
  for (let m = 420; m <= 1410; m += 15) if (fitsWindow(m, date, now, taken)) return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  return undefined;
}

export function timelyBrief(opts: { topic?: string; date: string; now: number; niche?: string; mode: string; busy: readonly number[]; planned: readonly string[]; noExtra?: boolean; profile?: boolean }) {
  const g = topicGroup(opts.topic);
  const occasions = occasionsAround(opts.date);
  const month = Number(opts.date.slice(5, 7));
  const season = seasons[g][month];
  const extra = opts.noExtra ? undefined : extraPostTime(opts.date, opts.now, opts.busy, opts.planned);
  const niche = (opts.niche || "").replace(/\s+/g, " ").trim();
  const cut = niche.length <= 320 ? niche : niche.slice(0, Math.max(niche.slice(0, 320).lastIndexOf(". "), niche.slice(0, 320).lastIndexOf(", ")));
  const watch = cut.replace(/[.,;\s]+$/, "");
  const lines = [
    "TIMELY CHECK (about 5 minutes, before writing any slot): search the last " + (g === "news" ? "6–24" : "24–48") + " hours for " + scanTargets[g] + (opts.profile ? ". Watch the people and subjects in PAGE PROFILE (Core subjects first)" : watch ? ". People and subjects this Page covers: " + watch : "")
      + ". Also check \"on this day\" for the target date: birthdays, death anniversaries, wedding anniversaries or famous releases of those people (round-number anniversaries first). Write what you found, or \"none\", in each new post's notes as \"Timely check: …\". Use an item only if this Page's audience would genuinely care; skip gossip, rumours and anything unconfirmed.",
    "CORE-SUBJECT EVENTS (last 14 days, separate from the 24–48 hour scan): search each " + (opts.profile ? "Core subject in PAGE PROFILE" : "person or work this Page covers") + " for a confirmed death, a serious illness they or their family announced, a retirement, a major award or a newly announced project. Fans keep looking for these stories for one to two weeks. A confirmed death of a Core subject starts a tribute series: one post a day for up to 10 days after it, each from a different angle (the role that changed everything, a behind-the-scenes story, family and the next generation, colleagues remembering, then and now, the fans' first film or song), using the day's existing slots, never two tribute posts on one day. Other events take one slot's angle while fresh. Note in the timely-check line which day of a series a post is.",
    occasions.length ? "Occasions near " + opts.date + ": " + occasions.map(o => o.name + " (" + o.date + (o.offset === 0 ? ", the target date" : "") + ")").join("; ")
      + ". When one falls on the target date, give one non-link slot (prefer S or E, keep its role and layout options) an angle tied to it: " + occasionAngle[g] + ". Keep it true and specific; no generic greeting post, no holiday asks for likes or shares." : "",
    season ? "This month's moments for this topic (verify exact dates): " + season + ". Use one only when it is happening now or within 2 days." : "",
    "If the check finds a time-critical item (a death, a confirmed major announcement or a result fans are discussing now): " + (extra
      ? "add ONE extra post at " + extra + " VN (outside the listed slots, still no link), or, if that time has passed by the time you publish, replace the latest unpublished non-link slot."
      : "the date has no free time left, so replace the latest unpublished non-link slot.")
      + " A non-urgent item (anniversary, occasion, award buzz) takes the angle of an existing slot instead of adding a post. Never more than one extra post per day; never repackage the same event twice in a day."
      + (opts.mode === "recovery" ? " During recovery prefer a remembrance or anniversary story over breaking news." : "")
      + (opts.mode === "launch" ? " During launch a timely post is a good test of audience motive; measure it at 24h like any other slot." : ""),
    "Tribute and death rules: confirm with two reliable sources (a family or representative statement, or two major outlets) before writing; if not confirmed, wait. Respectful tone, the person's real work and character, a real photo; no cause-of-death speculation, no \"RIP\" or emoji asks, no link in the first 24 hours, no recycled rumours.",
  ];
  return lines.filter(Boolean).join("\n");
}
