import type { FacebookPost, PageAnalysisOptions, PageDevelopment, PageGrowthMode } from "../../../types/facebookVia.js";
import { day, decision, median, period, published, samples } from "./marketingAnalytics.js";
import { growthModes, vnPlanDate } from "./pageAnalysisOptions.js";

const phases = [
  ["", ""],
  ["Thử các góc nội dung cho từng nhóm độc giả", "Test angles for different readers"],
  ["So sánh phản hồi và chọn chủ đề có tín hiệu tốt", "Compare responses and select promising topics"],
  ["Mở rộng chủ đề tốt, cân nhắc thử link", "Expand strong topics and assess link readiness"],
  ["Đối chiếu tương tác với lượt nhấp, chọn hướng tuần 3", "Compare engagement and clicks to plan week 3"],
  ["Đã hết 14 ngày. Dùng lịch tự động và tổng kết chu kỳ", "Launch complete. Use automatic scheduling and review results"],
];
const goals: Record<Exclude<PageGrowthMode,"launch">,[string,string]> = {
  auto:["Chia lịch theo dữ liệu tương tác và hiệu quả link", "Balance posts using engagement and link performance"],
  recovery:["Khơi lại thảo luận từ chủ đề cũ có phản hồi tốt, thử lại từng góc một", "Revisit proven topics and test one change at a time"],
  growth:["Mở rộng chuỗi có chia sẻ tốt và thử một góc cho độc giả mới", "Expand shareable series and test one new angle"],
  traffic:["Đánh giá lượt nhấp trên tiếp cận và phiên web, giữ bài độc lập để đối chiếu", "Compare clicks per reach and sessions against standalone posts"],
  steady:["Giữ nhịp đăng và chủ đề ổn định, chỉ thay một yếu tố mỗi lần", "Keep a consistent cadence and test one change at a time"],
};

export function developmentLabel(state: Pick<PageDevelopment,"mode"|"day"|"phase">, en = false) {
  const title = growthModes[state.mode]?.[en ? 1 : 0] ?? "";
  return state.mode !== "launch" ? title : state.phase === 5 ? (en ? "Launch complete" : "Đã hết 14 ngày")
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
  const linkTest = launch && enough && (elapsed === 10 || elapsed === 12);
  const suggested = launch ? {total:2, engagement:1, links:linkTest ? 1 : 0}
    : mode === "recovery" ? {total:2, engagement:1, links:0}
    : mode === "growth" ? {total:3, engagement:2, links:Math.min(1,baseline.quota)}
    : mode === "traffic" ? {total:baseline.count, engagement:1, links:Math.min(baseline.count-1,Math.max(enough ? 1 : 0,baseline.quota))}
    : mode === "steady" ? {total:3, engagement:1, links:Math.min(1,baseline.quota)}
    : undefined;
  const mix = options.mix ?? suggested;
  const note = options.mix ? (en ? "Custom counts take priority." : "Ưu tiên số bài tự chọn.")
    : launch && phase >= 3 ? (en ? "Test a link on days 10 and 12 with 5+ measured posts and 75% coverage over 30 days." : "Ngày 10 và 12 chỉ thử link nếu 30 ngày qua đã đo ít nhất 5 bài và đạt 75% độ phủ số liệu.") : "";
  const summary = [goal[en ? 1 : 0],note].filter(Boolean).join(". ");
  return {...state, summary, mix};
}

export function developmentCheckpoints(posts: readonly FacebookPost[], now: number): PageDevelopment["checkpoints"] {
  const recent = period(posts,30,now);
  return [24,72].map(hours => {
    const matches = recent.flatMap(p => {
      const delta = (at: string) => Math.abs((Date.parse(at)-published(p))/3600000-hours);
      const best = samples(p.metrics).filter(s=>Date.parse(s.at)<=now && delta(s.at)<=hours/6)
        .sort((a,b)=>delta(a.at)-delta(b.at))[0];
      return best ? [best] : [];
    });
    return {hours,count:matches.length,reactions:median(matches.map(s=>s.reactions)),
      comments:median(matches.map(s=>s.comments)),shares:median(matches.map(s=>s.shares))};
  });
}
