export type AnalysisFailure = {
  at: number;
  stage: "news" | "plan";
  reason: "timeout" | "format" | "other";
};

export function isAnalysisFailure(value: unknown): value is AnalysisFailure {
  const item = value as Partial<AnalysisFailure> | null;
  return !!item && Number.isSafeInteger(item.at) && (item.stage === "news" || item.stage === "plan")
    && (item.reason === "timeout" || item.reason === "format" || item.reason === "other");
}

// Never persist raw provider errors, credentials or Page content.
export function analysisFailure(message: string): AnalysisFailure {
  return {
    at: Date.now(),
    stage: message.includes("tìm tin mới") ? "news" : "plan",
    reason: /quá thời gian chờ|timeout/i.test(message) ? "timeout" :
      /định dạng|invalid_json/i.test(message) ? "format" : "other",
  };
}

export function failureText(failure: AnalysisFailure, en: boolean) {
  const news = failure.stage === "news";
  const label = en ? (news ? "News search failed" : "Analysis failed") : (news ? "Lỗi tìm tin" : "Lỗi phân tích");
  const reason = failure.reason === "timeout" ? (en ? "Timed out" : "Quá thời gian chờ") :
    failure.reason === "format" ? (en ? "Invalid response format" : "Phản hồi không đúng định dạng") : "";
  return {label, title: [label, reason].filter(Boolean).join(" · ")};
}
