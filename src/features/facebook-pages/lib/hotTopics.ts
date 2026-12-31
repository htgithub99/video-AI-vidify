// Timely angles for the copied plan: a short hot-news scan, the US calendar and "on this day".
// Everything here is guidance for the receiving AI; it decides what actually fits the Page.
import { topicGroup, type TopicGroup } from "./topicProfiles.js";
import { fitsWindow, minuteOf } from "./postingWindows.js";
import type { placeEvents, RadarEvent } from "./eventRadar.js";

const dayMs = 86400000;
type Occasion = { name: string; mood: "festive" | "family" | "remembrance" | "patriotic" | "romance" | "spooky" | "season" };

const fixed: Record<string, Occasion> = {
  "01-01": { name: "New Year's Day", mood: "festive" }, "02-14": { name: "Valentine's Day", mood: "romance" },
  "03-17": { name: "St. Patrick's Day", mood: "festive" }, "06-19": { name: "Juneteenth", mood: "remembrance" }, "07-04": { name: "Independence Day", mood: "patriotic" },
  "09-11": { name: "September 11 remembrance", mood: "remembrance" }, "10-31": { name: "Halloween", mood: "spooky" }, "11-11": { name: "Veterans Day", mood: "remembrance" },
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
    ["01-" + pad(nth(y, 1, 1, 3))]: { name: "Martin Luther King Jr. Day", mood: "remembrance" },
    ["02-" + pad(nth(y, 2, 0, 2))]: { name: "Super Bowl Sunday", mood: "festive" },
    ["02-" + pad(nth(y, 2, 1, 3))]: { name: "Presidents' Day", mood: "patriotic" },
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

type Radar = ReturnType<typeof placeEvents>;
const line = (e: RadarEvent) => e.label + " (" + e.date + (e.core ? ", core subject" : "") + (e.source ? ", source " + e.source : "") + ")";

/** The day's news desk: what the calendar already knows, what to search, and what each kind of event is allowed to change. */
export function timelyBrief(opts: { topic?: string; date: string; now: number; niche?: string; mode: string; busy: readonly number[]; planned: readonly string[]; noExtra?: boolean; radar?: Radar; slots?: readonly { time: string }[] }) {
  const g = topicGroup(opts.topic);
  const occasions = occasionsAround(opts.date);
  const season = seasons[g][Number(opts.date.slice(5, 7))];
  const extra = opts.noExtra ? undefined : extraPostTime(opts.date, opts.now, opts.busy, opts.planned);
  const people = g !== "news" && g !== "general";
  const { radar, slots } = opts;
  const byDate = new Map<string, string[]>();
  slots?.forEach((s, i) => { const d = radar?.dates[i]; if (d) byDate.set(d, [...(byDate.get(d) ?? []), s.time]); });
  const known = radar ? [
    ...radar.losses.map((l) => (l.duty === "lead" ? "P0 still open: " : l.duty === "series" ? "Tribute series running: " : "Optional tribute: ") + l.name + (l.core ? " (core subject)" : "") + " died on " + l.date + ", " + l.age + " days before; tributes on this Page so far: " + l.tributes + ". "
      + (l.duty === "lead" ? "Remember them today." : l.duty === "series" ? "Continue only with a genuinely new angle, inside an existing slot, no extra post." : "Only if this Page has its own story about them (a marriage, a friendship, family), inside an existing slot.")),
    radar.late.length ? "Core subjects who have died (past tense; a birthday wish must show they are gone; no \"now\" photo): " + radar.late.map(([n, d]) => n + " (" + d + ")").join("; ") : "",
    radar.placed.length ? "Already placed in slots: " + radar.placed.map((e) => line(e) + (e.belated ? ", missed yesterday, so a belated wish" : "") + " → " + (slots?.[e.slot]?.time ?? "") + " VN").join("; ") : "",
    radar.covered.length ? "Already covered on this Page, exclude even across VN midnight: " + radar.covered.map(line).join("; ") : "",
    radar.others.length ? "Also on these dates (use only for a better story): " + radar.others.map(line).join("; ") : "",
    radar.missed.length ? "Missed yesterday in the US: " + radar.missed.map(line).join("; ") + ". Only the " + (byDate.get([...radar.dates].sort()[0]) ?? []).join(" or ") + " VN slot is still one day late; a wish there says it is belated"
      + (radar.missed.some((e) => e.core) ? ", and a core subject should get it unless that slot already has an event" : "") + ". Later slots: no wish." : "",
    radar.upcoming.length ? "Coming next, do not post early: " + radar.upcoming.map(line).join("; ") : "",
  ].filter(Boolean) : [];
  return [
    "EVENT RADAR (do this first, about 5 minutes, before choosing any story). Readers are in the US, so an event belongs to the slots that go live on its own US date: "
      + (byDate.size ? [...byDate].map(([d, t]) => t.join(", ") + " VN = " + d + " in the US").join("; ") : "use the US date at publishing time") + ".",
    known.length ? "Calendar leads (confirm the date, the age and whether the person is alive under the source rules before writing):\n" + known.map((k) => "- " + k).join("\n") : "",
    "Search each of those US dates plus the last " + (g === "news" ? "24 hours" : "7 days") + " for " + scanTargets[g] + ". Watch the people and subjects in PAGE PROFILE first, then equally loved names of the same kind."
      + (people ? " Also look up \"born on\", \"died on\" and \"on this day\" for each US date: birthdays, death anniversaries, weddings, famous releases and games." : "")
      + " Skip gossip, rumours and anything unconfirmed. Note the result in each new post's notes as \"Timely check: …\" (or \"none\").",
    "What an event may change:\n"
      + "- P0, a confirmed death of someone these readers love or major confirmed news about a core subject, up to 10 days old and not yet covered, leads the day: " + (extra
        ? "add ONE extra post at " + extra + " VN (outside the listed slots, still no link) or take the next slot."
        : "the date has no free time left, so replace the latest unpublished non-link slot.")
      + " It may replace an unpublished draft: first copy that folder to <Page directory>/_replaced/<folder>-<date>/, then rewrite it in place. A death starts a tribute series: at most one post a day for up to 10 days, a different angle each time.\n"
      + (people ? "- P1, a birthday or round anniversary of a much-loved person, gets one full slot on its US date only if that occasion is still uncovered.\n" : "")
      + "- P2, a holiday, season or smaller date, is only an angle for a slot it suits.\n"
      + "- Apart from P0, events take at most half of the day's slots. With no real event, never invent one: tell a good undated story.",
    occasions.length ? "Occasions near " + opts.date + ": " + occasions.map(o => o.name + " (" + o.date + (o.offset === 0 ? ", the target date" : "") + ")").join("; ")
      + ". On its own US date an occasion can shape one non-link slot: " + occasionAngle[g] + ". A bare holiday greeting is not a post; a birthday wish to a named person is." : "",
    season ? "This month's moments for this topic (verify exact dates): " + season + ". Only within 2 days of it." : "",
    (modeEvents[opts.mode] ?? modeEvents.auto),
    "Tribute and death rules: apply the two-outlet rule before writing. If unconfirmed, wait. Line 1 says who we lost. Never ask fans about that person as if nothing had happened. No cause-of-death speculation, no \"RIP\" or emoji asks, no link in the first 24 hours.",
    opts.noExtra ? "" : "Keep the Page's memory: read <Page directory>/_events.json if it exists, and add every date you confirmed today that is worth repeating next year as {\"name\",\"kind\":\"birthday|death|wedding|release|milestone\",\"date\":\"YYYY-MM-DD\",\"source\":\"https://…\",\"weight\":1–3} in its \"events\" array; for the birthday of someone who has died also add \"died\":\"YYYY-MM-DD\". Never add a row without a source.",
  ].filter(Boolean).join("\n");
}
const modeEvents: Record<string, string> = {
  auto: "Events in this mode: P0 and P1 always; they usually beat an undated story.",
  launch: "Events in this mode: new readers still have to learn who this Page is about, so P0 and P1 of the biggest names come first. During launch a timely post is also a good test; measure it at 24h like any other slot.",
  recovery: "Events in this mode: a birthday or memory of someone fans already responded to here brings them back. During recovery prefer a remembrance or anniversary story over breaking news.",
  growth: "Events in this mode: choose the version people want to send to someone (family, a comeback, a loss).",
  traffic: "Events in this mode: an event may lead the day, but a tribute stays link-free for 24 hours; link posts keep their own story.",
  steady: "Events in this mode: fit P0 and P1 into the Page's usual series.",
  link_push: "Events in this mode: the non-link slots carry the event; link slots keep the story with the most real material to read.",
};
