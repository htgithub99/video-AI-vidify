// Event radar: right US date, right slot, right Page; and the caption check that goes with it.
import assert from "node:assert/strict";
import { lateSubjects, audienceDate, covers, eventsOn, parsePageEvents, placeEvents, slotAudienceDate } from "../src/features/facebook-pages/lib/eventRadar.js";
import { eventCalendar } from "../src/features/facebook-pages/lib/eventCalendar.js";
import { coreSubjects, focusSubject } from "../src/features/facebook-pages/lib/pageProfile.js";
import { occasionsAround } from "../src/features/facebook-pages/lib/hotTopics.js";
import { cliches } from "../src/features/facebook-pages/lib/postCraft.js";
import { strategyBrief } from "../src/features/facebook-pages/lib/strategyBrief.js";
import type { FacebookPage, FacebookPost, PageGrowthMode } from "../src/types/facebookVia.js";
import { checkDay, checkPost, cliches as checked } from "./check-facebook-post.mjs";

// Calendar rows are well formed and unique.
const seen = new Set<string>();
for (const e of eventCalendar) {
  assert.match(e.date, /^\d{4}-\d\d-\d\d$/, e.name);
  assert.equal(new Date(e.date + "T00:00:00Z").toISOString().slice(0, 10), e.date, e.name + " real date");
  if (e.died) assert.ok(e.died > "1900" && (e.kind === "death" || e.died > e.date), e.name + " died after birth");
  const key = e.name + e.kind; assert.ok(!seen.has(key), key + " once"); seen.add(key);
}

// VN mornings are the previous day in the US; the switch is at 12:00 VN in winter and 11:00 in summer.
assert.equal(slotAudienceDate("2026-12-29", "08:15"), "2026-12-28");
assert.equal(slotAudienceDate("2026-12-29", "11:59"), "2026-12-28");
assert.equal(slotAudienceDate("2026-12-29", "12:00"), "2026-12-29");
assert.equal(slotAudienceDate("2027-07-04", "10:59"), "2027-07-03");
assert.equal(slotAudienceDate("2027-07-04", "11:00"), "2027-07-04");
assert.equal(slotAudienceDate("2026-12-29", "12:30", "America/Chicago"), "2026-12-28");
assert.equal(audienceDate(Date.parse("2027-01-01T04:59:00Z")), "2026-12-31");

const niches = {
  screen: "Classic Hollywood and 1970s–1990s film legends. Behind-the-scenes stories, quiet acts of kindness, enduring careers, and viewer memories. Keanu Reeves, Tom Selleck, Sam Elliott, Kevin Costner, Clint Eastwood, Robin Williams, Patrick Swayze, Harrison Ford, Sandra Bullock, Betty White and other iconic actors. Independent fan storytelling in American English.",
  couples: "Enduring celebrity marriages, family ties, and lifelong real-life friendships behind the spotlight. Kurt Russell & Goldie Hawn, Tom Hanks & Rita Wilson, Michael J. Fox & Tracy Pollan, Pierce Brosnan & Keely Shaye Smith, Denzel & Pauletta Washington, Paul Newman & Joanne Woodward and other beloved stars. Independent fan storytelling in American English.",
};
const page = (topic: string, niche: string) => ({ topic, subjects: coreSubjects(niche), focus: focusSubject(niche) });

// One-subject Pages have a subject again; genres and leagues are not subjects.
assert.deepEqual(["Metallica", "Dolly Parton", "Kansas City Chiefs"].map(n => coreSubjects(n)), [["Metallica"], ["Dolly Parton"], ["Kansas City Chiefs"]]);
for (const n of ["NFL", "Music", "country music", "Hollywood movies", "Premier League", "US politics", "Breaking news", "Home gardening tips", "Tennis and golf", "Celebrity actors", ""]) assert.equal(focusSubject(n), undefined, n);

// Both Hollywood Pages see Denzel, listed or not; a one-act Page sees only its own world.
for (const niche of Object.values(niches)) assert.equal(eventsOn("2026-12-28", page("film", niche))[0].name, "Denzel Washington");
assert.equal(eventsOn("2026-12-28", page("celebrity", niches.couples))[0].label, "Denzel Washington's 72nd birthday");
assert.ok(eventsOn("2026-12-31", page("film", niches.screen)).some(e => e.label === "5th anniversary of Betty White's death"));
assert.deepEqual(eventsOn("2027-08-21", page("country", "Dolly Parton")).map(e => e.name), ["Kenny Rogers"]);
assert.deepEqual(eventsOn("2027-01-08", page("music", "Metallica")), []);
assert.equal(eventsOn("2027-08-03", page("music", "Metallica"))[0].name, "James Hetfield");
assert.ok(eventsOn("2026-12-29", page("nfl", "Kansas City Chiefs")).some(e => e.name === "Eric Berry"));
assert.equal(eventsOn("2027-01-17", page("film", niches.screen)).find(e => e.name === "Betty White")?.label, "Betty White would have turned 105");
assert.deepEqual(eventsOn("2026-12-28", page("news", "US politics")), []);

