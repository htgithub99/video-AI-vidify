import { linkBudget } from "../src/features/facebook-pages/lib/linkAccounting.js";
import assert from "node:assert/strict";
import { analysisFailure, failureText } from "../src/features/facebook-pages/lib/analysisFailure.js";
import { readFile, writeFile } from "node:fs/promises";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { analyzeFacebookPageStrategy } from "../src/features/facebook-pages/lib/facebookPageStrategyEngine.js";
import { displayPlanDate, planTimes, vnPlanDate, readSources,parseAnalysisOptions } from "../src/features/facebook-pages/lib/pageAnalysisOptions.js";
import { generateAndSaveFacebookAiMarketingPlan } from "../src/features/facebook-pages/server/services/facebookAiMarketingService.js";
import { AiPlanningFallbackProvider } from "../src/types.js";
import type { FacebookPage, FacebookPost } from "../src/types/facebookVia.js";
const page={name:"Test",folderName:"test",niche:"Sports",bio:"",followersCount:100} as FacebookPage;
const now=Date.now();
const measuredPosts=Array.from({length:5},(_,i)=>({order:i+1,folderName:String(i+1),blogBody:"",notes:"",status:"posted",caption:"Previous post "+i,comment:"",postUrl:"",assets:[],blogAssets:[],blogTitle:"",blogSlug:"",blogUrl:"",postedAt:new Date(now-86400000).toISOString(),metrics:{reactions:i<2?550:50,comments:10,shares:2,reach:0,linkClicks:0}} as FacebookPost));
const late = Date.parse("2026-12-31T16:30:00Z");
assert.deepEqual([0,1,2].map(i=>vnPlanDate(late,i)),["2026-12-31","2027-01-01","2027-01-02"]);
assert.equal(vnPlanDate(late+30*60000),"2027-01-01");
assert.throws(()=>parseAnalysisOptions({targetDate:"2027-01-03"},late));
assert.throws(()=>planTimes(4,"2026-12-31",late+28*60000));
assert.throws(()=>planTimes(4,"2026-12-31",late),/Không đủ thời gian/);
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
for(const mode of ["off","news","empty","cancel","textOnly","noBrowser","malformed","badPlan","directText","offline","newsTimeout","planTimeout","textBased","policy"]) {
 const pageFolderPath=await mkdtemp(join(tmpdir(),"fb-analysis-"));
 let calls=0;
 const controller=new AbortController();
 const stages:string[]=[];
 const run=generateAndSaveFacebookAiMarketingPlan({page,posts:measuredPosts,pageFolderPath,signal:controller.signal,onProgress:p=>stages.push(p.stage+"/"+p.total),
 analysisOptions:{mode:mode==="news"?"traffic":"auto",showChrome:mode==="news" || mode==="off",targetDate:mode==="news"?vnPlanDate(now,2):undefined,mix:{total:1,engagement:0,links:0},newsHours:mode==="off"?undefined:24},
 aiDeps:{runChromeChat:async r=>{
   calls++;assert.equal(r.allowFallback,false);assert.equal(r.chromeHeadless,mode!=="news" && mode!=="off");
   const research=r.workerId.endsWith("-news");
   assert.equal(stages.at(-1),research?"news/2":"plan/2");
   if(research) assert(r.prompt.includes("dailyTotal") && r.prompt.includes("Tìm tối đa 5 tin"));
   if(research && (mode==="textBased" || mode==="policy")) {
     const reply="Tôi là một công nghệ trí tuệ nhân tạo dựa trên văn bản, nên điều đó nằm ngoài khả năng của tôi.";
     const lastCandidate=reply+(mode==="policy"?" Vi phạm chính sách.":"\n\nthumb_up\nthumb_down\nrefresh\ncontent_copy\nmore_horiz");
     throw Object.assign(new Error("chat_planning_invalid_json_response"),{diagnostics:{lastCandidate}});
   }
   assert.equal(r.thinkingStallTimeoutMs,research ? undefined : 120000);
   if (research && mode==="newsTimeout") throw Object.assign(new Error("timeout"), {code:"chat_planning_response_timeout"});
   if (!research && mode==="planTimeout") throw new Error("chat_planning_thinking_stall_timeout");
   if(mode==="cancel") controller.abort();
   const textOnly="Yêu cầu của bạn nằm ngoài khả năng tôi được lập trình. Tôi chỉ có thể tạo văn bản.\n\nthumb_up\nthumb_down\nrefresh\ncontent_copy\nmore_horiz";
   if(research && mode==="offline") throw new Error("Mất kết nối");
   if(research && mode==="directText") return {provider:AiPlanningFallbackProvider.GeminiChat,text:textOnly};
   if((research && ["textOnly","malformed"].includes(mode)) || (!research && mode==="badPlan"))
     throw Object.assign(new Error("chat_planning_invalid_json_response"),{diagnostics:{lastCandidate:mode==="malformed"?"truncated {":textOnly}});
   if(research && mode==="noBrowser") return {provider:AiPlanningFallbackProvider.GeminiChat,text:'{"status":"unavailable","sources":[]}'};
   if(!research && ["textOnly","directText","noBrowser","textBased"].includes(mode)) assert(r.prompt.includes("Tất cả bài dùng sourceId=0"));
   if (!research) assert(r.prompt.includes("Mỗi bài có một mục tiêu chính theo writingGoal") && r.prompt.includes("EDITORIAL LENS"));
   if (!research) assert(r.prompt.includes("hashtags (mảng chuỗi)"));
   const result=research?{dailyTotal:mode==="off"?1:2,sources:mode==="empty"?[]:[src]}:{slots:[1,2].map(slotNumber=>({slotNumber,sourceId:mode==="news"&&slotNumber===1?1:0,sampleEnglishCaption:slotNumber===1?"Which part of the Chiefs offense would you change before their next game?":"Kansas City fans have plenty to discuss about the offensive line and how better protection could give the quarterback more time to make decisions.",sampleFirstComment:"The offensive line would be my first priority.",hashtags:slotNumber===1?["#ChiefsKingdom","NFL","Football"]:["#Chiefs", "NFL", "#viral", "#nfl", "Patrick Mahomes"],topicAndHookAngle:"Góc nhìn mới",blogTopicAndAngle:"Phân tích trận đấu"}))};
   return {provider:AiPlanningFallbackProvider.GeminiChat,text:JSON.stringify(result)};
 },closeChromeRoom:async()=>undefined}});
 if(mode==="cancel"){await assert.rejects(run);assert.equal(calls,1);continue;}
 if(mode==="newsTimeout" || mode==="planTimeout"){
   await assert.rejects(run,mode==="newsTimeout"?/quá thời gian chờ ở bước tìm tin mới/:/quá thời gian chờ ở bước lập kế hoạch/);
   assert.equal(calls,mode==="newsTimeout"?1:2); continue;
 }
 if(mode==="policy"){await assert.rejects(run,/bước tìm tin mới/);assert.equal(calls,1);continue;}
 if(mode==="malformed" || mode==="badPlan" || mode==="offline"){
   await assert.rejects(run,mode==="malformed"?/bước tìm tin mới/:mode==="badPlan"?/bước lập kế hoạch/:/Mất kết nối/);
   assert.equal(calls,mode==="badPlan"?2:1); continue;
 }
 const plan=await run;
 assert.equal(plan.analysisOptions?.showChrome,undefined);
 assert.deepEqual(stages,["news/2","plan/2","saving/2"]);
 if(["textOnly","directText","noBrowser","textBased"].includes(mode)) assert(plan.researchSummary?.includes("không truy cập được web"));
 assert.equal(calls,2);assert.equal(plan.analysisOptions?.mix,undefined);assert.equal(plan.slots.length,2);
 const expectedDate=vnPlanDate(now,mode==="news"?2:1);
 assert.equal(plan.analysisOptions?.targetDate,expectedDate);
 assert(plan.slots.every(slot=>slot.targetDate===expectedDate));
 assert(plan.productionBriefMarkdown.includes(displayPlanDate(expectedDate)));
 assert.equal(plan.slots.filter(s=>!!s.newsSource).length,mode==="news"?1:0);
 assert.equal(plan.productionBriefMarkdown.includes(src.url),mode==="news");
 assert(plan.slots.every(slot=>slot.captionDirection.includes(slot.isLinkSlot ? "Lý do đọc tiếp" : "bình luận, chia sẻ và cảm xúc")));
 assert.equal(plan.slots[0].postCategory,"ENGAGEMENT");
 assert.equal(plan.slots[0].sampleEnglishCaption,"Which part of the Chiefs offense would you change before their next game?");
 const expectLink = mode==="news" || linkBudget(measuredPosts,expectedDate,now,"auto",undefined,undefined,false,"sports").remaining > 0;
 assert.equal(plan.slots[1].isLinkSlot,expectLink);
 assert.equal(plan.slots[1].sampleEnglishCaption,"Kansas City fans have plenty to discuss about the offensive line and how better protection could give the quarterback more time to make decisions.\n\n#Chiefs #NFL");
 assert.equal(plan.slots[1].sampleFirstComment,expectLink?"[LINK_BLOG]":"The offensive line would be my first priority.");
 assert(plan.productionBriefMarkdown.includes(plan.slots[1].sampleEnglishCaption));
}
const folder=await mkdtemp(join(tmpdir(),"fb-refusal-"));
const saved=join(folder,"_ai_marketing_plan.json");
const previous=JSON.stringify({slots:[],productionBriefMarkdown:"previous"});
await writeFile(saved,previous);
let attempts=0;
await assert.rejects(generateAndSaveFacebookAiMarketingPlan({
 page:{...page,name:"Smoky Mountain Melodies",niche:"Music"},posts:[],pageFolderPath:folder,
 analysisOptions:{mix:{total:3,engagement:2,links:0},newsHours:6},
 aiDeps:{runChromeChat:async req=>{
   attempts++;
   assert.equal(req.allowFallback,false);
   if(req.workerId.endsWith("-news"))return {provider:AiPlanningFallbackProvider.GeminiChat,text:'{"status":"empty","sources":[]}'};
   assert(req.prompt.includes("Tất cả bài dùng sourceId=0"));
   assert(!req.prompt.includes("blogTopicAndAngle"));
   assert(!req.prompt.includes("1280×720"));
   throw new Error("chat_planning_refusal_response");
 },closeChromeRoom:async()=>undefined}
}), (error:Error)=>{
 assert.match(error.message,/từ chối ở bước lập kế hoạch/);
 assert.equal(failureText(analysisFailure(error.message),false).label,"AI từ chối");
 return true;
});
assert.equal(attempts,2);
assert.equal(await readFile(saved,"utf8"),previous);
console.log("PASS",checks,"mixes, validation, default, sourced news, no sources, cancellation, refusal and preserved plan");
