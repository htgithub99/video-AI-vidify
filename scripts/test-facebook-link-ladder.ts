// Link ladder: rungs, brake, topic ceilings, auto vs manual modes, and the engine's compliant templates.
import assert from "node:assert/strict";
import { decision, ladderLinks, linkLadder } from "../src/features/facebook-pages/lib/marketingAnalytics.js";
import { linkBudget } from "../src/features/facebook-pages/lib/linkAccounting.js";
import { topicProfiles } from "../src/features/facebook-pages/lib/topicProfiles.js";
import {
  classifyFacebookPostWeapon, isEffectiveAiImagePost, resolveLinkSlotCommentPair, analyzeFacebookPageStrategy,
} from "../src/features/facebook-pages/lib/facebookPageStrategyEngine.js";
import { FB_STRATEGY_CONSTANTS } from "../src/constants/facebookVia.js";
import type { FacebookPage, FacebookPost } from "../src/types/facebookVia.js";

// Rungs
assert.equal(linkLadder({ stage: 1 }).rung, 0);
assert.equal(linkLadder({ stage: 2 }).rung, 1);
assert.equal(linkLadder({ stage: 3 }).rung, 1, "rung 2 needs a measured link reach ratio");
assert.equal(linkLadder({ stage: 3, linkReachRatio: 0.75 }).rung, 2);
assert.equal(linkLadder({ stage: 4, linkReachRatio: 0.85 }).rung, 3);
assert.equal(linkLadder({ stage: 4, linkReachRatio: 0.75 }).rung, 2);
// Brake: link posts losing reach step down one rung.
assert.equal(linkLadder({ stage: 4, linkReachRatio: 0.55 }).rung, 0);
assert.equal(linkLadder({ stage: 2, linkReachRatio: 0.5 }).rung, 0);
// Topic ceilings
assert.equal(topicProfiles.entertainment.maxRung, 2);
assert.equal(topicProfiles.news.maxRung, 2);
assert.equal(linkLadder({ stage: 5, linkReachRatio: 0.95 }, topicProfiles.news.maxRung).rung, 2);
// Daily links: rung 1 alternates, rung 2 = 1, rung 3 = 2.
const days = ["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"];
assert.deepEqual(new Set(days.map(d => ladderLinks({ stage: 2 }, d))), new Set([0, 1]));
assert.ok(days.every(d => ladderLinks({ stage: 3, linkReachRatio: 0.75 }, d) === 1));
assert.ok(days.every(d => ladderLinks({ stage: 4, linkReachRatio: 0.9 }, d) === 2));
assert.ok(days.every(d => ladderLinks({ stage: 4, linkReachRatio: 0.9 }, d, 2) === 1));

// Auto follows the ladder; manual traffic and link_push keep the user's counts.
const now = Date.parse("2026-12-24T01:00:00+07:00");
const base = { ...decision([], now), stage: 5, quota: 3, linkReachRatio: 0.9 };
const date = "2026-12-25";
assert.equal(linkBudget([], date, now, "auto", undefined, base).limit, 2);
assert.equal(linkBudget([], date, now, "auto", undefined, base, false, "news").limit, 1);
assert.equal(linkBudget([], date, now, "traffic", undefined, { ...base, stage: 1, quota: 0, linkReachRatio: undefined }).limit, 1);
assert.equal(linkBudget([], date, now, "link_push", undefined, { ...base, stage: 1, quota: 0, linkReachRatio: undefined }).limit, 2);
assert.equal(linkBudget([], date, now, "recovery", undefined, base).limit, 0);

// Engine templates: no mass mentions, no redirect domain, no AI image of real people.
const pair = resolveLinkSlotCommentPair({ sampleFirstComment: "@followers What do you think?", sampleSecondComment: "" }, { subjectLabel: "Dolly Parton" });
assert.doesNotMatch(pair.minuteZeroSeedComment, /@followers/);
assert.doesNotMatch(pair.delayedLinkComment, /feji/);
const post = (over: Partial<FacebookPost>) => ({ order: 1, folderName: "001", caption: "Story", comment: "", notes: "", status: "posted", assets: [{ mediaType: "image" }],
  metrics: { reactions: 10, comments: 1, shares: 1, reach: 100 }, ...over } as unknown as FacebookPost);
const realHd = post({ imageSourceMode: "REAL_HD", isAiImage: true });
assert.equal(isEffectiveAiImagePost(realHd), false, "REAL_HD is a real photo");
assert.notEqual(classifyFacebookPostWeapon(realHd), FB_STRATEGY_CONSTANTS.WEAPON_W1);
assert.equal(isEffectiveAiImagePost(post({ imageSourceMode: "AI_GENERATED", isAiImage: true })), true);
assert.equal(classifyFacebookPostWeapon(post({ role: "C" })), FB_STRATEGY_CONSTANTS.WEAPON_W3);
assert.equal(classifyFacebookPostWeapon(post({ role: "V" })), FB_STRATEGY_CONSTANTS.WEAPON_W5);
assert.equal(classifyFacebookPostWeapon(post({ role: "S" })), FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK);
const page = { name: "Smoky Mountain Melodies", niche: "Dolly Parton", folderName: "Smoky Mountain Melodies", viaId: "v" } as unknown as FacebookPage;
const report = JSON.stringify(analyzeFacebookPageStrategy(page, [], now));
assert.doesNotMatch(report, /feji\.in|Locking in my|Checking in!|Slide #1 hits|in đậm Unicode ngắn|Kỳ vọng thực tế 35 Page/);
assert.doesNotMatch(report, /@followers [A-Z]/, "no mass-mention comment templates");

console.log("PASS link ladder rungs, brake, topic ceilings, auto vs manual, compliant engine templates");
