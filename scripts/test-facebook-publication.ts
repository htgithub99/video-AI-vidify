import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scanBranding } from "../src/features/facebook-pages/server/services/facebookScanService.js";
import { audienceSnapshot, marketingDirection } from "../src/features/facebook-pages/lib/marketingDirection.js";
import { comparePages, publicationReview, requiresReview } from "../src/features/facebook-pages/lib/publicationReview.mjs";
import { selectPlanCopy } from "../src/features/facebook-pages/lib/pageEditorial.js";
import { normalizeCommentReplyItems } from "../src/features/facebook-pages/lib/commentReplyBrief.js";
import { modes } from "./facebook-plan-fixtures.js";
import { captionEvidence } from "../src/features/facebook-pages/lib/captionLibrary.js";
import { resolveEditorialProfile } from "../src/features/facebook-pages/lib/editorialProfile.js";
import type { FacebookPost } from "../src/types/facebookVia.js";

const now = Date.parse("2026-12-31T03:00:00Z");
const data = {source:"Meta Insights",asOf:"2026-12-15",age:{"45-54":51},gender:{female:55,male:45},country:{US:60}};
const snapshot = audienceSnapshot(data,now);
assert.deepEqual(snapshot,data);
assert.equal(audienceSnapshot({...data,asOf:"2027-01-01"},now),undefined);
assert.equal(audienceSnapshot({...data,age:{"45-54":101}},now)?.age,undefined);
assert.equal(audienceSnapshot({...data,gender:{invalid:1}},now)?.gender,undefined);
for (const mode of modes) {
  assert.match(marketingDirection({audienceSnapshot:snapshot},mode,now),/45-54/);
  assert.doesNotMatch(marketingDirection({},mode,now),/45-54/);
  assert.doesNotMatch(marketingDirection({audienceSnapshot:snapshot},mode,now+100*86400000),/45-54/);
}
const dir = await mkdtemp(join(tmpdir(),"fb-audience-"));
try {
  const sample = {...data,asOf:new Date().toISOString().slice(0,10)};
  await writeFile(join(dir,"page.json"),JSON.stringify({name:"New Page",audienceSnapshot:sample}));
  assert.deepEqual((await scanBranding(dir))?.audienceSnapshot,sample);
} finally { await rm(dir,{recursive:true,force:true}); }

const flags = (s:string,p:object={})=>publicationReview(s,p).map(([code])=>code);
const caption = "Which film would you show a friend first?";
assert.deepEqual(flags(caption),[]);
assert.deepEqual(flags("Did she write a letter to her parents?"),[]);
assert.ok(flags(caption,{imageText:"Vote with ❤️ for A or 👍 for B"}).includes("engagement-bait"));
assert.ok(flags(caption,{comment:"Pick one letter from A to I and tell us why."}).includes("forced-choice"));
assert.ok(flags("Say 𝗬𝗘𝗦 if you agree!").some(requiresReview));
assert.ok(flags("Drop one letter from A to I.").some(requiresReview));
assert.ok(flags(caption,{role:"Q",imageText:caption}).includes("echo-question"));
assert.ok(flags(caption+"\n\n"+caption).includes("repeat-paragraph"));
assert.equal(normalizeCommentReplyItems([{index:0,replies:[{replyEn:"Vote with a heart for A!",meaningVi:"Bình chọn bằng tim!"}]}],["A"],"concise").length,0);
const link = {role:"I",comment:"Read the recorded interview https://example.org/story?utm_source=fb",blog:{url:"https://example.org/story"},article:"The recorded interview."};
assert.deepEqual(flags(caption,link),[]);
assert.ok(flags(caption,{...link,role:"Q"}).includes("unexpected-link"));
assert.ok(flags(caption,{...link,blog:{url:"https://example.org/unrelated"}}).includes("link-mismatch"));
assert.ok(flags(caption,{role:"J",comment:"[LINK_BLOG]"}).includes("unresolved-link"));
const photo = {contentKind:"photo",imageSourceMode:"REAL_HD",notes:"Photos: 1) John | Premiere | 2020; 2) Alan | Premiere | 2020"};
const asset = {source:"studio.jpg",basis:"owned",evidence:"Original photo archive, frame 12"};
assert.ok(flags(caption,{...photo,photoRights:[asset]}).includes("missing-rights"));
assert.deepEqual(flags(caption,{...photo,photoRights:[asset,{...asset,source:"scene.jpg"}]}),[]);
const post = {page:"A",caption,post:{order:1,scheduledAt:"2026-12-31T12:00:00Z"}};
assert.equal(comparePages([post,{...post,page:"B"}]).length,1);
assert.equal(comparePages([post,{...post,page:"B",caption:"An actor visited the local school."}]).length,0);
assert.equal(comparePages([post,{...post,page:"B",post:{...post.post,scheduledAt:"2026-12-31T18:00:00Z"}}]).length,0);

const profile = resolveEditorialProfile({name:"Page",niche:"Vintage cars",bio:"",category:""},"general");
assert.equal(profile.lens,"cars");
const stamp = (h:number)=>new Date(now-h*3600000).toISOString();
const measured = Array.from({length:5},(_,i)=>({
  order:i+1,folderName:String(i+1),status:"posted",postedAt:stamp(96),role:"Q",contentKind:"photo",
  caption,comment:"",notes:"Angle: restoration · Coverage: adjacent · Shape: memory",
  metrics:{history:[{at:stamp(72),comments:i,shares:1,reactions:4},{at:stamp(24),comments:2,shares:1,reactions:3}]},
} as unknown as FacebookPost));
const cohort = (rows:FacebookPost[])=>captionEvidence(profile,rows,now)(["Q"])[0].checkpoints;
assert.match(JSON.stringify(cohort(measured)),/photo\/adjacent/);
assert.doesNotMatch(JSON.stringify(cohort([...measured.slice(0,4),{...measured[4],contentKind:"video"}])),/photo\/adjacent/);

for (const n of [25,26,60,61,90,91,120,121,280,281,320,321]) {
  const text = Array.from({length:n},(_,i)=>"word"+i).join(" ")+".";
  const spec = {slotNumber:1,strategy:"Storytelling",isLinkSlot:false,wordRange:[50,100] as [number,number]};
  assert.equal(selectPlanCopy([{slotNumber:1,sampleEnglishCaption:text,sourceId:1}],[spec],1)[0].sampleEnglishCaption,text);
}
process.stdout.write("PASS audience import, flexible length, publication checks, replies and cross-page comparison\n");
