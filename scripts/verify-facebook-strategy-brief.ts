import assert from "node:assert/strict";
import { articleAngles, pageAudience, triptychShots } from "../src/features/facebook-pages/lib/pageAudience.js";
import { layoutIds, layoutStyles, treatments } from "../src/features/facebook-pages/lib/photoLayouts.js";
import { strategyBrief } from "../src/features/facebook-pages/lib/strategyBrief.js";
import { growthModes } from "../src/features/facebook-pages/lib/pageAnalysisOptions.js";
import type { FacebookPage, FacebookPost, PageGrowthMode } from "../src/types/facebookVia.js";
const now = Date.parse("2026-12-20T09:00:00+07:00");
const page = { name: "Country Radio Keepsakes", folderPath: "D:/SEO FACEBOOK/pages/country", viaId: "v", folderName: "country", niche: "country music", privateToken: "SECRET" } as unknown as FacebookPage;
const target = {
  order: 1,
  viaId: "v",
  pageFolder: "country",
  folderName: "001",
  status: "posted",
  postedAt: "2026-12-20T08:00:00+07:00",
  caption: "Favorite country song?",
  comment: "",
  metrics: { reactions: 12, comments: 0, missing: ["comments"], shares: 2, reach: 0, fetchedAt: new Date(now).toISOString(), insights: { sampleComments: ["I remember my first record, private@example.com"] } },
} as unknown as FacebookPost;
const blog = { ...target, blogStatus: "uploaded", blogTitle: "Country song", blogUrl: "https://example.org/story", blogBody: "Music" } as FacebookPost;
const input = { page, posts: [target, { ...target, pageFolder: "other", caption: "SECRET" }], blogs: [blog, { ...blog, viaId: "x", blogTitle: "SECRET" }, { ...blog, blogUrl: "https://www.facebook.com/SECRET" }], rules: "CUSTOM_RULE", now };
for (const mode of Object.keys(growthModes) as PageGrowthMode[]) {
  const result = strategyBrief({ ...input, options: { mode, targetDate: "2026-12-20" } });
  // Manual launch ramps from three posts a day, so it can add more than one post.
  if (mode === "launch") assert.match(result.text, /"additional":[2-3]/, mode);
  else assert.ok(result.text.includes('"additional":'+(mode==="link_push"?3:["growth","traffic"].includes(mode)?2:1)),mode);
  assert.ok(result.text.includes("08:00"));
  assert.equal(result.text.includes("CUSTOM_RULE"), result.allowWeb);
  for (const token of ["MANDATORY PRODUCTION", "D:/SEO FACEBOOK/pages/country", "post.json", "[CAPTION]", "[COMMENT]", "only then compose the layout with the renderer", "status draft", "media.png", "Find news with a Google search", "24h/72h KPIs"]) assert.ok(result.text.includes(token), token);
  assert.ok(!result.text.includes("SECRET"));
  if (!result.allowWeb) {
    assert.doesNotMatch(result.text, /For every link post|hybrid link|blog workflow|Link blog chỉ|after a successful blog upload|for link slots|Never publish\./i);
    assert.ok(result.text.includes("Create Facebook posts only"));
  } else {
    assert.match(result.text, /For every link post/);
    assert.match(result.text, /existing blog workflow/);
  }
  assert.ok(!result.text.includes("Chiefs: red"));
  if (mode === "launch") {
    assert.equal(result.startDate, "2026-12-20");
    assert.ok(!result.text.includes('"maxNewLinks":1'));
  }
}
const link = strategyBrief({ ...input, target }).text;
for (const s of ['"comments":null', "Chia sẻ kỷ niệm", "WAIT", "SKIP", "Selected post folder", "No remaining link quota"]) assert.ok(link.includes(s), s);
assert.ok(!link.includes("SECRET") && !link.includes("private@example.com"));
assert.throws(() => strategyBrief({ ...input, target: { ...target, pageFolder: "other" } }));
assert.throws(() => strategyBrief({ ...input, now: Date.parse("2026-12-20T23:00:00+07:00"), options: { targetDate: "2026-12-20" } }));
assert.ok(strategyBrief({ ...input, posts: [], options: { targetDate: "2026-12-22" } }).text.includes("2026-12-22 VN"));
console.log("Strategy prompts passed: all modes, scheduling, new Page, link decisions, missing metrics and Page isolation");
import { linkBudget, webTime } from "../src/features/facebook-pages/lib/linkAccounting.js";
import { decision, day } from "../src/features/facebook-pages/lib/marketingAnalytics.js";
import { commitments, minuteOf } from "../src/features/facebook-pages/lib/postingWindows.js";
import { vnPlanDate } from "../src/features/facebook-pages/lib/pageAnalysisOptions.js";
import type { PageDevelopment } from "../src/types/facebookVia.js";
const date = vnPlanDate(now);
const old = { ...target, folderName: "old", order: 2, postedAt: new Date(now - day).toISOString(), metrics: { ...target.metrics, web: { linkedAt: new Date(now - 60000).toISOString() } } };
const planned = { ...target, folderName: "plan", order: 3, status: "scheduled" as const, scheduledAt: date + "T16:00:00+07:00", comment: "https://example.org/story" };
const draft = { ...target, blogTitle: "Draft only" };
const records = [old, old, planned, planned, draft];
// A healthy link reach ratio lets auto use the full stage quota; without it the ladder holds auto at rung 1.
const stage5 = { ...decision(records, now), stage: 5, quota: 3, linkReachRatio: 0.9 };
assert.ok(linkBudget(records, date, now, "auto", undefined, { ...stage5, linkReachRatio: undefined }).limit <= 1);
const budget = linkBudget(records, date, now, "auto", undefined, stage5);
// The ladder's top rung allows two links a day in auto, below the stage-5 quota of three.
assert.deepEqual([budget.used, budget.placed, budget.reserved, budget.remaining, budget.unknown, budget.limit], [2, 1, 1, 0, 1, 2]);
assert.equal(linkBudget(records, vnPlanDate(now, -1), now, "auto", undefined, stage5).used, 0);
assert.equal(commitments([draft], date).links, 0);
assert.equal(webTime({ ...blog, blogPublishedAt: new Date(now - day).toISOString() }, now)?.usable, false);
const cohort = Array.from({ length: 6 }, (_, i) => ({ ...target, order: i + 10, folderName: "post" + i, postedAt: new Date(now - (i + 2) * day).toISOString(), metrics: { ...target.metrics, missing: [], fetchedAt: new Date(now - (i + 1) * day).toISOString() } }));
for (const n of [1, 3, 4, 7, 8, 10, 11, 12, 14, 15]) {
  const prev = { mode: "launch", startDate: vnPlanDate(now, 1 - n) } as PageDevelopment;
  const b = linkBudget(cohort, date, now, "launch", prev);
  assert.equal(b.day, n);
  const launchText = strategyBrief({...input, posts:cohort, previous:prev, options:{mode:"launch",targetDate:date}}).text;
  if (n <= 14) assert.ok(launchText.includes(n <= 3 ? "Days 1–3" : n <= 7 ? "Days 4–7" : n <= 10 ? "Days 8–10" : "Days 11–14"));
  else assert.ok(launchText.includes("Strategy: steady"));
  assert.equal(b.limit, [10, 12].includes(n) ? 1 : 0);
  assert.equal(linkBudget(cohort.slice(0, 4), date, now, "launch", prev).limit, 0);
  assert.equal(linkBudget(cohort, date, now, "launch", prev, undefined, true).day, 1);
}
assert.equal(linkBudget(cohort, date, now, "traffic").limit, 1);
const readChoices = (text: string) => JSON.parse(text.split("\n\n").find((s) => s.includes('"busyMinutesFromMidnight"'))!).choices as { slots: {role:string;allowedPairs:string[];fallback?:{allowedPairs:string[]};time:string;topicAnchorRule?:string;anchorCandidates?:number[]}[]; additional: number; suggestedStories: number; suggestedEngagement: number; maxNewLinks: number; linkPostTimesVN?: string[]; suggestedTimesVN: string[] }[];
const request = { ...input, posts: [target, planned], options: { targetDate: date } };
for (const imageSourceMode of ["REAL_HD", "AI_RESTORED_REAL", "AI_EXTENDED_REAL", "AI_GENERATED", undefined] as const) {
  const text = strategyBrief({ ...request, posts: [{ ...target, imageSourceMode, isAiImage: true }] }).text;
  assert.ok(text.includes(imageSourceMode === "AI_GENERATED" ? "No more AI-generated scenes" : imageSourceMode ? "At most one AI-generated scene" : "Previous AI use is unclassified"));
  const slots = commitments([{ ...planned, imageSourceMode, isAiImage: true }], date);
  assert.equal(slots.hasAi, imageSourceMode === "AI_GENERATED");
  assert.equal(slots.booked[0].imageSourceMode, imageSourceMode ?? "AI use, type unknown");
}
const tomorrow = vnPlanDate(now, 1);
const nextAlbum = { ...planned, scheduledAt: tomorrow + "T16:00:00+07:00", layoutId: "L10" as const, imageSourceMode: "REAL_HD" as const, isAiImage: true };
const future = strategyBrief({ ...input, posts: [{ ...target, imageSourceMode: "AI_GENERATED" }, nextAlbum], options: { targetDate: tomorrow } }).text;
assert.ok(future.includes("No further album on the selected date.") && future.includes("At most one AI-generated scene on the selected date."));
assert.ok(future.includes('"imageSourceMode":"REAL_HD"') && !future.includes('"ai":true'));
const withQuota = { ...input, posts: cohort, options: { mode: "traffic" as const, targetDate: date } };
const withBlog = strategyBrief(withQuota);
const exhausted = strategyBrief({...withQuota, posts:[planned]});
assert.equal(exhausted.allowWeb,false);
assert.match(exhausted.text,/No new placement available/);
assert.doesNotMatch(exhausted.text,/One controlled trial|blog\/article.md|CUSTOM_RULE/);
const countryLaunch = strategyBrief({...input, posts:[], options:{targetDate:tomorrow, mode:"launch"}});
assert.match(countryLaunch.text,/America\/Chicago/);
assert.deepEqual(readChoices(countryLaunch.text)[0].suggestedTimesVN,["07:30","20:00","22:30"]);
assert.ok(withBlog.allowWeb && withBlog.text.includes("CUSTOM_RULE") && withBlog.text.includes("blog/article.md"));
const linkWithBlog = strategyBrief({ ...input, posts: [...cohort, target], target, previous: { mode: "traffic" } as PageDevelopment });
assert.ok(linkWithBlog.allowWeb && linkWithBlog.text.includes("https://example.org/story") && linkWithBlog.text.includes("blog/featured_cover.jpg") && !linkWithBlog.text.includes("In each new folder"));
for (const { text } of [withBlog, linkWithBlog]) {
  for (const token of ["one AI restoration and color pass per final image", "1280×720", "Phục dựng HD bằng AI một lượt", "Chưa làm nét bằng AI", "two independent major outlets", "Syndicated copies count once", "Reuse all verified sources across Facebook and blog"]) assert.ok(text.includes(token), token);
  assert.doesNotMatch(text, /free of AI processing|Không dùng ảnh AI|Check original sources|check original dated sources first|Open the exact dated article|liệt kê điều cần kiểm chứng/i);
}
assert.ok(!link.includes("CUSTOM_RULE") && !link.includes("blog/article.md"));
const protectedText = strategyBrief({ ...withQuota, rules: "access_token=SECRET private@example.org", blogs: [blog, blog] }).text;
assert.ok(!protectedText.includes("SECRET") && !protectedText.includes("private@example.org"));
assert.equal(protectedText.split('"url":"https://example.org/story"').length, 2);
assert.throws(() => strategyBrief({ ...request, now: Date.parse("2026-12-21T00:00:01+07:00") }));
assert.match(strategyBrief({ ...request, posts: [target, ...[12, 16, 20].map((h) => ({ ...planned, folderName: String(h), scheduledAt: date + "T" + h + ":00:00+07:00" }))] }).text,/No additional posts/);
const recoveryInput = { ...input, page: { ...page, name: "Arrowhead Sideline Daily", niche: "NFL" }, posts: [], now: Date.parse(date + "T13:23:16+07:00"), options: { targetDate: date, mode: "recovery" as const } };
const recoveryText = strategyBrief(recoveryInput).text;
const recoveryChoices = readChoices(recoveryText);
assert.deepEqual(recoveryChoices[0].suggestedTimesVN, ["20:00", "23:00"]);
assert.deepEqual(recoveryChoices.map(c=>c.additional), [2]);

