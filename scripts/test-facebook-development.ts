import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { developmentCheckpoints, developmentSchedule } from "../src/features/facebook-pages/lib/pageDevelopment.js";
import { growthModes, parseAnalysisOptions, vnPlanDate } from "../src/features/facebook-pages/lib/pageAnalysisOptions.js";
import { analyzeFacebookPageStrategy } from "../src/features/facebook-pages/lib/facebookPageStrategyEngine.js";
import { generateAndSaveFacebookAiMarketingPlan } from "../src/features/facebook-pages/server/services/facebookAiMarketingService.js";
import { AiPlanningFallbackProvider } from "../src/types.js";
import type { FacebookPage, FacebookPost, PageDevelopment, PageGrowthMode } from "../src/types/facebookVia.js";
const page = {name:"Chiefs",folderName:"kc",viaId:"one",niche:"Sports",followersCount:200} as FacebookPage;
const now = Date.parse("2026-12-29T01:00:00Z");
const previous = {startDate:vnPlanDate(now,0)} as PageDevelopment;
const post = {pageFolder:"kc",order:1,folderName:"001",postUrl:"",blogTitle:"",blogBody:"",blogUrl:"",notes:"",status:"posted",caption:"NFL",comment:"",assets:[],blogAssets:[],postedAt:new Date(now-96*3600000).toISOString(),
  metrics:{reactions:50,comments:10,shares:5,history:[19,23,25,32,73].map(h=>({at:new Date(now-(96-h)*3600000).toISOString(),reactions:h,comments:1,shares:2}))}} as FacebookPost;
