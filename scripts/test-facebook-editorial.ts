import assert from "node:assert/strict";
import { analyzeFacebookPageStrategy, buildSingleAiSlotBriefMarkdown } from "../src/features/facebook-pages/lib/facebookPageStrategyEngine.js";
import { normalizeAiMarketingSlots } from "../src/features/facebook-pages/server/services/facebookAiMarketingService.js";
import { captionRange, pageTimes, preferContext, selectPlanCopy } from "../src/features/facebook-pages/lib/pageEditorial.js";
import { growthModes } from "../src/features/facebook-pages/lib/pageAnalysisOptions.js";
import type { FacebookPage, FacebookPost, PageGrowthMode } from "../src/types/facebookVia.js";
const now = Date.parse("2026-12-18T08:00:00Z");
const page = { name: "Country Radio Keepsakes", niche: "Classic country music", folderName: "demo", bio: "", followersCount: 0 } as FacebookPage;
for (const mode of Object.keys(growthModes) as PageGrowthMode[]) {
  for (const niche of ["NFL", "soccer", "basketball", "baseball", "sports", "country radio", "rock radio", "film", "celebrity", "entertainment", "politics", "news", "gardening"]) {
    const report = analyzeFacebookPageStrategy({ ...page, name: "Demo", niche }, [], now, "vi", { mode, mix: { total: 4, engagement: 2, links: 1 } });
    const specs = report.nextDaySlots;
    assert.deepEqual(
      specs.filter((x) => x.isLinkSlot).map((x) => x.wordRange),
      [["country radio", "rock radio"].includes(niche) ? [180, 320] : [22, 50]],
    );
    assert.deepEqual(specs.find((x) => x.strategy === "Storytelling")?.wordRange, mode === "launch" ? [50, 100] : [80, 180]);
    const questions = specs.filter((x) => x.strategy === "Engagement");
    assert.deepEqual(questions[0].wordRange, ["news", "politics"].includes(niche) ? [30, 50] : [10, 30]);
    assert.deepEqual(questions[1].wordRange, [30, 50]);
    assert.notEqual(questions[0].engagementFormat, questions[1].engagementFormat);
  }
}
assert.deepEqual(captionRange("Golden Storytelling", false, false), [180, 320]);
const report = analyzeFacebookPageStrategy(page, [], now, "vi", { mode: "launch" });
const spec = report.nextDaySlots.find((x) => x.strategy === "Engagement")!;
const question = "Which country song can you recognize from the first three seconds?";
const main = { slotNumber: spec.slotNumber, sampleEnglishCaption: question, sampleFirstComment: "The opening riff gives it away." };
const select = (row: Record<string, unknown>) => selectPlanCopy([{ ...main, ...row }], [spec], 0)[0];
assert.throws(() => select({ sampleEnglishCaption: "Jolene starts with a guitar. " + "A story about music. ".repeat(22) + "#Jolene", sampleFirstComment: question + " " + main.sampleFirstComment }), /Bài/);
const [slot] = normalizeAiMarketingSlots([select({ sampleFirstComment: question + " " + main.sampleFirstComment, imageSourceMode: "AI_RESTORED_REAL" })], [spec], undefined, page.name, report.audience);
assert(slot.sampleEnglishCaption.includes(question));
assert.doesNotMatch(slot.sampleEnglishCaption, /#/);
assert.equal(slot.sampleFirstComment, main.sampleFirstComment);
assert(slot.layoutId && slot.visualDirection.includes("tham chiếu"));
assert.doesNotMatch(buildSingleAiSlotBriefMarkdown(page, slot), /Cần rà soát/);
const alternateCaption = "What song takes you back to your first country concert?";
const alternateComment = "I still remember the sound of the crowd singing along.";
const alt = { alternateCaption, alternateComment };
assert.equal(select({ ...alt, factCheck: "Kiểm tra năm phát hành." }).sampleFirstComment, alternateComment);
assert.equal(select({ ...alt, sampleEnglishCaption: "In 1973, " + question }).sampleEnglishCaption, alternateCaption);
assert.equal(select({ sampleEnglishCaption: question + " https://example.org" }).sampleEnglishCaption, question);
for (const sampleEnglishCaption of ["A song can bring back a memory from your first concert.", "Too short?", "Long ".repeat(31) + question]) {
  assert.throws(() => select({ sampleEnglishCaption }), /Bài/);
  assert.equal(select({ ...alt, sampleEnglishCaption }).sampleEnglishCaption, alternateCaption);
}
assert.throws(() => select({ factCheck: "Chưa xác minh", alternateCaption: question, alternateComment }), /Bài/);
const linkSpec = { ...spec, slotNumber: spec.slotNumber + 10, isLinkSlot: true, strategy: "Golden Storytelling", wordRange: [180, 320] as [number, number] };
const evergreenLink = "In 1990, Derrick Thomas left a lasting mark on Kansas City football. " + "The story still matters because it connects a remarkable Sunday with the people and place that remember it. ".repeat(10);
assert.equal(selectPlanCopy([{ slotNumber: linkSpec.slotNumber, sampleEnglishCaption: evergreenLink, sampleFirstComment: "Read the full story below.", blogTopicAndAngle: "A verified evergreen history of the player and his community legacy." }], [linkSpec], 0)[0].sampleEnglishCaption, evergreenLink.trim());
assert.equal(selectPlanCopy([{ slotNumber: linkSpec.slotNumber, sampleEnglishCaption: evergreenLink.replace("In 1990", "Breaking today"), sampleFirstComment: "Read the full story below.", blogTopicAndAngle: "A story" }], [linkSpec], 0)[0].sampleEnglishCaption, evergreenLink.replace("In 1990", "Breaking today").trim());
assert.throws(() => selectPlanCopy([{ slotNumber: linkSpec.slotNumber, sampleEnglishCaption: evergreenLink, factCheck: "Chưa xác minh", sampleFirstComment: "Read the full story below.", blogTopicAndAngle: "A story" }], [linkSpec], 0), /Bài/);
const second = { ...spec, slotNumber: spec.slotNumber + 1 };
const duplicate = { ...main, slotNumber: second.slotNumber };
assert.throws(() => selectPlanCopy([main, duplicate], [spec, second], 0), /Trùng/);
assert.equal(selectPlanCopy([{ ...main, ...alt }, duplicate], [spec, second], 0)[0].sampleEnglishCaption, alternateCaption);
const history = Array.from({ length: 10 }, (_, i) => {
  const at = Date.parse("2026-12-04T01:30:00Z") + i * 86400000 + (i % 2) * 3600000;
  return { status: "posted", postedAt: new Date(at).toISOString(), caption: "What do you think about this song and this singer? " + "story ".repeat((i % 2) * 25), comment: "", blogAssets: [], metrics: { history: [24, 72].map((h) => ({ at: new Date(at + h * 3600000).toISOString(), reactions: 1, comments: i % 2 ? 10 : 1, shares: 2 })) } } as FacebookPost;
});
assert.equal(preferContext(history, now), true);
assert.equal(preferContext(history.slice(1), now), undefined);
assert.deepEqual(pageTimes(2, "2026-12-19", now, history), ["09:30", "18:00"]);
assert.deepEqual(pageTimes(2, "2026-12-19", now, history.slice(1)), ["08:30", "18:00"]);
console.log("PASS all growth modes x 13 topics, question recovery, comments, image rules, brief, timing and 24/72h evidence");
