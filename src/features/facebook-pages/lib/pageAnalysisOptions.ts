import type { PageAnalysisOptions, PageGrowthMode, PageNewsSource } from "../../../types/facebookVia.js";

export const growthModes: Record<PageGrowthMode, [string,string]> = {
  auto: ["Tự động", "Automatic"], launch: ["Xây Page mới 14 ngày", "14-day launch"],
  recovery: ["Phục hồi Page", "Recovery"], growth: ["Tăng trưởng Page", "Growth"],
  traffic: ["Tối ưu Traffic", "Traffic"], steady: ["Duy trì ổn định", "Maintenance"], link_push: ["Đẩy link", "Link push"],
};

export function vnPlanDate(now: number, offset = 0) {
  return new Date(now + (7 + offset * 24) * 3600000).toISOString().slice(0,10);
}

export const displayPlanDate = (date: string) => date.split("-").reverse().join("/");

export { planTimes } from "./postingWindows.js";

export function parseAnalysisOptions(raw: unknown, now = Date.now()): PageAnalysisOptions {
  if (raw == null) return {};
  const invalid = () => { throw new Error("Tùy chọn phân tích không hợp lệ. Hãy kiểm tra số bài và thời gian tìm tin."); };
  if (typeof raw !== "object" || Array.isArray(raw)) return invalid();
  const {mix, newsHours, targetDate, mode, restartLaunch, showChrome} = raw as PageAnalysisOptions;
  if (showChrome !== undefined && typeof showChrome !== "boolean") return invalid();
  if (mode !== undefined && (typeof mode !== "string" || !Object.hasOwn(growthModes, mode))) return invalid();
  if (restartLaunch !== undefined && (typeof restartLaunch !== "boolean" || mode !== "launch")) return invalid();
  if (targetDate !== undefined && ![0,1,2].some(n=>vnPlanDate(now,n)===targetDate))
    throw new Error("Ngày tạo lịch không còn hợp lệ. Vui lòng chọn lại ngày theo giờ Việt Nam.");
  if (mix !== undefined && (!mix || ![mix.total,mix.engagement,mix.links].every(n=>Number.isInteger(n) && n>=0 && n<=4)
      || mix.total < 1 || mix.links + mix.engagement > mix.total)) return invalid();
  if (newsHours !== undefined && ![6,24,72,168].includes(newsHours)) return invalid();
  return {targetDate,mix:mix && {total:mix.total, engagement:mix.engagement, links:mix.links},newsHours,
    ...(mode ? {mode} : {}), ...(restartLaunch ? {restartLaunch} : {}), ...(showChrome ? {showChrome} : {})};
}

// Validate metadata only. The source content still requires editorial review.
export function readSources(rows: unknown, hours: number, now: number): PageNewsSource[] {
  const result: PageNewsSource[] = [];
  if (!Array.isArray(rows)) return result;
  for (const row of rows) {
    if (!row || ![row.title,row.url,row.eventAt,row.publishedAt].every(v=>typeof v==="string" && v.trim())) continue;
    let url: URL;
    try { url=new URL(row.url); } catch { continue; }
    if (url.protocol!=="https:" || url.username || url.password || !url.hostname.includes(".") ||
      /(?:^|\.)(localhost|local|example\.(org|net|com)|invalid)$|^\d+\.\d+\.\d+\.\d+$/i.test(url.hostname) || url.pathname==="/") continue;
    if (![row.eventAt,row.publishedAt].every(v=>/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/i.test(v))) continue;
    const event = Date.parse(row.eventAt), published = Date.parse(row.publishedAt);
    const start = now-hours*3600000;
    if (!(published>=start && published<=now && event>=start && event<=now+7*86400000)) continue;
    url.hash="";
    if (result.some(x=>x.url===url.href)) continue;
    result.push({title:row.title.trim().slice(0,220),url:url.href,eventAt:new Date(event).toISOString(),publishedAt:new Date(published).toISOString()});
    if (result.length===8) break;
  }
  return result;
}

export function sourceLine(source: PageNewsSource, now: number, en=false) {
  const delta = (now-Date.parse(source.eventAt))/3600000;
  const label = delta<0 ? (en?"Upcoming":"Sắp diễn ra") : delta<=6 ? "≤ 6h" : delta<=24 ? "≤ 24h" : delta<=72 ? "≤ 72h" : "≤ 7d";
  const date = (iso:string)=>new Date(iso).toLocaleString(en?"en-GB":"vi-VN",{timeZone:"Asia/Ho_Chi_Minh",dateStyle:"short",timeStyle:"short"});
  return [label, (en?"Event ":"Sự kiện ")+date(source.eventAt), (en?"Published ":"Nguồn đăng ")+date(source.publishedAt)+" VN", en?"Review source":"Cần đối chiếu nguồn"].join(" · ");
}
