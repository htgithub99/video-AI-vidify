import { topicProfile } from "./topicProfiles.js";
import { checkpoint } from "./smartScan.js";
import type { FacebookPost, PageAnalysisOptions, PageDevelopment, PageGrowthMode } from "../../../types/facebookVia.js";
import { day, decision, ladderLinks, median, period, published } from "./marketingAnalytics.js";
import { growthModes, vnPlanDate } from "./pageAnalysisOptions.js";

// Volume is guidance for the receiving AI. The available choices and quota still win.
const volumeAdvice: Record<PageGrowthMode, string> = {
  auto: "2–4. Start with two on sparse evidence; scale only proven angles.",
  launch: "2–3. Test two audience motivations; add a story only with a distinct hook.",
  recovery: "2. Revisit a proven discussion and test a different opening. Avoid flooding.",
  growth: "3–4 when justified. Extend a shared series and try one accessible angle for new readers.",
  traffic: "2–3. Compare a useful standalone post with one eligible article trial. Measure clicks, reach and sessions at 24h/72h.",
  steady: "2–3. Keep the established cadence and vary only one element.",
  link_push: "4 when feasible. Keep engagement between placements.",
};
const launchExperiments = [
  "",
  "Days 1–3: try different subjects and openings that are easy to follow. Record early comments and reactions.",
  "Days 4–7: repeat the best-supported theme with a fresh subject, varying one element. With sparse data keep exploring.",
  "Days 8–10: turn a promising theme into a series. Compare shares and comments at 24h.",
  "Days 11–14: reinforce a recognizable series. Review matched 24h/72h results and select a repeatable week-three format.",
];
export function planningAdvice(mode: PageGrowthMode, phase: number, remaining: number, assigned = false) {
  const trial = mode === "traffic" || mode === "link_push";
  return [
    !assigned && "Preferred daily volume including bookings: " + (trial && !remaining ? "2–3 if needed." : volumeAdvice[mode]),
    mode === "launch" && launchExperiments[phase],
    trial && !remaining && "No new placement available. Review prior click evidence and test a standalone topic for future traffic.",
    mode === "traffic" && remaining > 0 && "One controlled trial even with sparse data. Use a standalone alternative if the article adds no value. Missing clicks are unknown.",
  ].filter(Boolean).join(" ");
}

const phases = [
  ["", ""],
  ["Thử các góc nội dung cho từng nhóm độc giả", "Test angles for different readers"],
  ["So sánh phản hồi và chọn chủ đề có tín hiệu tốt", "Compare responses and select promising topics"],
  ["Thử góc kể mới cho chủ đề có tín hiệu tốt và tìm hiểu điều độc giả muốn đọc sâu hơn", "Try a fresh angle on a promising topic and identify what readers want to explore further"],
  ["So sánh phản hồi ở mốc 24h và 72h để chọn hướng cho tuần 3", "Compare responses at 24h and 72h to plan week three"],
  ["Đã hết 14 ngày. Dùng lịch tự động và tổng kết chu kỳ", "Launch complete. Use automatic scheduling and review results"],
];
const goals: Record<Exclude<PageGrowthMode,"launch">,[string,string]> = {
  auto:["Chia lịch theo dữ liệu tương tác và hiệu quả link", "Balance posts using engagement and link performance"],
  recovery:["Khơi lại thảo luận từ chủ đề cũ có phản hồi tốt, thử lại từng góc một", "Revisit proven topics and test one change at a time"],
  growth:["Mở rộng chuỗi có chia sẻ tốt và thử một góc cho độc giả mới", "Expand shareable series and test one new angle"],
  traffic:["Đánh giá lượt nhấp trên tiếp cận và phiên web, giữ bài độc lập để đối chiếu", "Compare clicks per reach and sessions against standalone posts"],
  steady:["Giữ nhịp đăng và chủ đề ổn định, chỉ thay một yếu tố mỗi lần", "Keep a consistent cadence and test one change at a time"],
  link_push:["Tối đa 2 bài link, xen một bài thường giữa hai link. Theo dõi lượt nhấp và phiên web", "Up to two links separated by a standalone post. Track clicks and web sessions"],
};

export function developmentLabel(state: Pick<PageDevelopment,"mode"|"day"|"phase">, en = false) {
  const title = growthModes[state.mode]?.[en ? 1 : 0] ?? "";
  return state.mode !== "launch" ? title : (state.day ?? 1) < 1 ? (en ? "Launch pending" : "Chưa bắt đầu chu kỳ") : state.phase === 5 ? (en ? "Launch complete" : "Đã hết 14 ngày")
    : (en ? "Launch · Day " : "Xây Page · Ngày ") + state.day + "/14";
}