// Placement: only slots seen on the event's own US date, never a link slot, at most half of the day.
const slots = ["08:15", "10:45", "19:00", "22:15"].map((time, i) => ({ time, role: "ESVC"[i] }));
const post = (p: Partial<FacebookPost>) => ({ status: "posted", caption: "", comment: "", notes: "", ...p }) as unknown as FacebookPost;
const morning = placeEvents(slots, "2026-12-29", page("celebrity", niches.couples), []);
assert.deepEqual(morning.dates, ["2026-12-28", "2026-12-28", "2026-12-29", "2026-12-29"]);
assert.equal(morning.placed.find(e => e.name === "Denzel Washington")?.slot, 0);
assert.ok(morning.placed.length <= 2);
const buried = post({ postedAt: "2026-12-28T01:30:00Z", caption: "Pauletta turned down Denzel Washington before agreeing to marry him.\n\nThey first crossed paths on the 1977 television film Wilma.\n\nAs Denzel turns seventy-two today, the couple still laughs." });
assert.ok(placeEvents(slots, "2026-12-29", page("celebrity", niches.couples), [buried]).placed.some(e => e.name === "Denzel Washington"), "a passing mention does not cover the birthday");
const full = post({ postedAt: "2026-12-28T12:00:00Z", caption: "Happy 72nd birthday, Denzel Washington!\n\nWhich role made you a fan?" });
assert.ok(covers(full, { name: "Denzel Washington", kind: "birthday", date: "2026-12-28" }));
assert.ok(!placeEvents(slots, "2026-12-29", page("celebrity", niches.couples), [full]).placed.some(e => e.name === "Denzel Washington"), "a real birthday post is not repeated");
assert.equal(placeEvents([{ time: "08:15", role: "J" }], "2026-12-29", page("film", niches.screen), []).placed.length, 0);
assert.ok(placeEvents([{ time: "19:00", role: "E" }, { time: "22:00", role: "Q" }], "2026-12-29", page("film", niches.screen), []).missed.some(e => e.name === "Denzel Washington"), "yesterday's miss is reported");
const belated = placeEvents([{ time: "07:00", role: "E" }, { time: "10:00", role: "S" }, { time: "19:00", role: "Q" }, { time: "22:00", role: "C" }], "2026-12-30", page("celebrity", niches.couples), []);
assert.ok(belated.placed.some(e => e.name === "Denzel Washington" && e.belated && belated.dates[e.slot] === "2026-12-29"), "a missed core birthday takes a slot one day late");
assert.ok(!belated.missed.some(e => e.name === "Denzel Washington"));

// A recent loss stays on the desk for ten days, with the tributes counted.
const loss = (d: string, posts: FacebookPost[] = []) => placeEvents(slots, d, page("film", niches.screen), posts).losses;
assert.deepEqual(loss("2026-12-24").map(l => [l.name, l.core, l.tributes]), [["Clint Eastwood", true, 0]]);
assert.equal(loss("2026-12-30", [post({ postedAt: "2026-12-29T03:45:00Z", contentFormat: "tribute", caption: "Clint Eastwood had a thank-you just for his mom." })])[0].tributes, 1);
assert.deepEqual(loss("2027-01-05"), []);

// The Page's own file: rows need a source; a broken file never breaks the Page.
const own = parsePageEvents(JSON.stringify({ events: [{ name: "Tom Hardy Test", kind: "birthday", date: "1970-03-03", source: "https://example.com/a", weight: 3 }, { name: "No Source", kind: "birthday", date: "1970-03-03" }, { name: "Bad", kind: "party", date: "x", source: "https://a.b" }] }));
assert.deepEqual(own.map(e => e.name), ["Tom Hardy Test"]);
assert.equal(eventsOn("2027-03-03", { ...page("general", "Home gardening tips"), events: own })[0].level, "P1");
for (const bad of ["", "{", "null", "[1,null]", "{\"events\":3}"]) assert.deepEqual(parsePageEvents(bad), []);

