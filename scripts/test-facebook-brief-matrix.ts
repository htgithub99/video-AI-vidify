// Matrix regression for the "copy kế hoạch" brief: 13 topics x 7 growth modes x new/history Page x 2 dates.
import assert from "node:assert/strict";
import { modes, pages } from "./facebook-plan-fixtures.js";
import { analyzeFacebookPageStrategy } from "../src/features/facebook-pages/lib/facebookPageStrategyEngine.js";
import { buildAiMarketingDirectorPrompt } from "../src/features/facebook-pages/server/services/facebookAiMarketingService.js";
import { strategyBrief } from "../src/features/facebook-pages/lib/strategyBrief.js";
import { normalizePostMetrics } from "../src/features/facebook-pages/server/services/facebookScanService.js";
import { assignFormats } from "../src/features/facebook-pages/lib/contentFormats.js";
import { pointerKind, pointerTest, clickRate24h } from "../src/features/facebook-pages/lib/linkPointer.js";
import { CAPTION_LINK_BAIT_REGEX, META_DEMOTION_PHRASE_REGEX, resolveLinkSlotCommentPair } from "../src/features/facebook-pages/lib/facebookPageStrategyEngine.js";
import { dailyRoles, linkRole } from "../src/features/facebook-pages/lib/pagePlanRules.js";
import { engagementBait } from "../src/features/facebook-pages/lib/engagementBait.js";
import { baitMotives } from "../src/features/facebook-pages/lib/samplePlaybook.js";
import { extraPostTime, occasionsAround } from "../src/features/facebook-pages/lib/hotTopics.js";
import { layoutPrefs, topicGroup, topicProfiles } from "../src/features/facebook-pages/lib/topicProfiles.js";
import { coldPage } from "../src/features/facebook-pages/lib/pagePlanRules.js";
import type { FacebookPage, FacebookPost, PageGrowthMode, PageDevelopment } from "../src/types/facebookVia.js";

const H = 3600000, D = 24 * H;
const now = Date.parse("2026-12-24T01:00:00+07:00");
const BAIT = "Can we get 1,000 comments saying YES? @followers Let’s make it happen! 👇";

const history = (folder: string, subject: string) => Array.from({ length: 30 }, (_, i) => {
  const order = i + 1, pub = now - (31 - order) * 18 * H;
  const caption = order === 12 ? BAIT : order === 24 ? "Which moment in the story stands out? Pick one letter and tell us why." : `When ${subject} faced a turning point in ${1990 + order}, the moment changed how people remember what followed.`;
  const r = order === 12 ? 300 : order === 24 ? 250 : 12 + (order % 5);
  return {
    order, assets:[], blogAssets:[], postUrl:"", blogUrl:"", blogSlug:"", blogTitle:"", blogBody:"", viaId: "v", pageFolder: folder, folderName: String(order).padStart(3, "0"), status: "posted",
    postedAt: new Date(pub).toISOString(), caption, comment: "", notes: "", layoutId: "L01", imageStyle: "CLEAN", imageSourceMode: "REAL_HD", role: order % 2 ? "S" : "Q",
    metrics: { reactions: r, comments: 2, shares: 1 + (order % 3), reach: r * 20, reachKnown: true, missing: [], fetchedAt: new Date(now - H).toISOString(),
      history: [24, 72].filter(h => pub + h * H <= now).map(h => ({ at: new Date(pub + h * H).toISOString(), reach: r * 20, reactions: r, comments: 2, shares: 1, linkClicks: 0 })) },
  } as unknown as FacebookPost;
});

assert.ok(engagementBait(BAIT));
assert.ok(!engagementBait("Dolly Parton wrote Jolene and I Will Always Love You on the same day in 1972."));
assert.deepEqual(new Set(baitMotives(BAIT)), new Set(["mass_mention", "collective_goal", "affirmation"]));

