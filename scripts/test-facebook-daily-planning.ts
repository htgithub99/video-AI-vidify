import assert from "node:assert/strict";
import {mkdtemp,readFile,readdir} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {commitments,capacity,planTimes,minuteOf,fitsWindow} from "../src/features/facebook-pages/lib/postingWindows.js";
import {vnPlanDate} from "../src/features/facebook-pages/lib/pageAnalysisOptions.js";
import {dailyMixForVolume,developmentSchedule} from "../src/features/facebook-pages/lib/pageDevelopment.js";
import {decision,isArticleCandidate,linkType} from "../src/features/facebook-pages/lib/marketingAnalytics.js";
import {generateAndSaveFacebookAiMarketingPlan as generate,readSavedFacebookAiMarketingPlan as read} from "../src/features/facebook-pages/server/services/facebookAiMarketingService.js";
import type {FacebookPage,FacebookPost} from "../src/types/facebookVia.js";

const date="2026-12-20";
const start=Date.parse(date+"T00:00:00+07:00");
for(const min of [449,450,540,1320,1435]){
  const now=start+min*60000;
  for(const busy of [[],[480,1080],[600,740,900,1260]]) for(let n=1;n<=4;n++){
    if(capacity(date,now,busy)<n) assert.throws(()=>planTimes(n,date,now,busy));
    else {
      const times=planTimes(n,date,now,busy).map(minuteOf);
      assert.equal(times.length,n);
      assert(times.every((m,i)=>fitsWindow(m,date,now,busy)&&(!i||m-times[i-1]>=90)));
    }
  }
}
assert.equal(capacity(date,start+1435*60000,[]),0);
assert.equal(capacity(date,start+1320*60000,[]),1);
const baseline=decision([]);
assert.deepEqual(dailyMixForVolume(developmentSchedule([],{}),{...baseline,quota:3},2),{total:2,links:1,engagement:1});
for(let existing=0;existing<=3;existing++) for(let links=0;links<=existing;links++) for(let add=1;add<=4-existing;add++) {
  const mix=dailyMixForVolume(developmentSchedule([],{}),{...baseline,quota:3},add,existing,links);
  assert(mix.links>=0 && mix.engagement>=0 && mix.links+mix.engagement<=add);
  assert(mix.links+links<existing+add);
}
for(const url of ["https://media1.giphy.com/id","https://media.tenor.com/a.gif","https://facebook.com/x","https://cdn.test/1.jpg?x=1"]) assert(!isArticleCandidate(url));
const page={name:"Arrowhead Sideline Daily",folderName:"test",niche:"Chiefs",followersCount:0} as FacebookPage;
const post=(folderName:string,status:string,time:string)=>({folderName,pageFolder:"test",order:Number(folderName),status,caption:"A previous article about the home team.",comment:"",postUrl:"",blogTitle:"",blogUrl:"",blogBody:"",blogAssets:[],assets:[],notes:"",metrics:{reactions:0,comments:0,shares:0},postedAt:status==="posted"?time:null,scheduledAt:time} as FacebookPost);
assert.equal(linkType({...post("1","posted",""),comment:"https://media.tenor.com/img.gif"}),"0-Link");
assert.equal(commitments([post("1","posted",date+"T08:00:00+07:00"),post("2","scheduled",date+"T18:00:00+07:00"),post("3","draft",date+"T20:00:00+07:00")],date).count,3);
assert.equal(commitments([post("3","draft",""),post("4","draft","invalid")],date).count,0);
const dir=await mkdtemp(join(tmpdir(),"fb-daily-"));
let calls=0;
const run=(targetDate:string,change=false,goal=3)=>{
  const posts=[post("1","scheduled",targetDate+"T08:00:00+07:00"),post("2","scheduled",targetDate+"T18:00:00+07:00")];
  return generate({page,pageFolderPath:dir,posts,analysisOptions:{targetDate,mode:"growth"},refreshPosts:async()=>change?posts.slice(1):posts,
    aiDeps:{runChromeChat:async req=>{
      calls++;
      assert.equal(req.allowFallback,false);
      return {provider:req.provider,text:JSON.stringify(req.workerId.endsWith("-news")?{dailyTotal:goal,sources:[]}:{slots:[{
        slotNumber:1,topicAndHookAngle:"Góc nhìn chiến thuật",captionForm:"quick",sampleEnglishCaption:"Which Kansas City defender would you want covering the toughest receiver on third down?",sampleFirstComment:"The defensive backs need help from the pass rush."
      }]})};
    },closeChromeRoom:async()=>{}}});
};
const tomorrow=vnPlanDate(Date.now(),1),later=vnPlanDate(Date.now(),2);
const a=await run(tomorrow);
assert.equal(a.slots.length,1);
assert.equal(a.dayContext?.existing,2);
assert.equal(calls,2);
assert(fitsWindow(minuteOf(a.slots[0].timeVn),tomorrow,Date.now(),[480,1080]));
await run(later);
const b=await read(dir);
assert.equal(b?.recentDays?.[tomorrow]?.productionBriefMarkdown,a.productionBriefMarkdown);
assert.equal((await readdir(join(dir,"_plan_history",tomorrow))).length,1);
const previous=await readFile(join(dir,"_ai_marketing_plan.json"),"utf8");
await assert.rejects(run(tomorrow,true),/Lịch vừa thay đổi/);
await assert.rejects(run(later,false,2),/Đã đủ bài/);
assert.equal(calls,7);
assert.equal(await readFile(join(dir,"_ai_marketing_plan.json"),"utf8"),previous);
console.log("PASS 60 schedule cases, day budget, media links, concurrent changes, history and full day");