// The saved start belongs to the Page. Re-running a date must not advance the cycle.
export function developmentSchedule(posts: readonly FacebookPost[], options: PageAnalysisOptions, previous?: PageDevelopment,
  now = Date.now(), en = false, baseline = decision(posts, now)) {
  const target = options.targetDate ?? vnPlanDate(now,1);
  const mode = options.mode ?? "auto";
  const startDate = mode === "launch" && (options.restartLaunch || !previous?.startDate) ? target : previous?.startDate;
  const elapsed = mode === "launch" && startDate ? Math.round((Date.parse(target)-Date.parse(startDate))/day)+1 : undefined;
  const phase = elapsed == null ? 0 : elapsed <= 3 ? 1 : elapsed <= 7 ? 2 : elapsed <= 10 ? 3 : elapsed <= 14 ? 4 : 5;
  const state = {mode,startDate,day:elapsed,phase};
  const goal = phase ? phases[phase] : goals[mode as Exclude<PageGrowthMode,"launch">];
  const launch = mode === "launch" && phase < 5;
  const tracked = baseline.all.measured;
  const enough = tracked >= 5 && baseline.all.n > 0 && tracked / baseline.all.n >= 0.75;
  const postedDays=new Set(posts.filter(p=>p.status==="posted" && Number.isFinite(published(p))).map(p=>vnPlanDate(published(p))).filter(date=>startDate && date>=startDate && date<=target));
  const mature=period(posts,30,now).filter(p=>checkpoint(p,24,now)).length;
  const profile = topicProfile(options.topic);
  const linkTest = launch && enough && mature>=5 && elapsed != null && profile.launchLinkDays.includes(elapsed);
  const suggested = launch ? {total:profile.launchTotal, engagement:1, links:linkTest ? 1 : 0}
    : mode === "recovery" ? {total:2, engagement:1, links:0}
    : mode === "growth" ? {total:3, engagement:2, links:Math.min(1,baseline.quota,ladderLinks(baseline,target,profile.maxRung))}
    : mode === "traffic" ? {total:3, engagement:1, links:1}
    : mode === "steady" ? {total:3, engagement:1, links:Math.min(baseline.quota,ladderLinks(baseline,target,profile.maxRung))}
    : mode === "link_push" ? {total:4, engagement:2, links:2}
    : undefined;
  const mix = options.mix ?? suggested;
  const note = options.mix ? (en ? "Custom counts take priority." : "Ưu tiên số bài tự chọn.")
    : launch && !profile.launchLinkDays.length ? (en ? "Keep all 14 launch days link-free. From day 15, check the available quota before considering a link." : "Trong 14 ngày Xây Page, tất cả bài đều không gắn link. Từ ngày 15, kiểm tra hạn mức còn lại trước khi cân nhắc gắn link.")
    : linkTest ? (en ? "Test at most one link, only in an assigned link slot with quota remaining." : "Chỉ thử tối đa một link khi kế hoạch có vị trí dành cho link và còn hạn mức.")
    : launch && elapsed != null && profile.launchLinkDays.includes(elapsed)
      ? (en ? "Keep this day link-free. A trial requires at least five 24h samples and 75% measurement coverage over 30 days." : "Ngày này không gắn link vì chưa đủ dữ liệu. Điều kiện thử là có ít nhất 5 bài đo ở mốc 24h và độ phủ số liệu đạt 75% trong 30 ngày qua.")
    : launch ? (en ? "No link trial is scheduled for this launch day." : "Ngày này không nằm trong lịch thử link của chủ đề.") : "";
  const progress=mode==="launch"?(en?"Active posting days: ":"Số ngày thực đăng · ")+postedDays.size+(en?" · 24h samples (30 days): ":" · Mẫu 24h trong 30 ngày · ")+mature:"";
  const summary = [goal[en ? 1 : 0],progress,note].filter(Boolean).join(". ");
  const details = {
    goal: goal[en ? 1 : 0],
    ...(mode === "launch" ? { postedDays: postedDays.size, mature24h: mature } : {}),
    ...(note ? { note } : {}),
  };
  return {...state, summary, mix, details};
}

// Allocate the AI's daily volume without increasing the mode's link budget.
export function dailyMixForVolume(schedule: ReturnType<typeof developmentSchedule>, baseline: ReturnType<typeof decision>, total: number, existing=0, existingLinks=0) {
  const suggested = schedule.mix;
  const links = Math.min(total, Math.max(0, Math.min(total+existing-1, suggested?.links ?? baseline.quota)-existingLinks));
  const free = total - links;
  const engagement = !suggested ? Math.max(0,free - (links === 0 && free>1 ? 1 : 0))
    : Math.min(free, Math.max(1, Math.round(free * suggested.engagement / Math.max(1,suggested.total-suggested.links))));
  return {total, engagement, links};
}

export function developmentCheckpoints(posts: readonly FacebookPost[], now: number): PageDevelopment["checkpoints"] {
  const recent = period(posts,30,now);
  return [24,72].map(hours => {
    const matches = recent.flatMap(p => {
      const best = checkpoint(p,hours,now);
      return best ? [best] : [];
    });
    return {hours,count:matches.length,reactions:median(matches.map(s=>s.reactions)),
      comments:median(matches.map(s=>s.comments)),shares:median(matches.map(s=>s.shares))};
  });
}