// Holidays the old calendar did not know.
for (const [d, n] of [["2027-01-18", "Martin Luther King Jr. Day"], ["2027-02-14", "Valentine's Day"], ["2027-02-15", "Presidents' Day"], ["2027-06-19", "Juneteenth"]]) assert.ok(occasionsAround(d).some(o => o.offset === 0 && o.name === n), d + " " + n);

// A one-day-late wish names the only slot that can carry it; a running tribute never demands an extra post.
const plan = (name: string, niche: string, mode: PageGrowthMode, posts: FacebookPost[] = []) => strategyBrief({ page: { name, niche, folderName: name, folderPath: "D:/SEO FACEBOOK/pages/" + name, viaId: "v" } as unknown as FacebookPage, posts, blogs: [], rules: "", now: Date.parse("2026-12-29T18:45:00+07:00"), options: { mode, targetDate: "2026-12-30" } }).text;
const couples = plan("Timeless Starlight Stories", niches.couples, "launch"), film = plan("Silver Screen Keepsakes", niches.screen, "traffic");
assert.match(couples, /Optional tribute: Clint Eastwood/); assert.match(film, /P0 still open: Clint Eastwood \(core subject\)/);
assert.match(couples, /Already placed in slots: Denzel Washington[^\n]*missed yesterday, so a belated wish/);
assert.match(couples, /"allowedPairs":\["L01:BIRTHDAY","L02:BIRTHDAY","L13:BIRTHDAY"\][^\n]*-PersonName 'Denzel Washington' -Age 72 -Belated/);
assert.match(couples, /EDITORIAL LENS \[relationships\]/); assert.match(film, /EDITORIAL LENS \[film\]/);
assert.doesNotMatch(couples + film, /Rose or Carl\?/);
assert.match(film, /Mary Tyler Moore would have turned 90[^\n]*?Happy heavenly birthday[^\n]*?Line 2 of the caption is the question/);
assert.match(film, /birthday · Remembered on their birthday/); assert.doesNotMatch(film, /a warm birthday wish/);
const tributePost = post({ order: 15, viaId: "v", pageFolder: "Silver Screen Keepsakes", folderName: "015", postedAt: "2026-12-29T03:45:00Z", contentFormat: "tribute", caption: "Clint Eastwood had a thank-you just for his mom.", metrics: { reactions: 2, comments: 0, shares: 0, reach: 0 } as never });
assert.match(plan("Silver Screen Keepsakes", niches.screen, "launch", [tributePost]), /Tribute series running: Clint Eastwood[^\n]*no extra post/);

// Dolly Parton died on 2026-08-25: her own Page must never wish her a happy birthday.
const dolly = page("country", "Dolly Parton");
assert.deepEqual(eventsOn("2027-01-19", dolly).map(e => [e.name, e.gone, e.label]).slice(0, 1), [["Dolly Parton", true, "Dolly Parton would have turned 81"]]);
assert.deepEqual(lateSubjects("2026-12-30", dolly)[0], ["Dolly Parton", "2026-08-25"]);
assert.deepEqual(lateSubjects("2026-08-24", dolly), []);

// Whole briefs: the event reaches the slot, its format, its layout and nothing else in every mode.
const modes: PageGrowthMode[] = ["auto", "launch", "recovery", "growth", "traffic", "steady", "link_push"];
const H = 3600000;
let briefs = 0;
for (const [name, niche] of [["Silver Screen Keepsakes", niches.screen], ["Timeless Starlight Stories", niches.couples]]) for (const mode of modes) for (const date of ["2026-12-28", "2026-12-29", "2027-03-05"]) {
  const now = Date.parse(date + "T00:00:00+07:00") - 4 * H, where = name + "/" + mode + "/" + date;
  const { text } = strategyBrief({ page: { name, niche, folderName: name, folderPath: "D:/SEO FACEBOOK/pages/" + name, viaId: "v" } as unknown as FacebookPage, posts: [], blogs: [], rules: "", now, options: { mode, targetDate: date } });
  const rows = JSON.parse(text.split("\n\n").find(s => s.includes('"busyMinutesFromMidnight"'))!).choices[0].slots as { time: string; role: string; usDate: string; event?: string; contentFormat: string; allowedPairs: string[] }[];
  const event = rows.filter(s => s.event);
  briefs++;
  for (const s of rows) assert.equal(s.usDate, slotAudienceDate(date, s.time), where);
  assert.ok(event.length <= Math.max(1, Math.floor(rows.length / 2)), where + " half of the day");
  if (date === "2027-03-05") { assert.equal(event.length, 0, where + " nothing invented"); assert.ok(rows.every(s => !/^(birthday|anniversary|tribute) /.test(s.contentFormat)), where + " no event format without an event"); continue; }
  const open = rows.some(s => s.usDate === "2026-12-28" && !["I", "J"].includes(s.role));
  const denzel = event.find(s => s.event!.startsWith("Denzel Washington's 72nd birthday"));
  assert.equal(Boolean(denzel), open, where + " Denzel on his US date");
  if (denzel) {
    assert.match(denzel.contentFormat, /^birthday /, where);
    assert.equal(denzel.usDate, "2026-12-28", where);
    assert.deepEqual(denzel.allowedPairs, ["L01:BIRTHDAY", "L02:BIRTHDAY", "L13:BIRTHDAY", "L23:INFO"], where + " birthday design");
  }
}

