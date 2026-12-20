export type AnalysisFailure = {
  at: number;
  stage: "news" | "plan";
  reason: "timeout" | "format" | "refusal" | "schedule" | "full" | "other";
};

export function isAnalysisFailure(value: unknown): value is AnalysisFailure {
  const item = value as Partial<AnalysisFailure> | null;
  return !!item && Number.isSafeInteger(item.at) && (item.stage === "news" || item.stage === "plan")
    && (item.reason === "timeout" || item.reason === "format" || item.reason === "refusal" || item.reason === "schedule" || item.reason === "full" || item.reason === "other");
}

// Never persist raw provider errors, credentials or Page content.
export function analysisFailure(message: string): AnalysisFailure {
  return {
    at: Date.now(),
    stage: message.includes("tìm tin mới") ? "news" : "plan",
    reason: /đã đủ bài|đã đủ lịch/i.test(message) ? "full" : /không đủ thời gian|lịch vừa thay đổi/i.test(message) ? "schedule" : /từ chối|refusal/i.test(message) ? "refusal" :
      /quá thời gian chờ|timeout/i.test(message) ? "timeout" :
      /định dạng|invalid_json/i.test(message) ? "format" : "other",
  };
}

export function failureText(failure: AnalysisFailure, en: boolean) {
  if(failure.reason==="full" || failure.reason==="schedule") {
    const label=failure.reason==="full"?(en?"Day fully booked":"Ngày đã đủ lịch"):(en?"Review schedule":"Kiểm tra lại lịch");
    return {label,title:label};
  }
  const news = failure.stage === "news";
  if (failure.reason === "refusal") {
    const label = en ? "AI declined" : "AI từ chối";
    return {label, title: label + " · " + (news ? (en ? "News search" : "Tìm tin") : (en ? "Planning" : "Lập kế hoạch"))};
  }
  const label = en ? (news ? "News search failed" : "Analysis failed") : (news ? "Lỗi tìm tin" : "Lỗi phân tích");
  const reason = failure.reason === "timeout" ? (en ? "Timed out" : "Quá thời gian chờ") :
    failure.reason === "format" ? (en ? "Invalid response format" : "Phản hồi không đúng định dạng") : "";
  return {label, title: [label, reason].filter(Boolean).join(" · ")};
}