assert.ok(recoveryChoices.every((c) => c.suggestedTimesVN.every((time) => minuteOf(time) >= 1200)));
const late = readChoices(strategyBrief({ ...recoveryInput, now: Date.parse(date + "T21:15:00+07:00") }).text);
assert.deepEqual(late[0].suggestedTimesVN, ["22:00", "23:30"]);
const times = readChoices(strategyBrief(request).text);
assert.ok(times.some((c) => c.additional === 0));
for (const row of times) {
  const mins = row.suggestedTimesVN.map(minuteOf);
  assert.equal(mins.length, row.additional);
  assert.ok(mins.every((m, i) => m >= 585 && m <= 1410 && Math.abs(m - 960) >= 90 && (!i || m - mins[i - 1] >= 90)));
}
const topicCases: Record<keyof typeof triptychShots, [string, string]> = {
  nfl: ["Arrowhead Sideline Daily", "NFL"], soccer: ["Pitch", "soccer"],
  basketball: ["Court", "basketball"], baseball: ["Diamond", "baseball"],
  sports: ["Athletics", "sports"], country: ["Country Radio Keepsakes", "country music"],
  music: ["Rock Radio", "music"], film: ["Cinema", "film"],
  celebrity: ["Spotlight", "celebrity"], entertainment: ["Showbiz", "entertainment"],
  politics: ["US Politics", "politics"], news: ["Daily News", "news"],
  general: ["Local Garden", "garden"],
};
const modes = Object.keys(growthModes) as PageGrowthMode[];
assert.deepEqual(new Set(layoutIds.flatMap(id => layoutStyles(id, false))), new Set(Object.keys(treatments)));
let cases = 0;
for (const [topic, [name, niche]] of Object.entries(topicCases)) {
  const testPage = { ...page, name, niche };
  const documentary = topic === "politics" || topic === "news";
  for (const mode of modes) {
    for (const hour of ["09:00", "13:23", "18:00", "21:15"]) {
      const at = Date.parse(date + "T" + hour + ":00+07:00");
      for (const offset of hour === "09:00" ? [0,1,2] : [0]) {
        const targetDate = vnPlanDate(at, offset);
        for (const posts of [[], cohort.map(p => ({...p, caption: "Community discussion"}))]) {
          const context = [topic, mode, hour, targetDate, posts.length].join("/");
          const audience = pageAudience(testPage, posts, at);
          assert.equal(audience.topic, topic, context);
          const result = strategyBrief({ ...input, page: testPage, posts, now: at, options: { targetDate, mode } });
          const text = result.text;
          assert.ok(text.includes(targetDate + " VN only") && text.includes(audience.label), context);
          const [selected] = readChoices(text);
          assert.equal(selected.slots.length, selected.additional, context);
          const pairs = new Set(selected.slots.flatMap(s=>s.allowedPairs));
          assert.deepEqual(selected.slots.map(s=>s.time), selected.suggestedTimesVN,context);
          assert.ok(text.includes("For EACH slot") && text.includes("Archivo Black uppercase, the L16 font"),context);
          for (const slot of selected.slots) {
            assert.ok(slot.allowedPairs.length,context);
            assert.ok(slot.topicAnchorRule && slot.topicAnchorRule.length > 20, context);
            assert.ok(Array.isArray(slot.anchorCandidates), context);
            if (["Q","C","V"].includes(slot.role)) assert.ok(slot.allowedPairs.every(p=>!p.endsWith(":CLEAN") || (slot.role==="Q" && p==="L05:CLEAN")),context);
            if (documentary) assert.ok(slot.allowedPairs.every(p=>!/:SIGN|:MATCHUP/.test(p)),context);
          }
          if (pairs.has("L05:CLEAN")) assert.ok(text.includes(triptychShots[audience.topic]) && text.includes("RIGHT.png"),context);
          if (pairs.has("L16:OVERLAY")) assert.ok(text.includes("L16 requires OVERLAY") && text.includes("Archivo Black uppercase text"),context);
          if (pairs.has("L12:NEWS")) assert.ok(text.includes("slanted red ribbon") && text.includes("only for genuine breaking news"),context);
          if (pairs.has("L02:QUESTION")) assert.ok(text.includes("warm ivory paper") && text.includes("Archivo Black uppercase black text"),context);


          assert.equal(text.includes("CUSTOM_RULE"), result.allowWeb, context);
          assert.ok(text.includes("Preferred daily volume") && text.includes('"trialZone":"America/'), context);
          assert.equal(text.includes(articleAngles[audience.topic]), result.allowWeb, context);
          if (mode === "traffic") assert.ok(result.allowWeb && text.includes("One controlled trial"), context);
          assert.ok(text.includes("Hashtags are optional. Default to zero.") && text.includes("omit hashtags by default"), context);
          assert.doesNotMatch(text, /US English caption and hashtags|Bài tương tác 1–2|115 characters including hashtags/);
          const rows = readChoices(text);
          assert.ok(rows.length, context);
          for (const row of rows) {
            assert.equal(row.additional, row.suggestedTimesVN.length, context);
            assert.equal(row.suggestedStories + row.suggestedEngagement + row.maxNewLinks, row.additional, context);
            if (mode === "traffic") assert.equal(row.maxNewLinks, 1, context);
            if (mode === "link_push") {
              assert.equal(row.linkPostTimesVN?.length, row.maxNewLinks, context);
              const indices = row.linkPostTimesVN!.map(t => row.suggestedTimesVN.indexOf(t));
              assert.ok(indices.every((n,i) => n >= 0 && (!i || n - indices[i-1] >= 2)), context);
            }
          }
          cases++;
        }
      }
    }
    const text = strategyBrief({ ...input, page: testPage, posts: cohort, options: { targetDate: date, mode } }).text;
    const menu = text.split("\n").filter(line => /^L\d\d · /.test(line));
    const selectedPairs = new Set(readChoices(text)[0].slots.flatMap(slot=>[...slot.allowedPairs,...(slot.fallback?.allowedPairs ?? [])]));
    assert.equal(menu.length,new Set([...selectedPairs].map(p=>p.split(":")[0])).size);
    for (const id of layoutIds) {
      const styles = layoutStyles(id, documentary).filter(style=>selectedPairs.has(id+":"+style));
      const line = menu.find(item => item.startsWith(id + " · "));
      if (styles.length) assert.ok(line?.endsWith("[" + styles.join("|") + "]"), id);
      else assert.equal(line, undefined);
}
    assert.doesNotMatch(text, /native Facebook background|no uploaded image/);


    assert.ok(text.includes("4:5") && text.includes("1080×1350") && text.includes("suggestedTimesVN"));
    for (const rule of ["All Facebook and blog images must look like photographs", "No illustration, painting, CGI", "only then compose the layout with the renderer", "one AI restoration and color pass", "Chưa làm nét bằng AI", '"isAiImage": true', "Ảnh thật + AI phục dựng HD"]) assert.ok(text.includes(rule), rule);
    assert.equal(text.includes("3–5 source photos · 3–5 separate files"),selectedPairs.has("L10:CLEAN"));
    assert.ok(text.includes("Only when REAL_HD is selected"));
    if (!["politics", "news"].includes(niche)) {
    for (const detail of ["Preserve identity, age", "extend only the surrounding background", "camera-realistic AI scene", "Do not default to REAL_HD", "zero source photos"]) assert.ok(text.includes(detail), detail);
    }
    for (const rule of ["imageStyle", "layoutVariant", "layout-guide.png", "head-and-shoulders", "skin texture", "Archivo Black uppercase, the L16 font"]) assert.ok(text.includes(rule),rule);
    assert.doesNotMatch(text, /6–8 px white gutter|sharpening for each original/);
    if (niche === "NFL") assert.ok(text.includes("America/Chicago") && text.includes("match team colors") && text.includes("Chiefs: red, gold and white"));
    if (niche === "politics" || niche === "news") assert.doesNotMatch(text, /SIGN\.png|MATCHUP\.png/);
    if (niche === "country music") assert.ok(text.includes("thin or seamless joins"));
    if (niche === "country music") assert.ok(text.includes("Golden Hits Rewind") && text.includes("without a caption word quota") && !text.includes("180–320"));
    if (niche === "politics" || niche === "news") assert.doesNotMatch(text, /AI_GENERATED|create a photorealistic scene directly|For generated scenes/);
  }
}
console.log("PASS:", cases, "prompts across", modes.length, "modes and", Object.keys(topicCases).length, "topics");
for (const hour of ["13:23", "18:00"]) {
  const result = strategyBrief({ ...recoveryInput, now: Date.parse(date + "T" + hour + ":00+07:00"), options: { targetDate: date, mode: "link_push" } });
  const [choice] = readChoices(result.text);
  assert.deepEqual(choice.suggestedTimesVN, ["20:00", "21:45", "23:30"]);
  assert.deepEqual(choice.linkPostTimesVN, ["20:00", "23:30"]);
  assert.equal(result.allowWeb, true);
}
const reserved = strategyBrief({ ...input, posts: [{...planned, scheduledAt: date+"T12:00:00+07:00"}], options: {targetDate:date,mode:"link_push"} });
const [slot] = readChoices(reserved.text);
assert.equal(slot.maxNewLinks, 1);
const ordered = [...slot.suggestedTimesVN, "12:00"].sort();
assert.ok(Math.abs(ordered.indexOf(slot.linkPostTimesVN![0]) - ordered.indexOf("12:00")) >= 2);