// Photos are listed with work and year, event posts use their own design, sample people never reach a Page.
{
  const photoRights = ["bench","running"].map(scene => ({source: scene + ".jpg", basis: "owned", evidence: "Test fixture frame " + scene}));
  const base = { role: "S", imageSourceMode: "REAL_HD", layoutId: "L03", imageStyle: "CLEAN", photoRights };
  const run = (caption: string, p: object) => checkPost(caption, { ...base, ...p }).map(([c]: [string]) => c);
  const good = "Photos: 1) Tom Hanks | Forrest Gump | 1994 | on the bench; 2) Tom Hanks | Forrest Gump | 1994 | running\nPhoto subjects: Tom Hanks";
  assert.deepEqual(run("Tom Hanks paid for the running scenes himself in 1994.", { notes: good }), []);
  assert.ok(run("Tom Hanks paid for the running scenes himself in 1994.", { notes: "" }).includes("no-photo-list"));
  assert.ok(run("Tom Hanks filmed it in 1994.", { notes: good.replace(/1994/g, "2016") }).includes("photo-era"));
  assert.ok(run("Tom Hanks filmed it.", { notes: "Photos: 1) Tom Hanks | Forrest Gump | on the bench" }).includes("photo-undated"));
  assert.ok(run("Tom Hanks filmed it.", { notes: "Photos: 1) Tom Hanks | Forrest Gump | 1994" }).includes("photo-count"));
  assert.ok(run("Happy 70th birthday, Tom Hanks!", { contentFormat: "birthday", imageText: "x", notes: good }).includes("event-style"));
  assert.ok(run("Happy heavenly birthday, Robin Williams.", { contentFormat: "birthday", imageText: "x", layoutId: "L01", imageStyle: "BIRTHDAY", notes: good }).includes("living-card"));
  assert.ok(run("Rose Miller framed her first paycheck.", { notes: good }).includes("sample-copy"));
}

// A birthday saved in _events.json without a death date must never revive someone who has died.
{
  const saved = [{ name: "Mary Tyler Moore", kind: "birthday" as const, date: "1936-12-29", weight: 2 as const, source: "https://example.org/a" }, { name: "Local Star", kind: "birthday" as const, date: "1940-12-29", weight: 3 as const, source: "https://example.org/b" }, { name: "Local Star", kind: "death" as const, date: "2020-02-02", weight: 3 as const, source: "https://example.org/b" }];
  const day = eventsOn("2026-12-29", { ...page("film", niches.screen), events: saved });
  assert.deepEqual(day.filter(e => saved.some(s => s.name === e.name)).map(e => [e.name, e.gone, e.life]).sort(), [["Local Star", true, "1940 - 2020"], ["Mary Tyler Moore", true, "1936 - 2017"]]);
  const late = placeEvents([{ time: "08:30", role: "E" }, { time: "19:00", role: "S" }], "2026-12-31", { ...page("film", niches.screen), events: saved }, []);
  assert.ok(!late.missed.some(e => e.name === "Mary Tyler Moore") && !late.placed.some(e => e.belated));
}

