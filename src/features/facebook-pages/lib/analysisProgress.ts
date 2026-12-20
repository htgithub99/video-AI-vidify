import type { FacebookAiMarketingPlanStatusResult as Status } from "../../../types/facebookVia.js";

export function progressText(status: Status | undefined, en: boolean, now: number) {
  const start = Date.parse(status?.startedAt ?? "");
  const seconds = Number.isFinite(start) ? Math.max(0, Math.floor((now - start) / 1000)) : 0;
  const pad = (n: number) => String(n).padStart(2, "0");
  const elapsed = pad(Math.floor(seconds / 60)) + ":" + pad(seconds % 60);
  const progress = status?.progress;
  const label = progress?.stage === "news" ? (en ? "Finding news" : "Đang tìm tin mới") + " (1/2)"
    : progress?.stage === "plan" ? (en ? "Planning" : "Đang lập kế hoạch") + " (" + progress.total + "/" + progress.total + ")"
    : progress?.stage === "saving" ? (en ? "Saving" : "Đang lưu kế hoạch")
    : progress?.stage === "preparing" ? (en ? "Preparing" : "Đang chuẩn bị")
    : (en ? "Analyzing" : "Đang phân tích");
  return label + " · " + elapsed;
}

// Only a confirmed server response can end a pending request. A failed poll is
// not evidence of completion. Allow time for the POST to register on the server.
export function watchAnalysis(
  runId: string,
  read: (signal: AbortSignal) => Promise<Status>,
  update: (status: Status) => void,
  finish: (status: Status) => void,
  interval = 3000,
) {
  let stopped = false;
  let idle = 0;
  let timer: ReturnType<typeof setTimeout>;
  let pending: AbortController | undefined;
  const poll = async () => {
    pending = new AbortController();
    const timeout = setTimeout(() => pending?.abort(), 8000);
    try {
      const status = await read(pending.signal);
      if (stopped) return;
      if (status.analyzing && status.runId === runId) {
        idle = 0;
        update(status);
      } else if (++idle >= 2) {
        finish(status);
        return;
      }
    } catch {
      idle = 0;
    } finally {
      clearTimeout(timeout);
    }
    if (!stopped) timer = setTimeout(poll, interval);
  };
  timer = setTimeout(poll, interval);
  return () => {
    stopped = true;
    clearTimeout(timer);
    pending?.abort();
  };
}