const chiefsRecovery = strategyBrief({
  ...input,
  now: Date.parse("2026-12-20T23:00:13+07:00"),
  page: { ...page, name: "Arrowhead Sideline Daily", niche: "Kansas City Chiefs", folderPath: "D:/SEO FACEBOOK/pages/Arrowhead Sideline Daily" },
  options: { mode: "recovery", targetDate: "2026-12-21" },
});
assert.equal(chiefsRecovery.allowWeb, false);
assert.match(chiefsRecovery.text, /2026-12-21 VN only/);
assert.match(chiefsRecovery.text, /Chiefs: red, gold and white/);
assert.equal(chiefsRecovery.text.match(/localhost:3002/g)?.length, 1);
assert.doesNotMatch(chiefsRecovery.text, /blog workflow|hybrid link|For every link post|làm nét nhẹ|LINK_BLOG|blog\/article/);
console.log("PASS: Arrowhead recovery, 21/12 VN, portable layout guide, no web production");

// Inspect observed leaders independently of recency, missing counters and link clicks.
const archiveRows = Array.from({length:16}, (_,i) => ({
  ...cohort[0], order:100+i, folderName:String(100+i), caption:"Example story "+i+" about the recording session in Nashville",
  postedAt:new Date(now-(i+2)*day).toISOString(),
  metrics:{...cohort[0].metrics, reactions:i===15?999:i===14?800:10, comments:i===12?70:2,
    shares:i===13?50:1, fetchedAt:new Date(now-(i+1)*day).toISOString()},
}));
const clickLeader = {...archiveRows[11],comment:"https://example.org/guide",metrics:{...archiveRows[11].metrics,linkClicks:35}};
const excluded = {...archiveRows[0],order:500,metrics:{...archiveRows[0].metrics,reactions:5000,missing:["reactions" as const]}};
const draftAngle = {...blog,order:201,blogStatus:"not_uploaded" as const,blogUrl:"https://example.org/unpublished",blogTitle:"Existing draft angle",blogBody:"## A specific proposed answer"};
const checks = strategyBrief({...withQuota,posts:[...archiveRows.filter(p=>p.order!==111),clickLeader,excluded],
  blogs:[{...blog,blogBody:"## Recording history\n\n## Alternate take"},draftAngle,{...draftAngle,viaId:"other",blogTitle:"PRIVATE_DRAFT"}]});
const leaders = checks.text.split("\n").find(l=>l.startsWith("Page standouts"))!;
for (const id of [115,114,113,112,111]) assert.ok(leaders.includes('"post":'+id+','));
assert.doesNotMatch(leaders,/"post":500,/);
assert.match(leaders,/"typicalPost":/);
assert.match(leaders,/"reactions":\[999,10\]/);
assert.match(checks.text,/Recording history \| Alternate take/);
assert.match(checks.text,/Existing draft angle/);
assert.doesNotMatch(checks.text,/PRIVATE_DRAFT|example.org\/unpublished/);
assert.match(strategyBrief({...input,posts:[],options:{mode:"auto",targetDate:date}}).text,/No positive Page signal/);
const sparse = strategyBrief({...input,posts:archiveRows.slice(0,4),options:{mode:"growth",targetDate:date}}).text;
assert.doesNotMatch(sparse,/"typicalPost":/);
console.log("PASS: distinct leaders, missing metrics, comparable groups, article overlap and private drafts");
