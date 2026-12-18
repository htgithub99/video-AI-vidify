import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { analyzeFacebookPageStrategy } from "../src/features/facebook-pages/lib/facebookPageStrategyEngine.js";
import { displayPlanDate, planTimes, vnPlanDate, readSources,parseAnalysisOptions } from "../src/features/facebook-pages/lib/pageAnalysisOptions.js";
import { generateAndSaveFacebookAiMarketingPlan } from "../src/features/facebook-pages/server/services/facebookAiMarketingService.js";
import { AiPlanningFallbackProvider } from "../src/types.js";
import type { FacebookPage } from "../src/types/facebookVia.js";
const page={name:"Test",folderName:"test",niche:"Sports",bio:"",followersCount:100} as FacebookPage;
const now=Date.now();
const late = Date.parse("2026-12-31T16:30:00Z");
assert.deepEqual([0,1,2].map(i=>vnPlanDate(late,i)),["2026-12-31","2027-01-01","2027-01-02"]);
assert.equal(vnPlanDate(late+30*60000),"2027-01-01");
assert.throws(()=>parseAnalysisOptions({targetDate:"2027-01-03"},late));
assert.throws(()=>planTimes(4,"2026-12-31",late+28*60000));
const lateTimes=planTimes(4,"2026-12-31",late);
assert(lateTimes.every((time,i)=>time>(lateTimes[i-1]??"23:30") && time<"24:00"));
assert.deepEqual(planTimes(3,"2027-01-01",late),["07:30","18:00","22:30"]);
const auto=analyzeFacebookPageStrategy(page,[],now);
assert.equal(auto.nextDaySlots.length,3);
assert.deepEqual(auto.nextDaySlots,analyzeFacebookPageStrategy(page,[],now,"vi",{}).nextDaySlots);
let checks=0;
for(let total=1;total<=4;total++) for(let links=0;links<=total;links++) for(let engagement=0;engagement<=total-links;engagement++) {
  const opts=parseAnalysisOptions({mix:{total,links,engagement}});
  const slots=analyzeFacebookPageStrategy(page,[],now,"vi",opts).nextDaySlots;
  assert.equal(slots.length,total);
  assert.equal(slots.filter(s=>s.isLinkSlot).length,links);
  assert.equal(slots.filter(s=>s.postCategory==="ENGAGEMENT").length,engagement);
  assert.equal(slots.filter(s=>s.engagementFormat).length,engagement);
  checks++;
}
assert.throws(()=>parseAnalysisOptions({mix:{total:3,links:2,engagement:2}}));
assert.throws(()=>parseAnalysisOptions({newsHours:5}));
const src={title:"Lịch thi đấu",url:"https://www.nfl.com/schedules/test",eventAt:new Date(now-1000).toISOString(),publishedAt:new Date(now-1000).toISOString()};
assert.equal(readSources([src,src,{...src,url:"javascript:alert(1)"},{...src,url:"https://www.nfl.com/old",eventAt:"2018-01-01T00:00:00Z"}],24,now).length,1);
for(const mode of ["off","news","empty","cancel"]) {
 const pageFolderPath=await mkdtemp(join(tmpdir(),"fb-analysis-"));
 let calls=0;
 const controller=new AbortController();
 const run=generateAndSaveFacebookAiMarketingPlan({page,posts:[],pageFolderPath,signal:controller.signal,
 analysisOptions:{targetDate:mode==="news"?vnPlanDate(now,2):undefined,mix:{total:2,engagement:1,links:1},newsHours:mode==="off"?undefined:24},
 aiDeps:{runChromeChat:async r=>{
   calls++;assert.equal(r.allowFallback,false);
   const research=r.workerId.endsWith("-news");
   if(mode==="cancel") controller.abort();
   if (!research) assert(r.prompt.includes("Mọi bài, kể cả bài thường và bài gắn link"));
   const result=research?{sources:mode==="empty"?[]:[src]}:{slots:[1,2].map(slotNumber=>({slotNumber,sourceId:mode==="news"&&slotNumber===1?1:0,sampleEnglishCaption:"What caught your eye?",topicAndHookAngle:"Góc nhìn mới",blogTopicAndAngle:"Phân tích trận đấu"}))};
   return {provider:AiPlanningFallbackProvider.GeminiChat,text:JSON.stringify(result)};
 },closeChromeRoom:async()=>undefined}});
 if(mode==="cancel"){await assert.rejects(run);assert.equal(calls,1);continue;}
 const plan=await run;
 assert.equal(calls,mode==="off"?1:2);
 const expectedDate=vnPlanDate(now,mode==="news"?2:1);
 assert.equal(plan.analysisOptions?.targetDate,expectedDate);
 assert(plan.slots.every(slot=>slot.targetDate===expectedDate));
 assert(plan.productionBriefMarkdown.includes(displayPlanDate(expectedDate)));
 assert.equal(plan.slots.filter(s=>!!s.newsSource).length,mode==="news"?1:0);
 assert.equal(plan.productionBriefMarkdown.includes(src.url),mode==="news");
 assert(plan.slots.every(slot=>slot.captionDirection.includes("bình luận, chia sẻ và cảm xúc")));
 assert.equal(plan.slots[0].postCategory,"ENGAGEMENT");
 assert.equal(plan.slots[1].isLinkSlot,true);
}
console.log("PASS",checks,"mixes, validation, default, sourced news, no sources, cancellation");