let briefs = 0, groupBriefs = 0;
const nightSlots = new Map<string, number>();
for (const [topic, name, niche, subject] of pages) {
  const page = { name, niche, folderName: name, folderPath: "D:/SEO FACEBOOK/pages/" + name, viaId: "v" } as unknown as FacebookPage;
  const group = topicGroup(topic), profile = topicProfiles[group], prefs = layoutPrefs[group];
  for (const posts of [[], history(name, subject)]) for (const mode of modes) for (const offset of [1, 2]) {
    const targetDate = new Date(now + offset * D).toISOString().slice(0, 10);
    const where = `${topic}/${mode}/${posts.length ? "hist" : "new"}/${offset}`;
    const { text } = strategyBrief({ page, posts, blogs: [], rules: "", now, options: { mode, targetDate } });
    briefs++;
    if (!posts.length) {
      const options = { mode, targetDate };
      const report = analyzeFacebookPageStrategy(page, [], now, "vi", options);
      const director = buildAiMarketingDirectorPrompt(page, [], report, null, null, options);
      const schedule = director.split("\n").find(l => l.startsWith("Lịch VN gợi ý."))!;
      const rows = JSON.parse(schedule.slice(schedule.indexOf("["))) as { suggestedAngle?: string; writingGoal: string }[];
      assert.equal(rows.length, report.nextDaySlots.length, where);
      assert.ok(rows.every(row => row.writingGoal && (row.suggestedAngle || director.includes("Sự kiện phải lên lịch"))), where);
      assert.doesNotMatch(director, /Chọn cấu trúc theo câu hỏi trong caption/);
    } else {
      const examples = text.split("\n").find(l => l.startsWith("Recent and contrasting"))!;
      const registry = text.split("\n").find(l => l.startsWith("Already drafted"))!;
      assert.doesNotMatch(text, /pick one letter and tell us why/i, where);
      assert.doesNotMatch(examples, /"post":24,/, where);
      const brief = JSON.parse(text.split("\n").find(l=>l.startsWith('{"budget"'))!);
      for (const slot of brief.choices[0].slots) {
        assert.ok(![...slot.anchorCandidates,...slot.pageCandidates,slot.remake?.post].includes(24),where);
      }
      const options = {mode,targetDate};
      const report = analyzeFacebookPageStrategy(page,posts,now,"vi",options);
      const director = buildAiMarketingDirectorPrompt(page,posts,report,null,null,options);
      assert.doesNotMatch(director,/pick one letter and tell us why/i,where);
      assert.match(director,/"order":24,"use":"counts only"/,where);
      const refs = [...registry.matchAll(/"ref":(\d+)/g)];
      assert.ok(refs.length > 0, where);
      for (const [, id] of refs) assert.ok(examples.includes('"post":' + id + ','), where + " missing example " + id);
    }
    assert.ok(text.length > 2000, where);
    assert.doesNotMatch(text, /Can we get 1,000 comments/, where + " leaked bait");
    assert.doesNotMatch(text, /Never imitate/, where + " learns motives instead");
    if (posts.length) assert.match(text, /Excluded from writing examples.*avoid only/, where);
    assert.match(text, /Real photos come from Wikimedia Commons, Google Images and the Page's own folders/, where + " image sources");
    assert.match(text, /including the archival side of an L13/, where + " colourise incl. L13");
    assert.match(text, /do not re-pose, turn or redraw faces/, where + " no face re-posing");
    assert.match(text, /Colour photos only: never leave black-and-white/, where + " colour photos only");
    assert.match(text, /Series for this Page:/, where + " series");
    assert.doesNotMatch(text, /\b1 posts? (are|have)\b|\b1 posted posts\b/, where + " plural");
    if (text.includes("Recent and contrasting")) assert.match(text, /learn the subject and motive only, never reuse their wording/, where + " examples note");
    assert.ok(!text.split("\n").some(l => l.startsWith(name + " · ") && l.includes(niche)), where + " niche not repeated in audience line");
    if (/\nL05 · /.test(text) && text.includes("L05 shot order")) assert.match(text, /a Q on L05:CLEAN uses three photos of its one named subject/, where);
    assert.match(text, /Shared renderer: build every layout with the app's own renderer[\s\S]*render-facebook-post-layout\.ps1' -LayoutId/, where + " shared renderer");
    assert.match(text, /Link ladder: rung \d\/\d/, where + " ladder");
    // Writing standard, topic-true caption lengths and mature references in every mode.
    assert.match(text, /WRITING STANDARD \(every slot, every mode\)/, where + " writing standard");
    assert.match(text, /PAGE PROFILE \(read before planning[\s\S]*- What it covers: [\s\S]*- Fit test for each slot/, where + " page profile");
    assert.match(text, /C can open with a scene/, where);
    assert.match(text, /Banned filler, even where the Page bio uses it: .*still shine/, where + " cliches");
    assert.match(text, /For E slots the question is optional/, where + " E question optional");
    assert.doesNotMatch(text, /60-year-old|cut a fifth|For Q, C and V slots that question is the first line/, where + " no mechanical writing rules");
    assert.match(text, /Do not repeat a story or event this Page used in the last 14 days/, where + " star loyalty");
    assert.doesNotMatch(text, /\.\. /, where + " double period");
    // New quality rules appear exactly once per plan (no duplicated requirements).
    const once = (re: RegExp, name: string) => assert.equal((text.match(new RegExp(re.source, "g")) || []).length, 1, where + " once: " + name);
    once(/Every slot, news or not: check each name, year, title, role and event against a reliable source/, "fact check");
    once(/quotation marks only when a source gives them verbatim/, "verbatim quotes");
    once(/Avoid featuring the same lead twice|Use different aspects of this Page/, "same-day person");
    once(/start the comment with the key, one choice per line/, "choice key");
    once(/show each person at the time of the work, year or event the caption names/, "photo era");
    once(/use the same kind of photo in every cell/, "grid consistency");
    once(/Match lighting, color and era across panels/, "panel match");
    once(/THE RIGHT PHOTOS \(as important as the caption/, "photo steps");
    once(/change the STORY, not the honesty of the picture/, "no stand-in photo");
    once(/On every image write the word AND, never a loose &/, "and on images");
    once(/MAKE THEM FEEL IT\. /, "one feeling");
    once(/-SubjectBoxes is required on every layout/, "subject boxes");
    assert.doesNotMatch(text, /switch to a layout that needs fewer photos|on the composite/, where + " old photo rules");
    assert.equal(/EVENT DESIGNS \(/.test(text), group !== "news" && group !== "general", where + " event designs");
    once(/EVENT RADAR \(do this first/, "event radar");
    once(/STORY FIRST \(before role wording/, "story first");
    once(/SAY IT EARLY: /, "say it early");
    once(/SOUND LIKE A PERSON: /, "human voice");
    once(/IMAGE TELLS THE SAME STORY: /, "image match");
    assert.match(text, /node scripts\/check-facebook-post\.mjs/, where + " caption check step");
    once(/starts a tribute series: at most one post a day for up to 10 days/, "tribute series");
    once(/At most one exact date \(month and day\) per caption/, "one date");
    once(/Timely check: …/, "timely note");
    assert.match(text, /without a caption word quota/, where);
    assert.match(text, /Compare core stories/, where);
    assert.match(text, /photoRights/, where);
    assert.doesNotMatch(text, /ceilings, not targets|20–60 words|No licence or author records/, where);
    assert.doesNotMatch(text, /Do not seek a second source|tình tiết bỏ lửng|fresh news item from the last 6 hours/, where + " old rules");
    const standLine = text.split("\n").find(l => l.startsWith("Page standouts"));
    if (standLine) for (const m of standLine.matchAll(/"ageHours":(\d+)/g)) assert.ok(Number(m[1]) >= 24, where + " young standout " + m[1]);
    if (group === "news") assert.match(text, /No fan-story invitations/, where);
    const choices = JSON.parse(text.split("\n\n").find(s => s.includes('"busyMinutesFromMidnight"'))!).choices[0];
    const slots = choices.slots as { role: string; time: string; allowedPairs: string[]; contentFormat: string; playbook: string; otherFormatsIfBetter?: string[]; requiredPairByFormat?: Record<string, string>; remake?: unknown }[];
    {
      const fmts = (choices.slots as { role: string; contentFormat: string }[]).map(x => x.contentFormat.split(" · ")[0]);
      assert.equal(new Set(fmts).size, fmts.length, where + " one format per slot: " + fmts);
      for (const [k, x] of (choices.slots as { role: string }[]).entries()) if (x.role === "I" || x.role === "J") assert.ok((["sports", "music", "entertainment"].includes(group) ? ["family", "tribute", "project_news", "backstage", "career_timeline", "friendship", "kindness", "comeback", "milestone", "then_now", "field_note", "impact"] : ["project_news", "tribute", "backstage", "anniversary", "impact", "field_note", "then_now", "milestone"]).includes(fmts[k]), where + " link format " + fmts[k]);
      if (group === "news") assert.ok(!fmts.some(f => ["fan_whatif", "matchup", "vote"].includes(f)), where + " news formats");
    }
    if (mode === "launch") assert.ok(slots.length >= 3 || posts.length > 0, where + " launch ramps to at least three posts: " + slots.length);
    const roles = slots.map(s => s.role);
    for (const s of slots) {
      assert.ok(s.playbook && s.playbook.length > 20, where + " playbook");
      assert.ok(s.allowedPairs.length > 0, where + " pairs");
      if (s.role === "V" && s.otherFormatsIfBetter) {
        for (const f of [s.contentFormat.split(" · ")[0], ...s.otherFormatsIfBetter]) {
          const pair = s.requiredPairByFormat?.[f];
          if (f === "memory_question") continue;
          assert.ok(pair && s.allowedPairs.includes(pair), where + " missing pair for " + f);
          if (f === "vote") assert.equal(pair, "L09:INFO");
          if (f === "career_timeline") assert.equal(pair, "L20:INFO");
          if (f === "matchup") assert.ok(["L04:MATCHUP", "L16:OVERLAY"].includes(pair));
        }
        if (s.allowedPairs.length === 1 && s.allowedPairs[0] === "L04:MATCHUP") assert.deepEqual(s.otherFormatsIfBetter, []);
      }
      // Avoided layouts never appear unless nothing else fits the role.
      const avoided = s.allowedPairs.filter(p => prefs.avoid.some(a => p === a || p.startsWith(a + ":")));
      assert.ok(!avoided.length || avoided.length === s.allowedPairs.length, where + " avoid " + avoided);
      // A compatible story-specific layout has priority over the general Page preference.
      const formatLead = ({ matchup: "L04", vote: "L09", career_timeline: "L20" } as Record<string, string>)[s.contentFormat.split(" · ")[0]];
      const preferred = prefs.prefer[s.role] ?? [];
      if (formatLead && s.allowedPairs.some(p => p.startsWith(formatLead + ":"))) {
        assert.ok(s.allowedPairs[0].startsWith(formatLead + ":"), where + " format layout " + formatLead);
      } else if (!posts.length && mode !== "launch" && s.allowedPairs.some(p => preferred.some(e => p === e || p.startsWith(e + ":"))))
        assert.ok(preferred.some(e => s.allowedPairs[0] === e || s.allowedPairs[0].startsWith(e + ":")), where + " preferred first " + s.allowedPairs[0]);
    }
    if (!roles.some(r => r === "Q" || r === "C")) assert.doesNotMatch(text, /Q and C must show the complete question/, where);
    // Group layouts (L17 name grid, L18 group then-and-now): optional for S/G/J, never first on a new Page, never for news or general Pages.
    for (const sl of slots) {
      const grp = sl.allowedPairs.filter(p => p.startsWith("L17") || p.startsWith("L18"));
      if (group === "news" || group === "general") assert.equal(grp.length, 0, where + " no group layout " + sl.role);
      else if (sl.role === "S") assert.ok(sl.allowedPairs.includes("L18:INFO") && sl.allowedPairs.includes("L17:INFO"), where + " S group layouts");
      else if (sl.role === "J") assert.ok(sl.allowedPairs.includes("L18:INFO"), where + " J group then-and-now");
      if (!["S", "G", "J"].includes(sl.role)) assert.equal(grp.length, 0, where + " group layout on " + sl.role);
      if (!posts.length && grp.length) assert.ok(!grp.includes(sl.allowedPairs[0]), where + " group layout not first");
    }
    if (/\nL17 · Six-portrait name grid/.test(text)) assert.match(text, /Group layouts \(L17–L23\): real photos only[\s\S]*L17: six cells in reading order/, where + " L17 notes");
    if (/\nL18 · Group then and now/.test(text)) assert.match(text, /L18: four people as in the layout entry \(colourise black-and-white archival photos\)\. Row tags/, where + " L18 notes");
    if (!/\nL1[78] · /.test(text)) assert.doesNotMatch(text, /L17\/L18 group layouts/, where + " no stray group notes");
    else groupBriefs++;
    for (const q of slots.filter(x => x.role === "Q")) {
      if (group === "news") assert.ok(!q.allowedPairs.includes("L05:CLEAN"), where + " news Q keeps text");
      else {
        assert.ok(q.allowedPairs.includes("L05:CLEAN") && q.allowedPairs[0] !== "L05:CLEAN", where + " Q clean triptych as alternate " + q.allowedPairs);
        assert.match(text, /except a Q on L05:CLEAN: three big photos of the same named person, no text on the image/, where);
        assert.match(text, /\nL05 · Angled triptych/, where + " L05 geometry listed");
      }
    }
    if (roles.some(r => r === "I" || r === "J")) assert.match(text, /Full story: <URL>/, where + " link formula");
    if (roles.some(r => r === "I" || r === "J")) {
      assert.match(text, /Name what the article adds where it fits naturally/, where + " click pointer");
      assert.match(text, /pin it as soon as it is posted/, where + " pin link comment");
      assert.match(text, /Link pointer test \(24h link clicks per reach\): detail \d+ posts?, median [^;]+; visual \d+ posts?, median .+Today's first link post uses a (?:detail|visual) pointer/, where + " click test");
      assert.match(text, /linkPointer \(\\"detail\\" or \\"visual\\"|linkPointer \("detail" or "visual"/, where + " post.json linkPointer");
      assert.match(text, /bare pointers such as read more below, check the comments or link below/, where + " bare pointer banned");
    }
    if (mode === "launch" && !profile.launchLinkDays.length) assert.ok(!roles.some(r => r === "I" || r === "J"), where + " launch link");
    assert.match(text, /EVENT RADAR \(do this first, about 5 minutes/, where + " timely check");
    assert.match(text, /Tribute and death rules: apply the two-outlet rule/, where + " tribute rules");
    assert.match(text, /add ONE extra post at \d\d:\d\d VN|replace the latest unpublished non-link slot/, where + " hot slot");
    if (!roles.some(r => ["N", "I", "J"].includes(r))) assert.match(text, /No slot is a news slot today/, where);
    if (mode === "auto" && !posts.length) assert.equal(roles.length, 2, where + " auto sparse");
    if (mode === "launch") assert.ok(!slots.some(s => s.remake), where + " no remake during launch");
    if (choices.suggestedTimesVN.includes("00:30")) nightSlots.set(group, (nightSlots.get(group) ?? 0) + 1);
  }
}
assert.equal(briefs, 364);
assert.ok(groupBriefs > 50, "group layouts offered in " + groupBriefs + " briefs");
process.stdout.write("group layout briefs " + groupBriefs + "\n");

// A cold page should test reader interests without imposing a question quota.
const coldNow = Date.parse("2026-12-25T20:00:00+07:00");
const coldPosts = (folder: string) => Array.from({ length: 6 }, (_, i) => ({ order: i + 1, viaId: "v", pageFolder: folder, folderName: String(i + 1).padStart(3, "0"), status: "posted",
  postedAt: new Date(coldNow - (i + 1) * 14 * H).toISOString(), caption: "A real story about a real person number " + i, comment: "", notes: "", role: i % 2 ? "S" : "E",
  layoutId: "L01", imageStyle: "CLEAN", imageSourceMode: "REAL_HD", metrics: { reactions: i % 3, comments: 0, shares: 0, reach: 0, missing: [], fetchedAt: new Date(coldNow - H).toISOString() } } as unknown as FacebookPost));
assert.ok(coldPage(coldPosts("x"), coldNow));
assert.ok(!coldPage(history("x", "y"), now));
let coldBriefs = 0, withoutQuestionQuota = 0;
for (const [topic, name, niche] of pages) for (const mode of modes) {
  const page = { name, niche, folderName: name, folderPath: "D:/SEO FACEBOOK/pages/" + name, viaId: "v" } as unknown as FacebookPage;
  const { text } = strategyBrief({ page, posts: coldPosts(name), blogs: [], rules: "", now: coldNow, options: { mode, targetDate: "2026-12-27" } });
  const where = topic + "/" + mode + "/cold";
  assert.match(text, /COLD PAGE/, where);
  const slots = JSON.parse(text.split("\n\n").find(s => s.includes('"busyMinutesFromMidnight"'))!).choices[0].slots as { role: string; time: string; purpose: string; contentFormat: string; allowedPairs: string[]; series?: string; commentThemes?: string[] }[];
  const nonLink = slots.filter(s => s.role !== "I" && s.role !== "J");
  // Date-bound formats always carry an undated fallback; no slot promises to feature replies;
  // a recap only with scanned comments; sports-only wording stays on sports Pages; the format leads the layout.
  for (const s of slots) {
    if (/^(birthday|anniversary|tribute) /.test(s.contentFormat)) assert.match(s.contentFormat, /otherwise write the slot as (?!birthday|anniversary|tribute)\w+ · .+ and record "\w+"\.$/, where + " fallback " + s.contentFormat);
    else assert.doesNotMatch(s.contentFormat, /otherwise write the slot as/, where);
    if (s.series && /^Fan stories recap/.test(s.series)) assert.ok(s.commentThemes?.length, where + " recap without comments");
    if (topicGroup(topic) !== "sports") assert.doesNotMatch(s.purpose, /Score predictions/, where);
    if (/^matchup /.test(s.contentFormat) && s.allowedPairs.some(p => p.startsWith("L04:"))) assert.match(s.allowedPairs[0], /^L04:/, where);
    if (/^matchup /.test(s.contentFormat) && s.allowedPairs.some(p => p.startsWith("L04:"))) assert.ok(s.allowedPairs.every(p => p.startsWith("L04:")) && /exempt from the layout rotation/.test((s as { layoutRule?: string }).layoutRule ?? ""), where + " matchup needs both choices");
    const usDay = (s as { usDay?: string; time?: string }).usDay, time = (s as { time?: string }).time ?? "";
    if (time < "12:00") assert.match(usDay ?? "", /never call the target date's birthday/, where + " " + time); else assert.equal(usDay, undefined, where + " " + time);
  }
  assert.doesNotMatch(text, /will feature a few|We'll feature/i, where);
  if (text.includes("MATCHUP: -Title")) assert.match(text, /-Subtitle is required/, where + " matchup subtitle");
  if (text.includes("MATCHUP: -Title")) assert.match(text, topicGroup(topic) === "sports" ? /MATCHUP: -Title is only the short centre word: pass -Title "VS"/ : /MATCHUP: -Title is only the short centre word: pass -Title "OR"/, where + " matchup word");
  const easy = nonLink.filter(s => ["Q", "C", "V"].includes(s.role)).length;
  if (easy < Math.ceil(nonLink.length / 2)) withoutQuestionQuota++;
  assert.match(text,/without forcing a question or a vote/,where);
  coldBriefs++;
}
assert.equal(coldBriefs, 91);
assert.ok(withoutQuestionQuota > 0);

// Calendar: fixed and floating US occasions, and one Christmas brief per topic group with its own angle.
const names = (d: string) => occasionsAround(d).filter(o => o.offset === 0).map(o => o.name);
assert.deepEqual(names("2026-12-25"), ["Christmas Day"]);
assert.deepEqual(names("2026-11-26"), ["Thanksgiving"]);
assert.deepEqual(names("2026-05-10"), ["Mother's Day"]);
assert.deepEqual(names("2026-04-05"), ["Easter"]);
assert.deepEqual(names("2026-03-03"), []);
const xmasNow = Date.parse("2026-12-24T20:00:00+07:00");
const angles: Record<string, RegExp> = { nfl: /game played on that day/, country: /story behind a classic song/, film: /classic film for the occasion/, news: /no forced greeting/, general: /seasonal tip/ };
for (const [topic, name, niche] of pages.filter(([t]) => t in angles)) {
  const page = { name, niche, folderName: name, folderPath: "D:/SEO FACEBOOK/pages/" + name, viaId: "v" } as unknown as FacebookPage;
  for (const mode of ["launch", "growth", "recovery", "link_push"] as PageGrowthMode[]) {
    const { text } = strategyBrief({ page, posts: [], blogs: [], rules: "", now: xmasNow, options: { mode, targetDate: "2026-12-25" } });
    assert.match(text, /Christmas Day \(2026-12-25, the target date\)/, topic + "/" + mode + " christmas");
    assert.match(text, angles[topic], topic + "/" + mode + " angle");
    assert.ok(text.includes(niche), topic + " watch list");
  }
}
// Extra time-critical post: first free time, or none when the day is full.
assert.equal(extraPostTime("2026-12-26", xmasNow, [], ["07:30", "18:00"]), "09:00");
assert.equal(extraPostTime("2026-12-26", xmasNow, Array.from({ length: 12 }, (_, i) => 420 + i * 90), []), undefined);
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

// Real-Page shapes: a relationship Page gets its own voice, the bio is theme only, the watch list ends cleanly,
// early link modes say they override the launch wait, and an empty scan queue does not ask for a scan.
import { webRules } from "../src/features/facebook-pages/lib/webEditorial.js";
const realPages = [
  { name: "Timeless Starlight Stories", rel: true, niche: "Enduring celebrity marriages, family ties, and lifelong real-life friendships behind the spotlight. Kurt Russell & Goldie Hawn, Tom Hanks & Rita Wilson, Michael J. Fox & Tracy Pollan, Pierce Brosnan & Keely Shaye Smith, Denzel & Pauletta Washington, Paul Newman & Joanne Woodward and other beloved stars. Independent fan storytelling in American English.", bio: "Real-life Hollywood love stories, lifelong friendships, and the quiet loyalty that outlasted the spotlight." },
  { name: "Silver Screen Keepsakes", rel: false, niche: "Classic Hollywood and 1970s–1990s film legends. Behind-the-scenes stories, quiet acts of kindness, enduring careers, and viewer memories. Keanu Reeves, Tom Selleck, Sam Elliott, Kevin Costner, Clint Eastwood, Robin Williams, Patrick Swayze, Harrison Ford, Sandra Bullock, Betty White and other iconic actors. Independent fan storytelling in American English.", bio: "Behind the classic roles, timeless film memories, and the real-life grace of Hollywood's most unforgettable legends." },
];
// Replay the audited day with the two Page profiles and synthetic history.
for (const rp of realPages) {
  const page = { ...rp, folderName: rp.name, folderPath: "D:/SEO FACEBOOK/pages/" + rp.name, viaId: "v" } as unknown as FacebookPage;
  const posts = history(rp.name, "Tom Hanks");
  const replay = (mode: PageGrowthMode, targetDate: string) => {
    const previous = { mode, startDate: new Date(Date.parse(targetDate) - 8 * D).toISOString().slice(0, 10) } as PageDevelopment;
    const { text } = strategyBrief({ page, posts, blogs: [], rules: "", previous,
      now: Date.parse(targetDate + "T10:00:00+07:00") - D, options: { mode, targetDate } });
    const choice = JSON.parse(text.split("\n").find(l => l.startsWith('{"budget"'))!).choices[0];
    const slots = choice.slots as { role: string; event?: string; playbook: string; contentFormat: string; pageCandidates: number[] }[];
    if (choice.maxNewLinks) {
      assert.match(text, /I and J each need an independent story/);
      assert.match(text, /Chọn cấu trúc theo ý chính/);
      if (!rp.rel) assert.match(text, /family = /);
      for (const s of slots.filter(s => ["I","J"].includes(s.role))) assert.deepEqual(s.pageCandidates, []);
    }
    return slots;
  };
  for (const mode of modes) {
    const slots = replay(mode, "2026-12-31");
    if (rp.rel && mode === "launch") {
      const v = slots.find(s => s.role === "V");
      assert.ok(v && v.playbook.includes("exactly two"));
      assert.doesNotMatch(JSON.stringify(v), /L09|L20|two to nine/i);
    }
    if (!rp.rel && mode === "launch") {
      const v = slots.find(s => s.role === "V" && s.event?.includes("Anthony Hopkins"));
      assert.ok(v && v.playbook.includes("For a celebration") && !v.playbook.includes("options on the image"), JSON.stringify(slots.map(s => [s.role, s.event])));
    }
  }
  const angles = new Set(["2027-01-05", "2027-01-06", "2027-01-07"].flatMap(date =>
    replay("launch", date).filter(s => s.role === "Q" && !s.event).map(s => s.contentFormat.split(" · ")[0])));
  assert.ok(angles.size > 1, rp.name + " should vary Q across dates");
}
let real = 0;
const clean = (v: string) => v.replace(/\s+/g, " ").trim();
for (const rp of realPages) for (const topic of ["film", "celebrity", "entertainment"]) for (const mode of modes) {
  const page = { name: rp.name, username: rp.name.replace(/ /g, "").toLowerCase(), category: "Digital creator", followersCount: 700, niche: rp.niche, bio: rp.bio, folderName: rp.name, folderPath: "D:/SEO FACEBOOK/pages/" + rp.name, viaId: "v", topic } as unknown as FacebookPage;
  const { text } = strategyBrief({ page, posts: coldPosts(rp.name), blogs: [], rules: "", now: coldNow, options: { mode, targetDate: "2026-12-27" } });
  const where = rp.name + "/" + topic + "/" + mode;
  real++;
  const prof = text.slice(text.indexOf("PAGE PROFILE"), text.indexOf("- Fit test"));
  assert.match(prof, new RegExp("@" + rp.name.replace(/ /g, "").toLowerCase()), where + " handle");
  assert.match(prof, rp.rel ? /Core subjects: Kurt Russell & Goldie Hawn; Tom Hanks & Rita Wilson;.*Paul Newman & Joanne Woodward\./ : /Core subjects: Keanu Reeves; Tom Selleck;.*Betty White\. .*era \(1970s–1990s\)/, where + " subjects");
  assert.equal(/- Focus: the relationship itself/.test(prof), rp.rel, where + " focus");
  assert.equal((prof.match(rp.rel ? /Tom Hanks & Rita Wilson/g : /Tom Selleck/g) || []).length, 1, where + " names listed once");
  const covers = prof.split("\n").find(l => l.startsWith("- What it covers: "))!;
  assert.match(covers, rp.rel ? /^- What it covers: Enduring celebrity marriages.*spotlight\. Independent fan storytelling/ : /^- What it covers: Classic Hollywood and 1970s–1990s film legends\. Behind-the-scenes stories/, where + " covers: " + covers);
  assert.doesNotMatch(covers, rp.rel ? /Goldie Hawn/ : /Keanu Reeves/, where + " covers without the name list");
  assert.equal(text.split(clean(rp.bio).slice(0, 40)).length - 1, 1, where + " bio once");
  assert.match(prof, /Return most often to the ones readers react to most, with a new story each time/, where + " star loyalty in profile");
  assert.equal(/EDITORIAL LENS \[relationships\]/.test(text), rp.rel, where + " couple question");
  if (rp.rel) assert.match(text, /Follow a documented gesture between two people/, where + " relationship voice");
  else assert.doesNotMatch(text, /Follow a documented gesture between two people/, where + " backstage voice");
  assert.match(text, /theme only; do not copy its wording/, where);
  assert.doesNotMatch(text, /\.\. /, where + " double period");
  assert.match(text, /EVENT RADAR[\s\S]*Watch the people and subjects in PAGE PROFILE first, then equally loved names of the same kind\. Also look up/, where + " timely watch points to the profile");
  assert.doesNotMatch(text, /People and subjects this Page covers/, where + " niche not repeated in timely check");
  assert.equal((text.match(/Expected readers: |Độc giả dự kiến · /g) || []).length, 1, where + " readers once");
  assert.equal((text.match(/Page identity rule: /g) || []).length, 1, where + " identity rule once");
  const cover = text.split("\n").find(l => l.startsWith("Data coverage"));
  if (cover && /Below 75%/.test(cover)) assert.equal(/Gaps:/.test(cover), /for due posts/.test(cover), where + " scan ask only with gaps: " + cover);
  const limit = JSON.parse(text.split("\n\n").find(s => s.includes('"busyMinutesFromMidnight"'))!).budget.limit as number;
  if (["traffic", "link_push"].includes(mode) && limit > 0) assert.match(text, /on day \d+ of its 14-day launch/, where + " early link override");
  if (mode === "auto" || mode === "launch") assert.doesNotMatch(text, /of its 14-day launch, when this topic/, where);
}
assert.equal(real, 42);
import { FB_DEFAULT_WEB_WRITING_RULES } from "../src/constants/facebookVia.js";
const oldSaved = FB_DEFAULT_WEB_WRITING_RULES.RULES_TEXT.replace(/trả lời ngay điều caption FB và comment hứa hẹn/, "giải đáp ngay tình tiết bỏ lửng từ Caption FB");
assert.ok(oldSaved.includes("bỏ lửng"));
assert.doesNotMatch(webRules(oldSaved), /Quy cách đã lưu/, "old default copy adds nothing");
assert.doesNotMatch(webRules(oldSaved), /bỏ lửng/, "legacy saved rule dropped");
assert.match(webRules(oldSaved + "\n– Thêm FAQ cuối bài"), /Quy cách đã lưu trên Page \(bổ sung\)\n– Thêm FAQ cuối bài$/m, "custom saved rule kept");
assert.doesNotMatch(webRules(), /quyền sử dụng/, "blog images follow the Facebook source rule");

// Brand-new Pages: empty, Vietnamese or name-free descriptions still give a usable profile in every mode.
const fresh = [
  { name: "Golden Era Reels", niche: "", bio: "", check: (t: string) => /not written yet[^\n]*Page name;[^\n]*propose a one-line niche/.test(t) && !/strongest posts/.test(t.slice(t.indexOf("PAGE PROFILE"), t.indexOf("- Fit test"))) },
  { name: "Mãi Mãi Bên Nhau", niche: "Những cặp đôi vợ chồng nổi tiếng Hollywood gắn bó lâu năm, thập niên 1980–2000. Kurt Russell & Goldie Hawn, Tom Hanks & Rita Wilson, Michael J. Fox & Tracy Pollan.", bio: "", check: (t: string) => /- Focus: the relationship itself/.test(t) && /Follow a documented gesture between two people/.test(t) && /Core subjects: Kurt Russell & Goldie Hawn/.test(t) && /era \(thập niên 1980–2000\)/.test(t) },
  { name: "Country Roads Daily", niche: "Classic country music from the 1960s–1980s and the stories behind the songs.", bio: "Old songs, real stories.", check: (t: string) => /No named subjects in the description/.test(t) && /- Era: keep subjects within 1960s–1980s/.test(t) },
];
let freshBriefs = 0;
for (const f of fresh) for (const mode of modes) {
  const page = { name: f.name, niche: f.niche, bio: f.bio, folderName: f.name, folderPath: "D:/SEO FACEBOOK/pages/" + f.name, viaId: "v", followersCount: 0 } as unknown as FacebookPage;
  const { text } = strategyBrief({ page, posts: [], blogs: [], rules: "", now: coldNow, options: { mode, targetDate: "2026-12-27" } });
  const where = f.name + "/" + mode + "/fresh";
  freshBriefs++;
  assert.match(text, /PAGE PROFILE[\s\S]*new Page, no followers yet[\s\S]*- Fit test/, where);
  assert.ok(f.check(text), where + " profile: " + text.slice(text.indexOf("PAGE PROFILE"), text.indexOf("- Fit test")));
  assert.match(text, /WRITING STANDARD/, where);
}
assert.equal(freshBriefs, 21);

process.stdout.write(`PASS 364 JSON prompts + 14 audit scenarios + ${briefs} briefs + ${real} real-Page + ${freshBriefs} new-Page briefs: 13 topics x 7 modes, playbook, layouts, series, ladder, link formula, bait motives, image sources` + "\n");

// The honest pointer example must not look like bait to any of our own checks.
{
  const pointer = "The full timeline and four more photos from that night are in the first comment.";
  assert.ok(!CAPTION_LINK_BAIT_REGEX.test(pointer) && !META_DEMOTION_PHRASE_REGEX.test(pointer) && !engagementBait(pointer), "honest pointer passes audits");
  assert.ok(CAPTION_LINK_BAIT_REGEX.test("Full story in the comments 👇👇"), "bare pointer still flagged");
  const pair = resolveLinkSlotCommentPair({ sampleFirstComment: "Which song came first?", sampleSecondComment: "She wrote it on hotel paper in 1974. The article has the original lyric sheet. Read more: https://example.com/jolene-story" });
  assert.match(pair.delayedLinkComment, /hotel paper in 1974.*Full story: https:\/\/example\.com\/jolene-story/, "link comment keeps its hook");
  assert.equal(pair.openableLinkUrl, "https://example.com/jolene-story");
}

// Link pointer test: saved kind wins, older captions are read, 24h clicks per reach decide.
{
  assert.equal(pointerKind({ caption: "Her 1974 session. Four more photos from that night are in the first comment." }), "visual");
  assert.equal(pointerKind({ caption: "She wrote it in one night. Why she cut the last verse is in the first comment." }), "detail");
  assert.equal(pointerKind({ caption: "A quiet night in Nashville." }), undefined);
  assert.equal(pointerKind({ caption: "Photos in the first comment.", linkPointer: "detail" }), "detail");
  const now = Date.parse("2026-12-26T12:00:00Z");
  let order = 0;
  const linkPost = (kind: "detail" | "visual", clicksAt24: number, reachAt24: number, daysAgo: number) => {
    const posted = new Date(now - daysAgo * 86400000).toISOString();
    const at = new Date(Date.parse(posted) + 24 * 3600000).toISOString();
    return { order: ++order, status: "posted", postedAt: posted, scheduledAt: posted, caption: "Story.", comment: "Full story: https://example.com/a", linkPointer: kind, blogUrl: "https://example.com/a",
      metrics: { reach: reachAt24 * 2, reactions: 1, comments: 1, shares: 0, linkClicks: clicksAt24 * 2, fetchedAt: now.toString(), source: null, web: { linkedAt: posted },
        history: [{ at, reach: reachAt24, linkClicks: clicksAt24, reactions: 1, comments: 1, shares: 0 }] } } as unknown as FacebookPost;
  };
  const young = linkPost("visual", 50, 100, 0.5);
  assert.equal(clickRate24h(young, now), undefined, "younger than 24h is not measured");
  assert.equal(clickRate24h(linkPost("detail", 20, 1000, 3), now), 0.02);
  const even = [linkPost("detail", 20, 1000, 9), linkPost("visual", 21, 1000, 8)];
  const t1 = pointerTest(even, now);
  assert.equal(t1.winner, undefined, "too few posts");
  assert.equal(t1.next, "detail", "alternate after a visual post");
  const many = [1, 2, 3].flatMap((i) => [linkPost("detail", 10, 1000, 20 - i * 2), linkPost("visual", 30, 1000, 19 - i * 2)]);
  const t2 = pointerTest(many, now);
  assert.equal(t2.winner, "visual", "visual clearly ahead");
  assert.equal(t2.next, "visual", "winner used again unless it ran twice in a row");
  const t3 = pointerTest([...many, linkPost("visual", 30, 1000, 1)], now);
  assert.equal(t3.next, "detail", "after two winners in a row recheck the other kind");
  const close = [1, 2, 3].flatMap((i) => [linkPost("detail", 20, 1000, 20 - i * 2), linkPost("visual", 22, 1000, 19 - i * 2)]);
  assert.equal(pointerTest(close, now).winner, undefined, "a lead under 20% is no winner");
}

// Content formats rotate: least recently used first, never twice in a day.
{
  assert.deepEqual(assignFormats(["S", "S", "S"], "entertainment", []), ["family", "secret", "underdog"]);
  assert.deepEqual(assignFormats(["S"], "entertainment", ["family", "secret", "family"]), ["underdog"]);
  assert.deepEqual(assignFormats(["V", "Q"], "news", []), ["memory_question", "quote"]);
  assert.deepEqual(assignFormats(["J"], "music", ["family"]), ["project_news"]);
  for (const role of ["Q", "C", "V", "E", "S", "N", "G", "I", "J"]) for (const f of assignFormats([role, role, role, role], "entertainment", [])) assert.ok(!["birthday", "anniversary", "tribute"].includes(f), role + " never rotates into " + f);
}

// Hand-entered Meta views reach the plan and survive normalisation.
{
  const vPage = { name: "Silver Screen Keepsakes", niche: "Classic Hollywood film legends", folderName: "Silver Screen Keepsakes", folderPath: "D:/SEO FACEBOOK/pages/Silver Screen Keepsakes", viaId: "v" } as unknown as FacebookPage;
  const base = coldPosts("Silver Screen Keepsakes");
  const without = strategyBrief({ page: vPage, posts: base, blogs: [], rules: "", now: coldNow, options: { mode: "launch", targetDate: "2026-12-27" } }).text;
  assert.match(without, /No hand-entered views yet/);
  const withViews = base.map((p, i) => i === 0 ? { ...p, metrics: { ...p.metrics, views: 541 } } : p);
  const text = strategyBrief({ page: vPage, posts: withViews, blogs: [], rules: "", now: coldNow, options: { mode: "launch", targetDate: "2026-12-27" } }).text;
  assert.match(text, /Views entered from Meta \[post, views, interactions, interactions per 100 views, format, layout\]: \[\[\d+,541,/);
  assert.equal(normalizePostMetrics({ views: 541 } as never).views, 541);
  assert.equal(normalizePostMetrics({ views: 0 } as never).views, undefined);
}

// Posts from the last 14 days (even under 24 hours old, so absent from the examples) are listed to avoid repeats.
{
  const rPage = { name: "Silver Screen Keepsakes", niche: "Classic Hollywood film legends", folderName: "Silver Screen Keepsakes", folderPath: "D:/SEO FACEBOOK/pages/Silver Screen Keepsakes", viaId: "v" } as unknown as FacebookPage;
  const base = coldPosts("Silver Screen Keepsakes");
  const fresh = { ...base[0], order: 99, status: "posted", caption: "Which Keanu Reeves role first made you a lifelong fan?", postedAt: new Date(coldNow - 3600_000).toISOString(), scheduledAt: new Date(coldNow - 3600_000).toISOString() };
  const text = strategyBrief({ page: rPage, posts: [...base, fresh] as typeof base, blogs: [], rules: "", now: coldNow, options: { mode: "auto", targetDate: "2026-12-27" } }).text;
  assert.match(text, /Already drafted or posted in the last 14 days[^\n]*\[99,"posted","[^"]+","Which Keanu Reeves role/);
}
