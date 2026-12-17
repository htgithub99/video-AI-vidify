import { useState } from "react";
import type { FacebookPost as Post, FacebookPage, FacebookAiMarketingPlan, WebOutcome } from "../../../types/facebookVia";
import { FB_VIA_ROUTES } from "../../../constants/facebookVia";
import { requestFacebookViaApi } from "../services/facebookViaApi";
import { clicks, day, decision, impressions, isLink, linkType, median, period, published, samples, segment, stats, strategies, style } from "../lib/marketingAnalytics";
import { classifyFacebookPostWeapon } from "../lib/facebookPageStrategyEngine";

const box="rounded-xl border border-current/10 bg-current/[.025] p-4 space-y-3";
const input="rounded-lg border border-current/20 bg-transparent px-3 py-2 min-w-0 text-sm [&>option]:bg-slate-900 [&>option]:text-white";
const fmt=(n?:number|null,s="")=>n==null?"—":n.toLocaleString("vi-VN",{maximumFractionDigits:2})+s;
const pct=(x:number,y:number)=>fmt(y?100*x/y:null,"%");
const fields={clicks:"Click link",impressions:"Lượt hiển thị",sessions:"Phiên GA4",views:"Lượt xem trang",revenue:"Doanh thu USD",delay:"Trễ link (phút)",goal:"Mục tiêu click"};
const labels=["Tổng quan","Tăng trưởng","Nội dung","Traffic & doanh thu","Nhật ký thử nghiệm"];
const phases=["Xây nền","Thử link","Xác nhận","Mở rộng","Duy trì"];
const hour=(p:Post)=>new Date(published(p)+7*3600000).getUTCHours();
const code=(p:Post)=>"#"+String(p.order).padStart(3,"0");
function Table({rows}:{rows:ReturnType<typeof segment>}){
 return <div className="overflow-auto"><table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
 <thead><tr>{["Nhóm","Đã đo / tổng","TB cảm xúc","Trung vị","BL¹","Chia sẻ¹","Reach¹","Click","CTR","Phiên","USD"].map((h,i)=><th className={"p-2 "+(!i?"text-left":"")} key={h}>{h}</th>)}</tr></thead>
 <tbody>{rows.map(r=><tr className="border-t border-current/10" key={r.name}><td className="p-2 text-left">{r.name}</td><td>{r.measured}/{r.n}{r.measured<5?" · ít mẫu":""}</td>{[r.mean,r.median,r.comments,r.shares,r.reach,r.clicks,r.ctr,r.sessions,r.revenue].map((v,i)=><td className="p-2" key={i}>{fmt(v,i===6?"%":"")}</td>)}</tr>)}</tbody></table>
 <p className="text-xs opacity-70 mt-2">¹ Trung vị. Dấu — là thiếu số liệu. Tổng chỉ cộng bài có dữ liệu. CTR dùng click và lượt hiển thị cùng bài.</p></div>
}
function Editor({post,onUpdate}:{post:Post;onUpdate:(post:Post)=>void}){
 const [msg,setMsg]=useState("");
 const w=post.metrics.web||{};
 return <form className={box} onSubmit={async e=>{
   e.preventDefault(); const data=new FormData(e.currentTarget); const web:WebOutcome={};
   for(const k of Object.keys(fields) as (keyof typeof fields)[]) if(data.get(k)) web[k]=Number(data.get(k));
   for(const k of ["strategy","placement","campaign","subject"] as const) web[k]=String(data.get(k)||"");
   setMsg("Đang lưu…");
   try {onUpdate(await requestFacebookViaApi<Post>(FB_VIA_ROUTES.postItem(post.viaId,post.id),FB_VIA_ROUTES.METHOD_PUT,{web}));setMsg("Đã lưu kết quả cho "+code(post))}
   catch{setMsg("Chưa lưu được. Kiểm tra kết nối và thử lại.")}
 }}>
 <b>{code(post)} · {post.blogTitle||post.caption.slice(0,105)}</b>
 <p className="opacity-75">Nhập số tích lũy riêng của bài, cùng kỳ đo. Để trống nếu chưa biết. Dữ liệu nhập tay ưu tiên hơn số quét. Gán UTM riêng cho từng bài để đối soát GA4 và AdSense.</p>
 <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
 {Object.entries(fields).map(([k,label])=><label className="grid gap-1" key={k}>{label}<input className={input} type="number" min="0" step={k==="revenue"?"any":1} name={k} defaultValue={w[k as keyof WebOutcome]} placeholder={k==="clicks"?fmt(clicks(post)):k==="impressions"?fmt(impressions(post)):"—"}/></label>)}
 {(["strategy","placement"] as const).map(k=><label className="grid gap-1" key={k}>{k==="strategy"?"Chiến lược":"Link đã đăng"}<select className={input} name={k} defaultValue={w[k]||""}><option value="">Tự nhận diện</option>{(k==="strategy"?strategies:["0-Link","Trực tiếp","Rút gọn","Tên miền thương hiệu","Chưa rõ"]).map(v=><option key={v}>{v}</option>)}</select></label>)}
 <label className="grid gap-1">Chủ đề / nhân vật<input className={input} name="subject" maxLength={120} defaultValue={w.subject}/></label>
 <label className="grid gap-1">UTM content<input className={input} name="campaign" maxLength={120} defaultValue={w.campaign} placeholder={"fb_"+post.order}/></label>
 </div><button disabled={msg==="Đang lưu…"} className="rounded-lg bg-violet-600 text-white px-4 py-2">Lưu kết quả</button> <span role="status">{msg}</span>
 </form>
}
export function MarketingDashboard({page,posts,plan,onUpdate}:{page:FacebookPage;posts:Post[];plan:FacebookAiMarketingPlan|null;onUpdate:(post:Post)=>void}){
 const [tab,setTab]=useState(0),[days,setDays]=useState(30),[id,setId]=useState(""),[group,setGroup]=useState(0);
 const now=Date.now(),d=decision(posts,now),list=period(posts,days,now).sort((a,b)=>published(b)-published(a)),prev=period(posts,days,now-days*day);
 const a=stats(list),post=list.find(p=>p.id===id)||list[0], hist=post?samples(post.metrics):[];
 const groups:[string,(p:Post)=>string][]=[["Chiến lược",style],["Chủ đề / nhân vật",p=>p.metrics.web?.subject||"Chưa gán"],["Định dạng",classifyFacebookPostWeapon],["Giờ Việt Nam",p=>hour(p)+"h"],["Loại link",linkType],["Độ dài",p=>{const n=p.caption.trim().split(/\s+/).length;return n<=50?"≤50 từ":n<200?"51–199 từ":"≥200 từ"}],["Hình ảnh",p=>p.isAiImage?"AI":p.assets.length>1?"Nhiều tệp":"Một tệp / khác"],["Thời gian thả link",p=>p.metrics.web?.delay==null?"Chưa đo":p.metrics.web.delay+" phút"]];
 const points=Array.from({length:days},(_,i)=>stats(period(list,1,now-(days-i-1)*day)));
 const max=Math.max(1,...points.map(v=>v.median??0));
 const unplaced=posts.filter(p=>p.status==="posted"&&!Number.isFinite(published(p))).length;
 return <div className="flex-1 min-h-0 overflow-auto space-y-3 text-sm not-italic leading-relaxed pr-2 pb-6">
 <div className="flex items-center gap-2 flex-wrap">{labels.map((label,i)=><button key={label} type="button" aria-pressed={i===tab} className={i===tab?"bg-violet-600 text-white rounded-lg px-3 py-2":input} onClick={()=>setTab(i)}>{label}</button>)}
 <select aria-label="Khoảng thời gian" className={input+" ml-auto"} value={days} onChange={e=>setDays(+e.target.value)}>{[7,14,30,90].map(n=><option value={n} key={n}>{n} ngày</option>)}</select></div>
 <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-2">{[["Đã đo",a.measured+"/"+a.n+" · "+pct(a.measured,a.n)],["Trung vị cảm xúc",fmt(a.median)],["Hai bài dẫn đầu",fmt(a.top2,"%")],["Click link",fmt(a.clicks)],["Phiên GA4",fmt(a.sessions)],["Doanh thu USD",fmt(a.revenue)]].map(([k,v])=><div className={box} key={k}><div className="opacity-75">{k}</div><strong className="block text-xl">{v}</strong></div>)}</div>
 {!list.length&&<p>Chưa có bài đã đăng trong kỳ này.</p>}
 {!!unplaced&&<p>{unplaced} bài thiếu ngày đăng, chưa đưa vào so sánh theo kỳ.</p>}
 {tab===0&&<><section className={box}>
 <h3 className="font-semibold text-lg">Giai đoạn {d.stage} · {phases[d.stage-1]} · Đề xuất {d.quota}/{d.count} bài có link</h3>
 <div className="flex gap-2 flex-wrap">{phases.map((v,i)=><span className={"rounded-md px-3 py-1 "+(d.stage===i+1?"bg-violet-600 text-white":"opacity-70 border border-current/20")} key={v}>{v} · {i}/{i<2?3:4}</span>)}</div>
 <p>{d.reason}</p><p>Quy tắc thử nghiệm cố định theo 30 ngày · {d.proof} bài có Reach và click dương sau 24h · {d.strong} bài ≥ 500 cảm xúc trong 7 ngày. Chỉ đề xuất, không tự đăng.</p>
 <details><summary className="cursor-pointer">Cách quyết định và giới hạn dữ liệu</summary><p>Thử 1 link khi có 2 bài ≥ 500 cảm xúc trong tuần hoặc 3 bài có click và Reach sau 24h. Để tăng tiếp cần đo ≥ 75% bài, có 5 / 10 / 16 bài có click và Reach sau 24h. Từ mức 3 cần 3 bài đủ dữ liệu tuần này. Mức 4 cần thêm 3 bài tuần trước và phiên web tuần này. Mức 5 cần doanh thu cả hai tuần. Giảm một mức nếu trung vị Reach hoặc click/bài giảm trên 25% giữa hai tuần đủ mẫu. Đây là ngưỡng thử nghiệm nội bộ. Reach và click có thể cập nhật khác thời điểm. Link suy ra từ caption và bình luận lưu trong ứng dụng, có thể xác nhận thủ công.</p></details>
 </section><section className={box}><b>Hiệu quả theo loại bài · {days} ngày</b><Table rows={segment(list,p=>isLink(p)?"Có link":linkType(p))}/>
 <p>Golden Hits Rewind · 26/11–17/12/2026 · 67/77 bài có URL đích, trung vị 244 cảm xúc so với 565 của 10 bài chưa thấy URL. Không có số Reach hay click đối chứng.</p></section>
 <section className={box}><b>Kế hoạch 7 ngày</b><p>{plan?.weekly||"Thử hai cách kể cùng chủ đề, giữ khung giờ và loại link ổn định. Đo sau 24h và 72h."}</p><b>Mục tiêu 30 ngày</b><p>{plan?.monthly||"So sánh click/bài, phiên và doanh thu giữa các chiến lược trước khi tăng số link."}</p></section></>}
 {tab===1&&<section className={box}><b>Trung vị cảm xúc theo ngày đăng · từ cũ đến mới</b>
 <div className="flex items-end h-36 gap-1 border-b border-current/20">{points.map((v,i)=><div key={i} title={new Date(now-(days-i-1)*day).toLocaleDateString("vi-VN")+" · "+fmt(v.median)+" · "+v.measured+" bài đã đo"} className={"flex-1 rounded-t "+(v.median==null?"bg-current/10":"bg-violet-500")} style={{height:v.median==null?2:Math.max(4,135*v.median/max)}}/>)}</div>
 <p>Mỗi cột là 24 giờ tính ngược từ hiện tại. Cột xám thiếu dữ liệu. Bài mới có ít thời gian tích lũy hơn.</p>
 <Table rows={[{name:"Kỳ này",...a},{name:"Kỳ trước",...stats(prev)}]}/>
 <p>Người theo dõi hiện tại · {fmt(page.followersCount||null)} · Thay đổi lần quét gần nhất {fmt(page.followersDelta)}</p>
 <b>So sánh cùng tuổi bài · trung vị cảm xúc tại lần quét gần mốc (±20%)</b>
 <div className="flex gap-3 flex-wrap">{[.25,1,3,6,12,24,48,72].map(h=>{const values=list.flatMap(p=>{const dist=(v:typeof hist[number])=>Math.abs((Date.parse(v.at)-published(p))/3600000-h);const v=samples(p.metrics).filter(x=>dist(x)<=h*.2).sort((a,b)=>dist(a)-dist(b))[0];return v?[v.reactions]:[]});return <span className={input} key={h}>{h<1?"15p":h+"h"} · {fmt(median(values))} ({values.length})</span>})}</div></section>}
 {tab===2&&<section className={box}><select aria-label="Nhóm phân tích" className={input} value={group} onChange={e=>setGroup(+e.target.value)}>{groups.map(([k],i)=><option key={k} value={i}>{k}</option>)}</select><Table rows={segment(list,groups[group][1])}/><p>Nhóm dưới 5 bài đã đo chỉ mang tính thăm dò. Chủ đề và chiến lược có thể gán ở mục Traffic.</p></section>}
 {tab>=3&&post&&<><select className={input+" w-full"} aria-label="Chọn bài" value={post.id} onChange={e=>setId(e.target.value)}>{list.map(p=><option key={p.id} value={p.id}>{code(p)} · {linkType(p)} · {p.caption.slice(0,85)}</option>)}</select>
 {tab===3?<><p>CTR {fmt(a.ctr,"%")} ({a.ctrN} bài đủ dữ liệu) · {fmt(a.views)} lượt xem trang · RPM {fmt(a.rpm)} USD · Nhập kết quả đối soát thủ công, chưa kết nối tài khoản ngoài.</p><Editor key={post.id} post={post} onUpdate={onUpdate}/></>:<section className={box}><b>Lịch sử quét · {code(post)}</b>
 {!hist.length&&<p>Chưa có lần đo. Lịch sử được ghi khi quét, không nội suy mốc còn thiếu.</p>}
 {hist.slice().reverse().map((v,i)=>{const prev=hist[hist.length-i-2];const hours=prev?(Date.parse(v.at)-Date.parse(prev.at))/3600000:0;return <p key={v.at}>{new Date(v.at).toLocaleString("vi-VN")} · {v.reactions} cảm xúc · {v.comments} BL · {v.shares} chia sẻ · Reach {fmt(v.reach)} · {fmt(hours>0?(v.reactions-prev.reactions)/hours:null)} cảm xúc/giờ</p>})}
 <b>Kết quả theo mục tiêu đã gán</b>{!list.some(p=>p.metrics.web?.goal!=null)&&<p>Gán mục tiêu click ở mục Traffic để theo dõi từng thử nghiệm.</p>}{list.filter(p=>p.metrics.web?.goal!=null).map(p=><p key={p.id}>{code(p)} · {style(p)} · {fmt(clicks(p))}/{p.metrics.web!.goal} click · {clicks(p)==null?"Chờ đo":clicks(p)!>=p.metrics.web!.goal!?"Đạt":"Chưa đạt"}</p>)}</section>}</>}
 </div>
}
