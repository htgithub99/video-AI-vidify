import assert from "node:assert/strict";
import { progressText, watchAnalysis } from "../src/features/facebook-pages/lib/analysisProgress.js";
import type { FacebookAiMarketingPlanStatusResult as Status } from "../src/types/facebookVia.js";

const start = Date.parse("2026-12-20T01:00:00Z");
const now = start + 127000;
const running: Status = {runId:"one",startedAt:new Date(start).toISOString(),analyzing:true,progress:{stage:"news",total:2}};
const planning: Status = {...running,progress:{stage:"plan",total:2}};
const idle: Status = {startedAt:null,analyzing:false,lastFailure:{stage:"news",reason:"timeout",at:now}};
assert.equal(progressText(running,false,now),"Đang tìm tin mới (1/2) · 02:07");
assert.equal(progressText(planning,false,now),"Đang lập kế hoạch (2/2) · 02:07");
assert.equal(progressText({...running,progress:{stage:"plan",total:1}},true,now),"Planning (1/1) · 02:07");
assert.equal(progressText({...running,progress:{stage:"saving",total:2}},false,start-100),"Đang lưu kế hoạch · 00:00");
const updates:string[]=[];
const queue=[idle,running,idle,null,planning,idle,idle];
const finished=await new Promise<Status>((resolve,reject)=>{
  const timeout=setTimeout(()=>reject(new Error("Progress did not stop")),2000);
  watchAnalysis("one",async()=>{
    const next=queue.shift();
    if(!next)throw Error("Temporary network failure");
    return next;
  },s=>updates.push(s.progress!.stage),s=>{clearTimeout(timeout);resolve(s)},1);
});
assert.equal(finished.lastFailure?.reason,"timeout");
assert.deepEqual(updates,["news","plan"]);
assert.equal(queue.length,0);
let changed=false;
await new Promise<void>(resolve=>{
  const stop=watchAnalysis("one",async signal=>{
    stop();
    assert(signal.aborted);
    resolve();
    return running;
  },()=>{changed=true},()=>{changed=true},1);
});
await new Promise(resolve=>setTimeout(resolve,5));
assert.equal(changed,false);
console.log("PASS phases, elapsed time, transient errors, terminal status and cleanup");