const posts = Array.from({length:5},()=>post);
for (const [topic, days] of Object.entries({film:[], celebrity:[], entertainment:[], news:[], politics:[], sports:[6,8], music:[10,12], general:[10,12]} as Record<string,number[]>)) {
  for (let i=1;i<=14;i++) for (const en of [false,true]) for (const data of [posts, []]) {
    const state=developmentSchedule(data,{mode:"launch",topic,targetDate:vnPlanDate(now,i-1)},previous,now,en);
    const eligible=days.includes(i) && data.length>=5;
    assert.equal(state.mix?.links,Number(eligible));
    assert.equal(state.summary.includes(en?"Test at most one link":"Chỉ thử tối đa một link"),eligible);
    assert.doesNotMatch(state.details.goal,/link|lượt nhấp|clicks/i);
    if (!days.length) assert.match(state.summary,en?/14 launch days link-free.*day 15/:/14 ngày Xây Page.*không gắn link.*ngày 15/);
    if (days.includes(i) && !eligible) assert.match(state.summary,en?/link-free.*75%/:/không gắn link.*75%/);
  }
}
assert.deepEqual(developmentCheckpoints(posts,now).map(s=>[s.count,s.reactions]),[[5,23],[5,73]]);
assert.deepEqual(developmentCheckpoints([],now).map(s=>s.reactions),[null,null]);
for (const mode of Object.keys(growthModes) as PageGrowthMode[]) {
  for (let i=1;i<=16;i++) {
    const targetDate=vnPlanDate(now,i-1);
    const options={mode,targetDate};
    const schedule=developmentSchedule(posts,{...options,topic:"sports"},previous,now);
    if(mode==="launch") {
      assert.equal(schedule.day,i);
      assert.equal(schedule.phase,i<=3?1:i<=7?2:i<=10?3:i<=14?4:5);
      if(i<=14) assert.equal(schedule.mix?.links,[6,8].includes(i)?1:0);
    }
    const slots=analyzeFacebookPageStrategy(page,[],now,"vi",options,previous).nextDaySlots;
    for(const count of [2,3,4]) {
      const result=analyzeFacebookPageStrategy(page,posts,now,"vi",options,previous,count);
      assert.equal(result.nextDaySlots.length,count);
      const links=result.nextDaySlots.filter(s=>s.isLinkSlot).length;
      if(mode==="recovery") assert.equal(links,0);
      if(mode==="launch" && i<=14) assert.equal(links,[6,8].includes(i)?1:0);
      assert(result.nextDaySlots.some(s=>s.strategy==="Engagement"));
      assert(!result.auditFindings.some(f=>f.id==="batching-ahead-warn"));
    }
    const empty=developmentSchedule([],{...options,topic:"sports"},previous,now);
    assert.equal(slots.length,empty.mix?.total??3);
    assert.equal(slots.filter(s=>s.isLinkSlot).length,mode === "traffic" ? 1 : mode === "link_push" ? 2 : 0);
    const mix={total:4,engagement:1,links:2};
    const custom=analyzeFacebookPageStrategy(page,[],now,"vi",{...options,mix},previous).nextDaySlots;
    assert.equal(custom.filter(s=>s.isLinkSlot).length,2);
    assert.equal(custom.filter(s=>s.engagementFormat).length,1);
  }
}
assert.throws(()=>parseAnalysisOptions({mode:"constructor"}));
assert.throws(()=>parseAnalysisOptions({restartLaunch:true,mode:"growth"}));
assert.throws(()=>analyzeFacebookPageStrategy(page,[],now,"vi",{mode:"launch",targetDate:vnPlanDate(now,-1)},previous));
const dir=await mkdtemp(join(tmpdir(),"fb-development-"));
let calls=0;
async function run(mode:PageGrowthMode,offset:number,restartLaunch=false,abort=false,invalid=false) {
  const signal=new AbortController();
  return generateAndSaveFacebookAiMarketingPlan({page,posts:[],pageFolderPath:dir,signal:signal.signal,
    analysisOptions:{mode,targetDate:vnPlanDate(Date.now(),offset),...(restartLaunch?{restartLaunch}:{}),mix:{total:2,engagement:1,links:0}},
    aiDeps:{runChromeChat:async req=>{
      calls++;
      assert.equal(req.allowFallback,false);
      if(req.workerId.endsWith("-news")) return {provider:req.provider,text:JSON.stringify({dailyTotal:2,sources:[]})};
      assert(req.prompt.includes("Chế độ và mục tiêu ngày đăng"));
      const firstEngagement=req.prompt.indexOf('"forms":[["quick"') < req.prompt.indexOf('"forms":[["story"');
      assert(!req.prompt.includes("Golden Hits Rewind"));
      if(abort) signal.abort();
      return {provider:AiPlanningFallbackProvider.GeminiChat,text:JSON.stringify({slots:[1,2].map(slotNumber=>({slotNumber,sampleEnglishCaption:invalid?"Too short?":slotNumber===(firstEngagement?1:2)?"Which part of the Chiefs offense would you change before their next game?":"The best protection sometimes starts before the snap. Watch how the center points out a possible rush and how the running back shifts to meet it. A small adjustment can give a receiver time to finish a route and turn a hurried throw into a comfortable one. Next time you watch Kansas City, follow the blockers for a few plays instead of following the ball. Which player makes the biggest difference when the defense brings pressure from an unexpected angle?",sampleFirstComment:"The offensive line would be my first priority.",topicAndHookAngle:"Góc nhìn chiến thuật mới"}))})};
    },closeChromeRoom:async()=>undefined}});
}
const first=await run("launch",1);
assert.equal(first.development?.day,1);
assert(first.productionBriefMarkdown.includes("Ngày 1/14"));
assert.equal((await run("launch",1)).development?.history.length,1);
await run("growth",1);
const next=await run("launch",2);
assert.equal(next.development?.day,2);
assert.equal(next.development?.history.length,2);
const file=join(dir,"_ai_marketing_plan.json");
const saved=await readFile(file,"utf8");
await assert.rejects(run("launch",2,true,true));
assert.equal(await readFile(file,"utf8"),saved);
await assert.rejects(run("launch",2,false,false,true),/Bài 1/);
assert.equal(await readFile(file,"utf8"),saved);
assert.equal(calls,12);
const reset=await run("launch",2,true);
assert.equal(reset.development?.day,1);
assert.equal(reset.analysisOptions?.restartLaunch,undefined);
assert.equal(calls,14);
process.stdout.write("PASS: all growth modes, launch link guidance, date boundaries, overrides, measurement windows, scoped history, restart and cancellation\n");
