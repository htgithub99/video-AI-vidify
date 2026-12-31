import assert from "node:assert/strict";
import { mkdtemp,readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { analyzeFacebookPageStrategy } from "../src/features/facebook-pages/lib/facebookPageStrategyEngine.js";
import { resolveEditorialPlan,editorialSchedule } from "../src/features/facebook-pages/lib/editorialPlan.js";
import { editorialEvidence } from "../src/features/facebook-pages/lib/pageEditorial.js";
import { generateAndSaveFacebookAiMarketingPlan } from "../src/features/facebook-pages/server/services/facebookAiMarketingService.js";
import { vnPlanDate } from "../src/features/facebook-pages/lib/pageAnalysisOptions.js";
import type { FacebookPage,FacebookPost } from "../src/types/facebookVia.js";

const page={name:"Country Radio Keepsakes",niche:"Classic country",folderName:"demo",bio:"",followersCount:1} as FacebookPage;
const now=Date.now(), date=vnPlanDate(now,1);
const measuredPosts=Array.from({length:5},(_,i)=>({order:i+1,folderName:String(i+1),blogBody:"",notes:"",status:"posted",caption:"Previous post "+i,comment:"",postUrl:"",assets:[],blogAssets:[],blogTitle:"",blogSlug:"",blogUrl:"",postedAt:new Date(now-86400000).toISOString(),metrics:{reactions:i<2?550:50,comments:10,shares:2,reach:0,linkClicks:0}} as FacebookPost));
const analysisOptions={mode:"launch" as const,targetDate:date,mix:{total:2,engagement:1,links:1},newsHours:24 as const};
const report=analyzeFacebookPageStrategy(page,[],now,"vi",analysisOptions);
assert.deepEqual(editorialSchedule(report).map(s=>s.forms.map(f=>f[0])),[["quick","context","scene"],["hybrid","golden"]]);
const source={title:"Lịch biểu diễn",url:"https://www.billboard.com/music/album",eventAt:new Date(now-3600000).toISOString(),publishedAt:new Date(now-3600000).toISOString()};
const primary={slotNumber:1,position:2,offsetMinutes:15,sourceId:1,questionType:2,captionForm:"context",topicAndHookAngle:"Kỷ niệm radio",
sampleEnglishCaption:"Which country duet reminds you of a long drive home? Sometimes two voices sound so natural together that the melody stays with you long after you turn off the radio.",
sampleFirstComment:"The harmony matters more to me than the guitar.",hashtags:["CountryDuet"]};
const link={slotNumber:2,position:1,offsetMinutes:-30,sourceId:1,captionForm:"hybrid",topicAndHookAngle:"Bản chính",blogTopicAndAngle:"Dàn ý cũ",visualDirection:"Ảnh sân khấu bị loại",hashtags:["OldTag"],
sampleEnglishCaption:"The guitar starts softly before the whole band joins in and gives the chorus a lift that makes the song so memorable.",
alternateForm:"hybrid",alternateComment:"Compare the fiddle and guitar parts in the final chorus. [LINK_BLOG]",alternateTopicAndHookAngle:"Bản thay thế",alternateBlogTopicAndAngle:"Phân tích hòa âm",alternateVisualDirection:"Ảnh nghệ sĩ trong phòng thu",alternateHashtags:["RadioMemories"],
alternateCaption:"Listen for the fiddle behind the opening guitar and the way the harmony changes as the song moves into its last chorus."};
const scenePlan = resolveEditorialPlan([{ ...primary, position:1, captionForm:"scene",
  sampleEnglishCaption:"The band drops out for the last line. All you hear is the harmony." }],
  {...report,nextDaySlots:[report.nextDaySlots[0]]}, [source],date,now);
assert.equal(scenePlan.specs[0].strategy,"Engagement");
assert.match(scenePlan.specs[0].engagementFormat ?? "",/Tình huống gợi liên tưởng/);
assert.equal(scenePlan.specs[0].isLinkSlot,false);
// Invalid event cards must switch the whole row, including artwork and caption.
{
  const eventReport = { ...report, nextDaySlots: [{ ...report.nextDaySlots[0], timeVn: "19:00" }] };
  const events = new Map([[1, { name:"Dolly Parton", pairs:["L01:BIRTHDAY"], usDate:date }]]);
  const row = { ...primary, position:1, offsetMinutes:0, sourceId:0, layoutId:"L01", visualDirection:"BIRTHDAY",
    sampleEnglishCaption:"Happy birthday, Dolly Parton! Which recording do you play on a long drive?",
    alternateCaption:"Which country duet makes you turn the radio up?", alternateForm:"quick",
    alternateComment:"Listen for the lower harmony in the chorus.", alternateTopicAndHookAngle:"Song ca",
    alternateLayoutId:report.nextDaySlots[0].layoutChoices?.[0], alternateVisualDirection:"Hai ca sĩ tại buổi diễn" };
  const runEvent = (overrides: Record<string,unknown>) => resolveEditorialPlan([{ ...row, ...overrides }], eventReport, [], date, now, [], [], events);
  assert.deepEqual(runEvent({}).specs[0].layoutChoices, ["L01"]);
  for (const bad of [{sampleEnglishCaption:"Happy birthday, Johnny Cash! Which recording takes you home?"}, {layoutId:"L05"}, {visualDirection:"MEMORIAL"}, {factCheck:"Ngày sinh chưa chắc chắn"}]) {
    const result = runEvent(bad);
    assert.equal(result.selected[0].visualDirection, row.alternateVisualDirection);
    assert.equal(result.selected[0].sampleEnglishCaption, row.alternateCaption);
    assert.deepEqual(result.specs[0].layoutChoices, report.nextDaySlots[0].layoutChoices);
  }
}
const dir=await mkdtemp(join(tmpdir(),"editorial-plan-"));
let calls=0;
const run=(rows:unknown[])=>generateAndSaveFacebookAiMarketingPlan({pageFolderPath:dir,page,posts:measuredPosts,analysisOptions:{mode:"traffic",targetDate:date},aiDeps:{runChromeChat:async req=>{
  calls++;assert.equal(req.allowFallback,false);
  const research=req.workerId.endsWith("-news");
  if(!research) assert(req.prompt.includes("EDITORIAL LENS [country]") && req.prompt.includes("writingGoal") && req.prompt.includes("alternateVisualDirection")&&req.prompt.includes("offsetMinutes"));
  return {provider:req.provider,text:JSON.stringify(research?{dailyTotal:2,sources:[source]}:{slots:rows})};
},closeChromeRoom:async()=>{}}});
const plan=await run([primary,link]);
assert.equal(calls,2);
const [a,b]=plan.slots;
assert.deepEqual(plan.slots.map(x=>[x.slotNumber,x.strategy]),[[1,"Hybrid"],[2,"Engagement"]]);
assert.equal(a.timeVn,"08:00");
const chicago = new Intl.DateTimeFormat("en-GB",{timeZone:"America/Chicago",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
assert.equal(chicago.format(new Date(date+"T"+b.timeVn+":00+07:00")),"07:15");
assert.equal(b.sampleEnglishCaption,primary.sampleEnglishCaption);
assert.equal(a.timeUtc,"01:00Z");
assert.equal(a.newsSource,undefined);
assert.equal(b.newsSource?.url,source.url);
assert.match(b.captionDirection,/Dùng một tình huống để độc giả có điều muốn chia sẻ/);
assert.doesNotMatch(b.captionDirection,/30–50/);
assert.match(a.sampleEnglishCaption,/#RadioMemories/);
assert.match(a.visualDirection,/trong phòng thu/);
assert.equal(a.blogTopicAndAngle,link.alternateBlogTopicAndAngle);
assert.doesNotMatch(plan.productionBriefMarkdown,/OldTag|Ảnh sân khấu bị loại|Dàn ý cũ|Bản chính/);
assert.equal(a.sampleFirstComment,"Compare the fiddle and guitar parts in the final chorus.\n\n[LINK_BLOG]");
assert.match(plan.productionBriefMarkdown,/Compare the fiddle and guitar parts/);
const saved=()=>Promise.all(["_ai_marketing_plan.json","_strategy_snapshot.md"].map(file=>readFile(join(dir,file),"utf8")));
const prior=await saved();
await assert.rejects(run([primary,{...link,alternateCaption:"Too short."}]),/nguồn tin/);
assert.deepEqual(await saved(),prior);
assert.equal(calls,4);
const future={...source,eventAt:new Date(now+10000).toISOString()};
assert.throws(()=>resolveEditorialPlan([primary,link],report,[future],date,now),/chưa đạt/);
const stale={...source,eventAt:new Date(now-96*3600000).toISOString()};
assert.throws(()=>resolveEditorialPlan([{...primary,sampleEnglishCaption:"Breaking! "+primary.sampleEnglishCaption},link],report,[stale],date,now),/chưa đạt/);
const badOrder=resolveEditorialPlan([{...primary,position:1,offsetMinutes:500},{...link,sourceId:0}],report,[source],date,now);
assert.equal(badOrder.specs[0].timeVn,"08:30");
assert.equal(badOrder.specs[0].strategy,"Engagement");
const posts=Array.from({length:5},(_,i)=>({status:"posted",postedAt:new Date(now-96*3600000).toISOString(),caption:"Which song do you remember from the radio?",comment:"",blogAssets:[],metrics:{history:[24,72].map(h=>({at:new Date(now-(96-h)*3600000).toISOString(),comments:2,shares:1,reactions:7,reach:h===24||i<4?100:undefined}))}} as FacebookPost));
const groups=editorialEvidence(posts,now);
assert.equal(groups.find(g=>g.group==="24·0-Link·question=memory")?.interactionPct,10);
assert.equal(groups.find(g=>g.group==="72·0-Link·question=memory")?.interactionPct,null);
assert.equal(editorialEvidence(posts.slice(1),now).length,0);
process.stdout.write("PASS editorial choices, order, alternate assets, source expiry, preserved files and comparable cohorts" + "\n");
