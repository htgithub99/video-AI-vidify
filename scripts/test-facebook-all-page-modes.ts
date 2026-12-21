import assert from "node:assert/strict";
import { strategyBrief } from "../src/features/facebook-pages/lib/strategyBrief.js";
import { growthModes } from "../src/features/facebook-pages/lib/pageAnalysisOptions.js";
import type { FacebookPage, PageGrowthMode } from "../src/types/facebookVia.js";

const now = Date.parse("2026-12-21T09:00:00+07:00");
const date = "2026-12-22";
const pages = [
  { name: "Country Radio Keepsakes", folderName: "Country Radio Keepsakes", folderPath: "D:/SEO FACEBOOK/pages/Country Radio Keepsakes", niche: "country music" },
  { name: "Arrowhead Sideline Daily", folderName: "Arrowhead Sideline Daily", folderPath: "D:/SEO FACEBOOK/pages/Arrowhead Sideline Daily", niche: "Kansas City Chiefs" },
] as const;

function readChoices(text: string) {
  const line = text.split("\n").find((entry) => entry.startsWith('{"budget"'));
  assert.ok(line, "strategy JSON is missing");
  return JSON.parse(line).choices as Array<{
    additional: number;
    maxNewLinks: number;
    suggestedTimesVN: string[];
    linkPostTimesVN: string[];
    slots: Array<{ time: string; role: string; allowedPairs: string[]; topicAnchorRule: string; anchorCandidates: number[] }>;
  }>;
}

let cases = 0;
for (const page of pages) {
  for (const mode of Object.keys(growthModes) as PageGrowthMode[]) {
    const result = strategyBrief({
      page: { ...page, viaId: "mode-test" } as unknown as FacebookPage,
      posts: [],
      blogs: [],
      rules: "",
      now,
      options: { mode, targetDate: date },
    });
    const [choice] = readChoices(result.text);
    assert.ok(choice, `${page.name}/${mode} missing choice`);
    assert.equal(choice.additional, choice.slots.length, `${page.name}/${mode} slot count`);
    assert.equal(choice.suggestedTimesVN.length, choice.slots.length, `${page.name}/${mode} time count`);
    assert.equal(new Set(choice.suggestedTimesVN).size, choice.suggestedTimesVN.length, `${page.name}/${mode} duplicate time`);
    assert.ok(choice.slots.every((slot) => slot.allowedPairs.length > 0), `${page.name}/${mode} missing layout pair`);
    assert.ok(choice.slots.every((slot) => slot.topicAnchorRule.length > 20), `${page.name}/${mode} missing topic rule`);
    assert.ok(choice.slots.every((slot) => Array.isArray(slot.anchorCandidates)), `${page.name}/${mode} missing anchors`);
    const linkSlots = choice.slots.filter((slot) => ["I", "J"].includes(slot.role));
    assert.equal(choice.maxNewLinks, linkSlots.length, `${page.name}/${mode} link count`);
    assert.equal(choice.linkPostTimesVN.length, linkSlots.length, `${page.name}/${mode} link times`);
    if (mode === "traffic") assert.equal(choice.maxNewLinks, 1, `${page.name}/${mode} traffic limit`);
    if (mode === "link_push") assert.equal(choice.maxNewLinks, 2, `${page.name}/${mode} link push limit`);
    cases++;
  }
}

console.log(`PASS: ${cases} plans across ${pages.length} Pages and ${Object.keys(growthModes).length} modes`);
