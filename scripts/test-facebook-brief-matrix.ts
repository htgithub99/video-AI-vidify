// Matrix regression for the "copy kế hoạch" brief: 13 topics x 7 growth modes x new/history Page x 2 dates.
import assert from "node:assert/strict";
import { strategyBrief } from "../src/features/facebook-pages/lib/strategyBrief.js";
import { dailyRoles, linkRole } from "../src/features/facebook-pages/lib/pagePlanRules.js";
import { engagementBait } from "../src/features/facebook-pages/lib/engagementBait.js";
import { baitMotives } from "../src/features/facebook-pages/lib/samplePlaybook.js";
import { layoutPrefs, topicGroup, topicProfiles } from "../src/features/facebook-pages/lib/topicProfiles.js";
import type { FacebookPage, FacebookPost, PageGrowthMode } from "../src/types/facebookVia.js";

const H = 3600000, D = 24 * H;
const now = Date.parse("2026-12-24T01:00:00+07:00");
const modes: PageGrowthMode[] = ["auto", "launch", "recovery", "growth", "traffic", "steady", "link_push"];
const pages: [string, string, string, string][] = [
  ["nfl", "Arrowhead Sideline Daily", "Kansas City Chiefs", "Patrick Mahomes"],
  ["soccer", "Red Kingdom Wire", "Premier League", "Mohamed Salah"],
  ["basketball", "Hardwood Legends", "NBA basketball", "LeBron James"],
  ["baseball", "Diamond Dugout", "MLB baseball", "Shohei Ohtani"],
  ["sports", "Center Court Daily", "Tennis and golf", "Serena Williams"],
  ["country", "Smoky Mountain Melodies", "Dolly Parton", "Dolly Parton"],
  ["music", "Golden Hits Rewind", "Classic rock music", "Freddie Mercury"],
  ["film", "Behind The Screen", "Hollywood movies", "Tom Hanks"],
  ["celebrity", "Silver Veil Stories", "Celebrity actors", "Meryl Streep"],
  ["entertainment", "Late Night Buzz", "Entertainment showbiz", "Jimmy Fallon"],
  ["politics", "Capitol Brief", "US politics", "the Senate budget vote"],
  ["news", "Morning Wire Today", "Breaking news", "the city council"],
  ["general", "Backyard Garden Club", "Home gardening tips", "tomato seedlings"],
];
const BAIT = "Can we get 1,000 comments saying YES? @followers Let’s make it happen! 👇";

const history = (folder: string, subject: string) => Array.from({ length: 30 }, (_, i) => {
  const order = i + 1, pub = now - (31 - order) * 18 * H;
  const caption = order === 12 ? BAIT : `When ${subject} faced a turning point in ${1990 + order}, the moment changed how people remember what followed.`;
  const r = order === 12 ? 300 : 12 + (order % 5);
  return {
    order, viaId: "v", pageFolder: folder, folderName: String(order).padStart(3, "0"), status: "posted",
    postedAt: new Date(pub).toISOString(), caption, comment: "", notes: "", layoutId: "L01", imageStyle: "CLEAN", imageSourceMode: "REAL_HD", role: order % 2 ? "S" : "Q",
    metrics: { reactions: r, comments: 2, shares: 1 + (order % 3), reach: r * 20, reachKnown: true, missing: [], fetchedAt: new Date(now - H).toISOString(),
      history: [24, 72].filter(h => pub + h * H <= now).map(h => ({ at: new Date(pub + h * H).toISOString(), reach: r * 20, reactions: r, comments: 2, shares: 1, linkClicks: 0 })) },
  } as unknown as FacebookPost;
});

assert.ok(engagementBait(BAIT));
assert.ok(!engagementBait("Dolly Parton wrote Jolene and I Will Always Love You on the same day in 1972."));
assert.deepEqual(new Set(baitMotives(BAIT)), new Set(["mass_mention", "collective_goal", "affirmation"]));

