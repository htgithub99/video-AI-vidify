// Timely check, US calendar and the extra time-critical post across every topic, growth mode and Page state.
import assert from "node:assert/strict";
import { strategyBrief } from "../src/features/facebook-pages/lib/strategyBrief.js";
import { topicGroup } from "../src/features/facebook-pages/lib/topicProfiles.js";
import { fitsWindow, minuteOf, commitments } from "../src/features/facebook-pages/lib/postingWindows.js";
import type { FacebookPage, FacebookPost, PageGrowthMode } from "../src/types/facebookVia.js";

const H = 3600000;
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
const days: [string, string | null][] = [["2026-12-25", "Christmas Day"], ["2026-11-26", "Thanksgiving"], ["2026-03-03", null]];
const angles: Record<string, RegExp> = {
  sports: /a game played on that day/, music: /the story behind a classic song/, entertainment: /a classic film for the occasion/,
  news: /no forced greeting/, general: /a practical seasonal tip/,
};

const history = (folder: string, subject: string, now: number) => Array.from({ length: 30 }, (_, i) => {
  const order = i + 1, pub = now - (31 - order) * 18 * H, r = 12 + (order % 5);
  return {
    order, viaId: "v", pageFolder: folder, folderName: String(order).padStart(3, "0"), status: "posted", postedAt: new Date(pub).toISOString(),
    caption: `When ${subject} faced a turning point in ${1990 + order}, the moment changed how people remember what followed.`, comment: "", notes: "",
    layoutId: "L01", imageStyle: "CLEAN", imageSourceMode: "REAL_HD", role: order % 2 ? "S" : "Q",
    metrics: { reactions: r, comments: 2, shares: 1, reach: r * 20, reachKnown: true, missing: [], fetchedAt: new Date(now - H).toISOString(),
      history: [24, 72].filter(h => pub + h * H <= now).map(h => ({ at: new Date(pub + h * H).toISOString(), reach: r * 20, reactions: r, comments: 2, shares: 1, linkClicks: 0 })) },
  } as unknown as FacebookPost;
});

const perMode = new Map<string, number>(), extras = new Map<string, number>();
let briefs = 0;
for (const [topic, name, niche, subject] of pages) {
  const g = topicGroup(topic);
  const page = { name, niche, folderName: name, folderPath: "D:/SEO FACEBOOK/pages/" + name, viaId: "v" } as unknown as FacebookPage;
  for (const [date, occasion] of days) {
    const now = Date.parse(date + "T00:00:00+07:00") - 4 * H; // 20:00 VN the evening before
    for (const hist of [false, true]) for (const mode of modes) {
      const posts = hist ? history(name, subject, now) : [];
      const where = `${topic}/${mode}/${hist ? "hist" : "new"}/${date}`;
      const { text } = strategyBrief({ page, posts, blogs: [], rules: "", now, options: { mode, targetDate: date } });
      briefs++;
      const block = text.split("\n\n").find(s => s.startsWith("EVENT RADAR"));
      assert.ok(block, where + " timely block");
      assert.ok(block!.includes(g === "news" ? "the last 24 hours" : "the last 7 days"), where + " window");
      assert.ok(block!.includes("Watch the people and subjects in PAGE PROFILE") && text.includes(niche), where + " watch list");
      assert.equal(/on this day/.test(block!), g !== "news" && g !== "general", where + " on this day");
      assert.match(block!, /VN = \d{4}-\d\d-\d\d in the US/, where + " US dates");
      assert.match(block!, /Tribute and death rules/, where);
      const craft = text.split("\n\n").find(s => s.includes("STORY FIRST (before role wording"));
      assert.ok(craft && /SAY IT EARLY/.test(craft) && /C can open with a scene/.test(craft), where + " writing standard");
      assert.doesNotMatch(text, /No slot needs current news|Skip news searches and use/, where + " old ban");
      if (occasion) {
        assert.ok(block!.includes(occasion + " (" + date + ", the target date)"), where + " occasion");
        assert.match(block!, angles[g], where + " angle");
      } else assert.doesNotMatch(block!, /the target date\)/, where + " no false occasion");
      const active = /Strategy: (\w+)/.exec(text)?.[1] ?? "";
      assert.equal(block!.includes("During recovery prefer"), active === "recovery", where + " recovery line");
      assert.equal(block!.includes("During launch a timely post"), active === "launch", where + " launch line");
      // The extra post time must fit the posting window and keep 90 minutes from every slot and booking.
      const choice = JSON.parse(text.split("\n\n").find(s => s.includes('"busyMinutesFromMidnight"'))!).choices[0];
      const extra = /add ONE extra post at (\d\d:\d\d) VN/.exec(block!)?.[1];
      if (extra) {
        const taken = [...commitments(posts, date).busy, ...choice.suggestedTimesVN.map(minuteOf)];
        assert.ok(fitsWindow(minuteOf(extra), date, now, taken), where + " extra time " + extra);
        extras.set(mode, (extras.get(mode) ?? 0) + 1);
      } else assert.match(block!, /replace the latest unpublished non-link slot/, where + " fallback");
      perMode.set(mode, (perMode.get(mode) ?? 0) + 1);
    }
  }
}
assert.equal(briefs, 13 * 3 * 2 * 7);
// A full day still runs the timely check, but may only rewrite the latest unpublished non-link draft.
for (const [topic, name, niche] of pages) for (const mode of modes) {
  const page = { name, niche, folderName: name, folderPath: "D:/SEO FACEBOOK/pages/" + name, viaId: "v" } as unknown as FacebookPage;
  const date = "2026-12-25", now = Date.parse("2026-12-24T20:00:00+07:00");
  const drafts = ["07:30", "11:00", "15:00", "19:30"].map((t, i) => ({ order: 40 + i, viaId: "v", pageFolder: name, folderName: String(40 + i), status: "draft",
    scheduledAt: date + "T" + t + ":00+07:00", caption: "Draft " + i, comment: "", notes: "", assets: [], metrics: { reactions: 0, comments: 0, shares: 0, reach: 0 } } as unknown as FacebookPost));
  const { text } = strategyBrief({ page, posts: drafts, blogs: [], rules: "", now, options: { mode, targetDate: date } });
  const where = topic + "/" + mode + "/full";
  assert.match(text, /No additional posts/, where);
  assert.match(text, /EVENT RADAR/, where + " radar on full day");
  assert.match(text, /back up and rewrite the latest unpublished non-link draft/, where);
  assert.doesNotMatch(text, /add ONE extra post at/, where + " no extra on full day");
  if (topicGroup(topic) !== "news") assert.match(text, /Christmas Day \(2026-12-25, the target date\)/, where);
}
console.log(`PASS ${briefs} timely briefs + 91 full-day briefs: ` + modes.map(m => `${m} ${perMode.get(m)} (extra slot ${extras.get(m) ?? 0})`).join(", "));