// Weddings and releases: right design, right years, and no happy wish to a couple when one has died.
{
  const on = (date: string, topic: string, niche: string) => eventsOn(date, page(topic, niche));
  const newman = on("2027-01-29", "celebrity", niches.couples).find(e => e.name === "Paul Newman & Joanne Woodward")!;
  assert.deepEqual([newman.late, newman.together, newman.life], ["Paul Newman", 50, "1958 - 2008"]);
  assert.equal(on("2027-03-01", "country", "Johnny Cash").find(e => e.kind === "wedding")!.late, "June Carter Cash");
  const dollyWed = on("2027-05-30", "country", "Dolly Parton").find(e => e.kind === "wedding")!;
  assert.deepEqual([dollyWed.late, dollyWed.together, dollyWed.life], ["Carl Dean", 58, "1966 - 2025"]);
  assert.equal(on("2027-06-25", "celebrity", niches.couples).find(e => e.kind === "wedding")!.late, undefined);
  assert.ok(!on("2027-07-06", "film", niches.screen).some(e => e.name === "Forrest Gump"), "33 years is not a round number");
  assert.equal(on("2029-07-06", "film", niches.screen)[0].name, "Forrest Gump");
  const brief = (name: string, niche: string, date: string) => strategyBrief({ page: { name, niche, folderName: name, folderPath: "D:/SEO FACEBOOK/pages/" + name, viaId: "v" } as unknown as FacebookPage, posts: [], blogs: [], rules: "", now: Date.parse(date + "T00:00:00+07:00") - 4 * H, options: { mode: "launch", targetDate: date } }).text;
  const wed = brief("Timeless Starlight Stories", niches.couples, "2027-06-25");
  assert.match(wed, /"allowedPairs":\["L01:WEDDING","L13:WEDDING","L02:WEDDING"\][^\n]*-PersonName 'Denzel & Pauletta Washington' -Age 44\. /);
  const late = brief("Timeless Starlight Stories", niches.couples, "2027-01-29");
  assert.match(late, /-PersonName 'Paul Newman & Joanne Woodward' -Age 50 -LifeYears '1958 - 2008'/); assert.match(late, /Paul Newman has died: remember the marriage/);
  const film = brief("Silver Screen Keepsakes", niches.screen, "2027-08-21");
  assert.match(film, /"allowedPairs":\["L02:ANNIVERSARY","L01:ANNIVERSARY","L13:ANNIVERSARY"\][^\n]*-Title 'Dirty Dancing' -Age 40 -Subtitle '1987'/);
}

// The advisory check: the two real problems it was written for, and clean copy stays clean.
assert.deepEqual([...checked], cliches, "same phrase list in the brief and in the check");
const codes = (caption: string, p: object = {}) => checkPost(caption, p).map(([c]: [string]) => c);
assert.ok(codes("Clint Eastwood had a thank-you just for his mom.\n\nRemembering him this week, we keep coming back to one night.", { role: "E", contentFormat: "tribute" }).includes("buried-event"));
assert.ok(codes("Jane Fonda knew exactly who should play her dad.", { role: "S", notes: "Photo subjects: Henry Fonda, Katharine Hepburn" }).includes("wrong-face") === false, "a shared surname is not proof of a wrong face");
assert.ok(codes("Tom Hanks saw her on TV first.", { role: "S", notes: "Photo subjects: Billy Crystal" }).includes("wrong-face"));
assert.ok(codes("Happy 72nd birthday, Denzel Washington!", { contentFormat: "birthday", imageText: "HAPPY BIRTHDAY", scheduledAt: "2026-12-28T01:30:00Z", notes: "Event date: 2026-12-28" }).includes("too-early"));
assert.deepEqual(codes("Happy 72nd birthday, Denzel Washington!\n\nPauletta turned him down before she finally said yes. Forty-three years later, they're still side by side.", { role: "E", contentFormat: "birthday", imageText: "HAPPY 72ND BIRTHDAY", scheduledAt: "2026-12-29T01:15:00Z", notes: "Photo subjects: Denzel Washington, Pauletta Washington · Event date: 2026-12-28" }), []);
assert.ok(checkDay([{ caption: "A?", post: { notes: "Shape: scene", role: "S" } }, { caption: "B?", post: { notes: "Shape: scene", role: "E" } }]).length === 2);
assert.ok(codes("A summer afternoon.", {layoutId:"L05", imageStyle:"CLEAN", imageText:"HELLO"}).includes("clean-text"));
for (const count of [2,3,4,5,6]) {
  const notes = "Photos: " + Array.from({length:count}, (_,i) => (i+1)+") Studio session 1975").join("; ");
  for (const layoutId of ["L05", "L10"]) assert.equal(codes("Studio session.", {notes, layoutId, imageSourceMode:"REAL_HD"}).includes("photo-count"),
    layoutId === "L05" ? count !== 3 : count < 3 || count > 5);
}
console.log("PASS event radar: " + eventCalendar.length + " dates, US-day slots, Page scope, own events, " + briefs + " briefs, caption check");
