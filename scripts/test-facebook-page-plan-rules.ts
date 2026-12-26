import assert from "node:assert/strict";
import { strategyBrief } from "../src/features/facebook-pages/lib/strategyBrief.js";
import { allowedPairs, dailyRoles, formats } from "../src/features/facebook-pages/lib/pagePlanRules.js";
import { commitments } from "../src/features/facebook-pages/lib/postingWindows.js";
import type { FacebookPage, FacebookPost } from "../src/types/facebookVia.js";

const now = Date.parse("2026-12-21T09:00:00+07:00");
const page = { name: "Arrowhead Sideline Daily", niche: "Kansas City Chiefs", folderPath: "D:/SEO FACEBOOK/pages/Arrowhead Sideline Daily", folderName: "Arrowhead Sideline Daily", viaId: "v" } as unknown as FacebookPage;
const post = (order: number, status: FacebookPost["status"], scheduledAt?: string, comment = "") => ({
  order, viaId: "v", pageFolder: "Arrowhead Sideline Daily", folderName: String(order), status,
  scheduledAt, caption: "A real football question", comment,
  metrics: { reactions: 12, comments: 3, shares: 2, reach: 100, fetchedAt: new Date(now).toISOString() },
} as unknown as FacebookPost);

const allPairs = Object.values(formats).flatMap(x => x[2]);
assert.ok(new Set(allPairs).size >= 16);
assert.ok(allPairs.every(x => /^L\d\d:[A-Z_]+$/.test(x)));
assert.deepEqual(allowedPairs("Q", false, false).filter(x => x.endsWith(":CLEAN")), ["L05:CLEAN"]);
assert.ok(allowedPairs("Q", true, false).every(x => !x.endsWith(":CLEAN")));
assert.ok(allowedPairs("N", true, false).every(x => !/:SIGN|:MATCHUP/.test(x)));

const roles = dailyRoles("nfl", "launch", "2026-12-21", "2026-12-10", [], now, { quota: 0, proof: 0, all: { measured: 0 } } as never, 0);
assert.ok(roles.roles.length >= 2 && roles.roles.length <= 5);

const drafts = [post(35, "draft", "2026-12-21T08:30:00+07:00"), post(36, "draft", "2026-12-21T20:00:00+07:00")];
const brief = strategyBrief({ page, posts: drafts, blogs: [], rules: "", now, options: { mode: "launch", targetDate: "2026-12-21" } });
// Sports launch days carry three posts (topic profile), so two drafts leave one slot.
assert.match(brief.text, /"dailyTotal":3,"additional":1/);
const musicPage = { ...page, name: "Country Radio Keepsakes", niche: "Classic country music", folderName: "Country Radio Keepsakes" } as FacebookPage;
const musicDrafts = drafts.map(p => ({ ...p, pageFolder: musicPage.folderName }));
const musicBrief = strategyBrief({ page: musicPage, posts: musicDrafts, blogs: [], rules: "", now, options: { mode: "launch", targetDate: "2026-12-21" } });
assert.match(musicBrief.text, /No additional posts/);

const held = post(40, "draft", "2026-12-21T08:30:00+07:00", "[LINK_BLOG]");
assert.equal(commitments([held], "2026-12-21").links, 1);

const generated = strategyBrief({ page, posts: [post(1, "posted")], blogs: [], rules: "", now, options: { mode: "steady", targetDate: "2026-12-22" } });
assert.match(generated.text, /allowedPairs/);
assert.match(generated.text, /pageCandidates/);
assert.ok(generated.text.includes("2026-12-22 VN only"));

console.log("PASS: page plan rules regression");






