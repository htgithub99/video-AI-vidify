import type { FacebookPost } from "../../../types/facebookVia.js";
import { published, isLink } from "./marketingAnalytics.js";
import { scanKey } from "./smartScan.js";

const minute = 60000;
export const preparation = 45, spacing = 90;
export const minuteOf = (s:string) => Number(s.slice(0,2))*60 + Number(s.slice(3));
const clock = (m:number) => String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
export function commitments(posts:readonly FacebookPost[],date:string) {
  const start=Date.parse(date+"T00:00:00+07:00");
  const seen=new Set<string>();
  const entries=posts.flatMap(p=>{
    if(p.status!=="posted" && p.status!=="scheduled") return [];
    const at=p.status==="posted"?published(p):Date.parse(p.scheduledAt||"");
    const m=(at-start)/minute;
    if(!Number.isFinite(m)||m < -spacing || m>=1440+spacing) return [];
    const id=scanKey(p.postUrl)||p.folderName;
    if(id && seen.has(id)) return [];
    if(id) seen.add(id);
    return [{minute:m,status:p.status,ai:!!p.isAiImage,link:isLink(p)}];
  });
  const day=entries.filter(x=>x.minute>=0&&x.minute<1440);
  return {busy:entries.map(x=>x.minute),count:day.length,hasAi:day.some(x=>x.ai),links:day.filter(x=>x.link).length,
    booked:day.map(x=>({...x,time:clock(Math.floor(x.minute))}))};
}
export function fitsWindow(m:number,date:string,now:number,busy:readonly number[]) {
  return m>=420 && m<=1410 && Date.parse(date+"T00:00:00+07:00")+m*minute>=now+preparation*minute &&
    busy.every(t=>Math.abs(t-m)>=spacing);
}
export function capacity(date:string,now:number,busy:readonly number[]) {
  let count=0;
  for(let m=420;m<=1410;m+=15) if(fitsWindow(m,date,now,busy)){
    count++;
    m+=spacing-15;
  }
  return count;
}
// Minimise deviation from proven or trial windows across the whole schedule.
export function planTimes(total:number,date:string,now:number,busy:readonly number[]=[],preferred?:number[],zone?:string) {
  const defaults=[[1080],[510,1080],[450,1080,1350],[510,750,1080,1335]][total-1];
  if(!defaults) throw new Error("Số bài không hợp lệ.");
  const targets=preferred??defaults;
  const start=Date.parse(date+"T00:00:00+07:00");
  const fmt=zone?new Intl.DateTimeFormat("en-GB",{timeZone:zone,hour:"2-digit",hourCycle:"h23"}):null;
  const hours=new Map<number,number>();
  const best=Array.from({length:total},()=>[] as {cost:number;times:number[]}[]);
  for(let m=420;m<=1410;m+=15){
    if(!fitsWindow(m,date,now,busy)) continue;
    if(fmt) hours.set(m,Number(fmt.format(start+m*minute)));
    for(let i=0;i<total;i++){
      const prev=i?best[i-1].slice().reverse().find(x=>x.times[i-1]<=m-spacing):{cost:0,times:[]};
      if(!prev) continue;
      const local=hours.get(m);
      const cost=prev.cost+Math.abs(m-targets[i])+(local!=null&&(local<7||local>=23)?480:0);
      if(cost<(best[i].at(-1)?.cost??Infinity)) best[i].push({cost,times:[...prev.times,m]});
    }
  }
  const result=best.at(-1)?.at(-1);
  if(!result) throw new Error("Không đủ thời gian đăng. Hãy chọn ngày khác.");
  return result.times.map(clock);
}
