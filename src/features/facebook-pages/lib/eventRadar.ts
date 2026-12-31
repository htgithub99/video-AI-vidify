// Which events fall on the day the audience actually sees each slot, how much they matter to this
// Page, and which slot should carry them. Vietnam mornings are still the previous evening in the US,
// so everything here works on the audience's own date, never on the VN plan date.
import { eventCalendar, type CalendarEvent, type CalendarPool } from "./eventCalendar.js";
import type { FacebookPost } from "../../../types/facebookVia.js";

const dayMs = 86400000;
export const audienceZone = "America/New_York";
const formatters = new Map<string, Intl.DateTimeFormat>();
/** Calendar date (YYYY-MM-DD) in the audience's zone at an instant, daylight saving included. */
export function audienceDate(at: number, zone = audienceZone) {
  let f = formatters.get(zone);
  if (!f) formatters.set(zone, f = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }));
  return f.format(at);
}
export const slotAudienceDate = (date: string, time: string, zone?: string) => audienceDate(Date.parse(date + "T" + time + ":00+07:00"), zone);
export const shiftDate = (date: string, days: number) => new Date(Date.parse(date + "T12:00:00Z") + days * dayMs).toISOString().slice(0, 10);

const pools: Record<string, readonly CalendarPool[]> = {
  film: ["screen"], celebrity: ["screen"], entertainment: ["screen"], country: ["country"], music: ["music"],
  nfl: ["nfl"], basketball: ["basketball"], baseball: ["baseball"], soccer: ["soccer"], sports: ["sports", "nfl", "basketball", "baseball", "soccer"],
};
const tokens = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/['’]s\b/g, "").match(/[a-z0-9]+/g) ?? [];
// "Denzel & Pauletta Washington" names Denzel Washington too: every word of the name must appear.
const mentions = (text: string, name: string) => {
  const found = new Set(tokens(text));
  return tokens(name).every((w) => found.has(w));
};

export type RadarPage = { topic: string; subjects: readonly string[]; focus?: string; zone?: string; bonds?: boolean; events?: readonly CalendarEvent[] };
export type RadarEvent = { name: string; kind: CalendarEvent["kind"]; date: string; years: number; gone: boolean; level: "P1" | "P2"; core: boolean; score: number; label: string; source?: string; /** "1936 - 2017" when both years are known: a life, or a marriage until one of them died. */ life?: string;
  /** Weddings: full years married, and who of the two has died. */ together?: number; late?: string };

const ordinal = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");
const round = (n: number) => n > 0 && (n === 1 || n % 5 === 0);
function describe(e: CalendarEvent, years: number) {
  if (e.kind === "birthday") return e.died ? e.name + " would have turned " + years : e.name + "'s " + ordinal(years) + " birthday";
  if (e.kind === "death") return ordinal(years) + " anniversary of " + e.name + "'s death";
  if (e.kind === "wedding") return e.name + ": " + ordinal(years) + " wedding anniversary";
  return e.name + ": " + ordinal(years) + " anniversary";
}

/** "Denzel & Pauletta Washington" → both full names. */
const partners = (couple: string) => {
  const [a = "", b = ""] = couple.split(/\s*&\s*/), surname = b.split(" ").at(-1)!;
  return b ? [a.includes(" ") ? a : a + " " + surname, b] : [couple];
};
/** Events on one audience date that this Page's readers would care about, strongest first. */
export function eventsOn(date: string, page: RadarPage): RadarEvent[] {
  const wanted = pools[page.topic] ?? [];
  // A row saved by the Page adds to what is already known; it never erases it. Without this, a saved birthday that
  // forgets the death date would turn someone who has died into a living person.
  const deaths = new Map([...eventCalendar, ...(page.events ?? [])].filter((e) => e.kind === "death").map((e) => [e.name, e.date]));
  const own = (page.events ?? []).map((e): CalendarEvent => {
    const known = eventCalendar.find((c) => c.name === e.name && c.kind === e.kind);
    const died = e.died ?? known?.died ?? (e.kind === "birthday" ? deaths.get(e.name) : undefined);
    return { ...known, ...e, ...(died ? { died } : {}) };
  });
  const source = [...own, ...eventCalendar.filter((e) => !own.some((o) => o.name === e.name && o.kind === e.kind))];
  return source.flatMap((e): RadarEvent[] => {
    if (e.date.slice(5) !== date.slice(5)) return [];
    const years = Number(date.slice(0, 4)) - Number(e.date.slice(0, 4));
    if (years < 1) return [];
    const listed = own.includes(e);
    const focused = !page.focus || e.tags?.some((t) => mentions(page.focus!, t) || mentions(t, page.focus!)) || mentions(e.name, page.focus);
    if (!listed && (!focused || !e.pool || !wanted.includes(e.pool))) return [];
    // A film or an album belongs to its stars; a couple belongs to a Page that follows either of them.
    const work = e.kind === "release" || e.kind === "milestone";
    const core = page.subjects.some((s) => mentions(s, e.name) || (work && e.tags?.some((t) => mentions(s, t))) || (e.kind === "wedding" && partners(e.name).some((n) => mentions(s, n)))) || Boolean(page.focus && focused);
    const lost = e.kind !== "wedding" ? undefined : source.flatMap((p) => { const d = p.kind === "death" ? p.date : p.kind === "birthday" ? p.died : undefined; return d && d > e.date && d < date && partners(e.name).some((n) => mentions(p.name, n)) ? [{ name: p.name, date: d }] : []; })
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    const gone = e.kind === "birthday" && e.died != null && e.died < date;
    // A death or a release is worth a post in round years; a loved core subject is remembered every year.
    if (e.kind !== "birthday" && !round(years) && !(core && (e.kind === "death" || e.kind === "wedding"))) return [];
    const score = e.weight + (core ? 2 : 0) + (round(years) && years % 10 === 0 ? 1 : 0) - (gone ? 1 : 0)
      // A Page about couples and families tells an outsider's birthday only when there is a bond in it.
      - (page.bonds && !core && !listed && e.kind !== "wedding" ? 1 : 0);
    const born = e.kind === "birthday" ? e.date : source.find((b) => b.kind === "birthday" && b.name === e.name)?.date;
    const died = e.kind === "death" ? e.date : gone ? e.died : undefined;
    return [{ name: e.name, kind: e.kind, date, years, gone, core, score, level: score >= 3 ? "P1" : "P2", source: e.source,
      label: lost ? e.name + " married on this day in " + e.date.slice(0, 4) + "; " + lost.name + " died in " + lost.date.slice(0, 4) : describe(gone ? e : { ...e, died: undefined }, years),
      ...(lost ? { late: lost.name, together: Number(lost.date.slice(0, 4)) - Number(e.date.slice(0, 4)) - (lost.date.slice(5) < e.date.slice(5) ? 1 : 0), life: e.date.slice(0, 4) + " - " + lost.date.slice(0, 4) } : {}), ...(born && died ? { life: born.slice(0, 4) + " - " + died.slice(0, 4) } : {}) }];
  }).sort((a, b) => b.score - a.score || Number(a.gone) - Number(b.gone) || a.name.localeCompare(b.name));
}

const eventWords: Record<CalendarEvent["kind"], RegExp> = {
  birthday: /birthday|\b(turns|turning|would have turned)\b|\bturned (\d|\w+(ty|teen)\b)/i, death: /\b(died|death|passed|lost|remember\w*|years? (ago|without))\b/i,
  wedding: /anniversary|married|wedding|years? (ago|together)/i, release: /anniversary|years? (ago|old)|released?/i, milestone: /anniversary|years? ago/i,
};
/** Covered only when a post's first two paragraphs carry the event; a passing mention lower down does not count. */
export function covers(post: FacebookPost, event: Pick<RadarEvent, "name" | "kind" | "date">) {
  const at = Date.parse((post.status === "posted" ? post.postedAt : post.scheduledAt) || post.scheduledAt || "");
  if (!["posted", "scheduled", "draft"].includes(post.status) || !Number.isFinite(at) || Math.abs(at - Date.parse(event.date + "T17:00:00Z")) > 2.5 * dayMs) return false;
  const lead = (post.caption || "").split(/\n\s*\n/).slice(0, 2).join(" ");
  const subject = lead + " " + (post.imageText || "");
  const design = post.imageStyle;
  const marked = (event.kind === "birthday" && (post.contentFormat === "birthday" || design === "BIRTHDAY" || design === "HEAVENLY"))
    || (event.kind === "death" && (post.contentFormat === "tribute" || design === "MEMORIAL"))
    || (event.kind === "wedding" && design === "WEDDING")
    || ((event.kind === "release" || event.kind === "milestone") && design === "ANNIVERSARY");
  return mentions(subject, event.name) && (marked || eventWords[event.kind].test(subject));
}

const rolePriority: Record<string, number> = { E: 0, S: 1, G: 2, C: 3, Q: 4, N: 5, V: 6 };
export type SlotEvent = RadarEvent & { slot: number; belated?: boolean };
/**
 * Give each strong event one slot whose audience date is the event's own date. At most half of the
 * day's slots, one event per person, never a link slot; weaker events stay suggestions.
 */
export function placeEvents(slots: readonly { time: string; role: string }[], date: string, page: RadarPage, posts: readonly FacebookPost[]) {
  const dates = slots.map((s) => slotAudienceDate(date, s.time, page.zone));
  const all = [...new Set(dates)].flatMap((d) => eventsOn(d, page));
  const covered = all.filter(e => posts.some(p => covers(p, e)));
  const open = all.filter(e => !covered.includes(e));
  const placed: SlotEvent[] = [];
  const limit = Math.max(1, Math.floor(slots.length / 2));
  // A core subject's birthday that this Page missed yesterday can still take a slot of the next US day, one step behind today's events.
  const first = [...dates].sort()[0];
  const late = !first ? [] : eventsOn(shiftDate(first, -1), page).filter((e) => e.core && !e.gone && e.kind === "birthday" && !posts.some((p) => covers(p, e)));
  const queue = [...open.map((e) => ({ e, day: e.date, rank: e.score, belated: false })), ...late.map((e) => ({ e, day: first, rank: e.score - 1, belated: true }))].sort((a, b) => b.rank - a.rank);
  for (const { e, day, belated } of queue) {
    if (e.level !== "P1" || placed.length >= limit || placed.some((p) => p.name === e.name)) continue;
    const slot = slots.map((_, i) => i).filter((i) => dates[i] === day && slots[i].role in rolePriority && !placed.some((p) => p.slot === i))
      .sort((a, b) => rolePriority[slots[a].role] - rolePriority[slots[b].role] || a - b)[0];
    if (slot != null) placed.push({ ...e, slot, ...(belated ? { belated } : {}) });
  }
  const days = dates.length ? [...dates].sort() : [slotAudienceDate(date, "07:00", page.zone), slotAudienceDate(date, "23:30", page.zone)];
  const last = days.at(-1)!;
  const used = new Set(placed.map((p) => p.name + p.kind));
  const missedDay = shiftDate(days[0], -1);
  return {
    dates, placed, covered,
    others: open.filter((e) => !used.has(e.name + e.kind)).slice(0, 6),
    losses: recentLosses(last, page, posts), late: lateSubjects(last, page),
    // One day late is still honest for a much-loved person; later than that the moment has gone.
    missed: eventsOn(missedDay, page).filter((e) => e.level === "P1" && !e.gone && e.kind === "birthday" && !used.has(e.name + e.kind) && !posts.some((p) => covers(p, e))).slice(0, 2),
    upcoming: [1, 2, 3].flatMap((n) => eventsOn(shiftDate(last, n), page)).filter((e) => e.level === "P1").slice(0, 5),
  };
}

/** Core subjects who are no longer alive, so nobody writes to or about them as if they were. */
export function lateSubjects(date: string, page: RadarPage) {
  const all = [...(page.events ?? []), ...eventCalendar].filter((e) => e.kind === "death" && e.date <= date && [...page.subjects, page.focus ?? ""].some((s) => s && mentions(s, e.name)));
  return [...new Map(all.map((e) => [e.name, e.date] as const))].sort((a, b) => b[1].localeCompare(a[1]));
}

/** People this Page's readers love who died in the last ten days, with the tributes already on the Page. */
export function recentLosses(date: string, page: RadarPage, posts: readonly FacebookPost[]) {
  const wanted = pools[page.topic] ?? [];
  const seen = new Set<string>();
  return [...(page.events ?? []), ...eventCalendar].flatMap((e) => {
    const age = Math.round((Date.parse(date) - Date.parse(e.date)) / dayMs);
    if (e.kind !== "death" || age < 0 || age > 10 || seen.has(e.name)) return [];
    const core = page.subjects.some((s) => mentions(s, e.name));
    if (!(page.events ?? []).includes(e) && (page.focus ? !e.tags?.some((t) => mentions(page.focus!, t)) : !e.pool || !wanted.includes(e.pool))) return [];
    seen.add(e.name);
    const tributes = posts.filter((p) => {
      const at = Date.parse((p.status === "posted" ? p.postedAt : p.scheduledAt) || "");
      return at >= Date.parse(e.date) && mentions((p.caption || "") + " " + (p.imageText || ""), e.name) && (p.contentFormat === "tribute" || eventWords.death.test(p.caption || ""));
    }).length;
    // Fresh or never-remembered core losses lead the day; the rest are a choice, not a duty.
    const duty = tributes ? "series" as const : core || (!page.bonds && age <= 3) ? "lead" as const : "optional" as const;
    return [{ name: e.name, date: e.date, age, core, tributes, duty }];
  });
}

const kinds = new Set<string>(["birthday", "death", "wedding", "release", "milestone"]);
/** The Page's own _events.json as text. The file is written by hand or by an AI, so a broken one is simply ignored. */
export function parsePageEvents(text: string): CalendarEvent[] {
  if (!text.trim()) return [];
  try { return readPageEvents(JSON.parse(text.replace(/^\uFEFF/, ""))); } catch { return []; }
}
/** Rows without a source, a valid date or a known kind are ignored. */
export function readPageEvents(raw: unknown): CalendarEvent[] {
  const rows = Array.isArray(raw) ? raw : Array.isArray((raw as { events?: unknown })?.events) ? (raw as { events: unknown[] }).events : [];
  return rows.slice(0, 400).flatMap((r): CalendarEvent[] => {
    const v = r as Record<string, unknown> | null;
    if (!v || typeof v.name !== "string" || !v.name.trim() || typeof v.kind !== "string" || !kinds.has(v.kind)) return [];
    if (typeof v.date !== "string" || !/^\d{4}-\d\d-\d\d$/.test(v.date) || !Number.isFinite(Date.parse(v.date))) return [];
    if (typeof v.source !== "string" || !/^https:\/\/\S+$/i.test(v.source)) return [];
    const weight = v.weight === 1 || v.weight === 3 ? v.weight : 2;
    return [{ name: v.name.trim().slice(0, 80), kind: v.kind as CalendarEvent["kind"], date: v.date, weight, source: v.source.slice(0, 300),
      ...(typeof v.died === "string" && /^\d{4}-\d\d-\d\d$/.test(v.died) ? { died: v.died } : {}) }];
  });
}
