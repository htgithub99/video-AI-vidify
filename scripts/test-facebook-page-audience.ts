import assert from "node:assert/strict";
import { pageAudience } from "../src/features/facebook-pages/lib/pageAudience.js";
import { analyzeFacebookPageStrategy } from "../src/features/facebook-pages/lib/facebookPageStrategyEngine.js";
import { formatPromptFor } from "../src/features/facebook-pages/lib/webEditorial.js";
import { normalizeAiMarketingSlots } from "../src/features/facebook-pages/server/services/facebookAiMarketingService.js";
import type { FacebookPage, FacebookPost } from "../src/types/facebookVia.js";

const now = Date.parse("2026-12-17T01:00:00Z");
const make = (name: string, niche: string) => ({name, niche, viaId:"one", folderName:"demo", bio:"", followersCount:500} as FacebookPage);
const cases = [
  ["Kansas City Chiefs","Sports","nfl"], ["Manchester United","Thể thao","soccer"],
  ["Los Angeles Lakers","Sports","basketball"], ["Yankees","Sports","baseball"],
  ["Country Radio Keepsakes","Digital creator","country"], ["Dolly Parton","Music","country"], ["Rock Radio","Music","music"],
  ["Golden Hits Rewind","Entertainment","music"], ["Hollywood","Giải trí","film"],
  ["People","Người nổi tiếng","celebrity"], ["Performances","Giải trí","entertainment"],
  ["White House","News","politics"], ["Local News","Thời sự","news"],
  ["My Club","Sports","sports"], ["The Garden","Gardening","general"],
];
const angles = new Set<string>();
const audiences = new Set<string>();
for (const [name, niche, topic] of cases) {
  const page = make(name, niche);
  const report = analyzeFacebookPageStrategy(page, [], now, "vi", {mix:{total:3,engagement:1,links:1}});
  const a = report.audience;
  assert.equal(a.topic, topic, name);
  assert.equal(a.measuredCount, 0);
  angles.add(a.angle);
  audiences.add(a.audience);
  const engagement = report.nextDaySlots.find(s=>s.engagementFormat)!;
  assert(engagement.engagementFormat?.includes(name));
  assert(a.questions.some(q=>engagement.engagementFormat?.includes(q)));
  assert(engagement.visualSpec.includes(a.visual));
  const link = report.nextDaySlots.find(s=>s.isLinkSlot)!;
  assert.equal(link.strategy === "Golden Storytelling", ["country","music"].includes(topic));
  assert.equal(formatPromptFor(a.formats).includes("Golden Hits Rewind"), ["country","music"].includes(topic));
  const slots = normalizeAiMarketingSlots(report.nextDaySlots.map(s=>({
    slotNumber:s.slotNumber, webFormat:"golden", imageSourceMode:"AI_GENERATED", sampleEnglishCaption:"Which moment stood out?",
  })), report.nextDaySlots, undefined, name, a);
  assert.equal(slots.some(s=>s.webStyle?.includes("Golden Hits Rewind")), ["country","music"].includes(topic));
  if (topic === "news" || topic === "politics") assert(slots.every(s=>s.imageSourceMode === "REAL_HD"));
}
assert.equal(angles.size, 14);
assert.equal(audiences.size, 14);
assert.equal(pageAudience(make("Bay Area Riff Daily","Metallica"),[],now).label,"Rock / Metal");
const post = (caption:string, order:number, viaId="one") => ({
  viaId, order, pageFolder:"demo", status:"posted", caption, postedAt:new Date(now-86400000).toISOString(),
  metrics:{reactions:10,comments:order,shares:2},
} as FacebookPost);
const posts = [1,2,3].map(n=>post("Lakers highlights #NBA",n));
const page = make("My Club","Sports");
assert.equal(pageAudience(page,posts.slice(0,1),now).topic,"sports");
const a = pageAudience(page,[...posts, ...[1,2,3,4,5].map(n=>post("NFL #Chiefs",n,"two"))],now);
assert.equal(a.topic,"basketball");
assert.equal(a.measuredCount,3);
assert.deepEqual(a.themes,[{name:"#nba",measured:3,reactions:10,comments:2,shares:2}]);
assert.equal(pageAudience(make("Manchester United","Sports"),posts,now).topic,"soccer");
console.log("PASS: 15 Pages, 13 profiles, scoped audience evidence, editorial formats and image rules");