let briefs = 0;
const nightSlots = new Map<string, number>();
for (const [topic, name, niche, subject] of pages) {
  const page = { name, niche, folderName: name, folderPath: "D:/SEO FACEBOOK/pages/" + name, viaId: "v" } as unknown as FacebookPage;
  const group = topicGroup(topic), profile = topicProfiles[group], prefs = layoutPrefs[group];
  for (const posts of [[], history(name, subject)]) for (const mode of modes) for (const offset of [1, 2]) {
    const targetDate = new Date(now + offset * D).toISOString().slice(0, 10);
    const where = `${topic}/${mode}/${posts.length ? "hist" : "new"}/${offset}`;
    const { text } = strategyBrief({ page, posts, blogs: [], rules: "", now, options: { mode, targetDate } });
    briefs++;
    assert.ok(text.length > 2000, where);
    assert.doesNotMatch(text, /Can we get 1,000 comments/, where + " leaked bait");
    assert.doesNotMatch(text, /Never imitate/, where + " learns motives instead");
    if (posts.length) assert.match(text, /learn why they worked/, where);
    assert.match(text, /use ONLY Wikimedia Commons and Google Images/, where + " image sources");
    assert.match(text, /Prefer color photos/, where + " color preference");
    assert.match(text, /Colour photos only: never leave black-and-white/, where + " colour photos only");
    assert.match(text, /Series for this Page:/, where + " series");
    assert.match(text, /Link ladder: rung \d\/\d/, where + " ladder");
    if (group === "news") assert.match(text, /No fan-story invitations/, where);
    const choices = JSON.parse(text.split("\n\n").find(s => s.includes('"busyMinutesFromMidnight"'))!).choices[0];
    const slots = choices.slots as { role: string; time: string; allowedPairs: string[]; playbook: string; remake?: unknown }[];
    const roles = slots.map(s => s.role);
    for (const s of slots) {
      assert.ok(s.playbook && s.playbook.length > 20, where + " playbook");
      assert.ok(s.allowedPairs.length > 0, where + " pairs");
      // Avoided layouts never appear unless nothing else fits the role.
      const avoided = s.allowedPairs.filter(p => prefs.avoid.some(a => p === a || p.startsWith(a + ":")));
      assert.ok(!avoided.length || avoided.length === s.allowedPairs.length, where + " avoid " + avoided);
      // On a new Page (no measured winners) a preferred layout leads whenever one is allowed.
      const preferred = prefs.prefer[s.role] ?? [];
      if (!posts.length && mode !== "launch" && s.allowedPairs.some(p => preferred.some(e => p === e || p.startsWith(e + ":"))))
        assert.ok(preferred.some(e => s.allowedPairs[0] === e || s.allowedPairs[0].startsWith(e + ":")), where + " preferred first " + s.allowedPairs[0]);
    }
    if (!roles.some(r => r === "Q" || r === "C")) assert.doesNotMatch(text, /Q and C must show the complete question/, where);
    if (roles.some(r => r === "I" || r === "J")) assert.match(text, /Full story: <URL>/, where + " link formula");
    if (mode === "launch" && !profile.launchLinkDays.length) assert.ok(!roles.some(r => r === "I" || r === "J"), where + " launch link");
    if (!roles.some(r => ["N", "I", "J"].includes(r))) assert.match(text, /No slot needs current news/, where);
    if (mode === "auto" && !posts.length) assert.equal(roles.length, 2, where + " auto sparse");
    if (mode === "launch") assert.ok(!slots.some(s => s.remake), where + " no remake during launch");
    if (choices.suggestedTimesVN.includes("00:30")) nightSlots.set(group, (nightSlots.get(group) ?? 0) + 1);
  }
}
assert.equal(briefs, 364);
assert.ok((nightSlots.get("sports") ?? 0) > 0, "sports night slot");
assert.deepEqual([...nightSlots.keys()], ["sports"]);

// Link conversion survives the two-role steady truncation, for every topic.
const proven = { quota: 1, proof: 3, all: { measured: 10 } } as never;
for (const [topic] of pages) {
  const steady = dailyRoles(topic as never, "steady", "2026-12-30", "2026-12-25", [], now, proven, 1);
  assert.ok(steady.roles.some(linkRole), topic + " steady link");
}
// Launch link days follow the topic profile.
const launchDay = (topic: "nfl" | "country" | "film" | "news", day: number) =>
  dailyRoles(topic, "launch", new Date(Date.parse("2026-12-01") + (day - 1) * D).toISOString().slice(0, 10), "2026-12-01", [], now, proven, 1).roles;
assert.ok(launchDay("nfl", 6).some(linkRole) && launchDay("nfl", 8).some(linkRole));
assert.equal(launchDay("nfl", 1).length, 3);
assert.ok(!launchDay("country", 6).some(linkRole) && launchDay("country", 10).some(linkRole));
assert.ok(![6, 8, 10, 12].some(d => launchDay("film", d).some(linkRole) || launchDay("news", d).some(linkRole)));

console.log(`PASS ${briefs} briefs: 13 topics x 7 modes, playbook, layouts, series, ladder, link formula, bait motives, image sources`);
