import { lowSpecPollMs } from "../../lib/lowSpecClient.js";
import { MOTION_TEXT_ABORT, MOTION_TEXT_ABORTERROR, MOTION_TEXT_ABORTED, MOTION_TEXT_REQUEST_FAILED, MOTION_TEXT_APPLICATION_JSON, MOTION_TEXT_POST, MOTION_TEMPLATE_SYMBOL_11, MOTION_TEXT_0, MOTION_TEMPLATE_SYMBOL_10, MOTION_TEMPLATE_SYMBOL_3 } from "../../constants/runtime/textValues.js";
import _ from "lodash";
import { stringifyJson } from "../../lib/jsonStringify.js";
import { MOTION_JOB_POLLING as POLL } from "./jobPolling.js";
import { readBlobAsDataUrl } from "../../lib/fileUtils.js";
import { formatMediaFileSize } from "../../lib/mediaFormat.js";

export const motionRequest = async <T = any>(url: string, body?: unknown, method?: string, signal?: AbortSignal): Promise<T> => {
  const init: RequestInit = body === undefined && !method ? { signal } : { method: method || MOTION_TEXT_POST, headers: { "Content-Type": MOTION_TEXT_APPLICATION_JSON }, body: body === undefined ? undefined : stringifyJson(body), signal };
  const response = await fetch(url, init);
  const data = await response.json().catch((error) => {
    if (response.ok) throw error;
    return {};
  });
  if (!response.ok || data?.success === false) throw Object.assign(new Error(_.toString(data?.error) || response.statusText || MOTION_TEXT_REQUEST_FAILED), { status: response.status });
  return data as T;
};

const waitForMotionPoll = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      reject(new DOMException(MOTION_TEXT_ABORTED, MOTION_TEXT_ABORTERROR));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener(MOTION_TEXT_ABORT, stop);
      resolve();
    }, ms);
    if (signal?.aborted) stop();
    else signal?.addEventListener(MOTION_TEXT_ABORT, stop, { once: true });
  });

export const pollMotionJob = async <T extends { id: string; status: string; result?: unknown; resultRev?: string; resultSame?: boolean }>(statusUrl: string, onUpdate: (job: T) => void, isDone: (job: T) => boolean, signal?: AbortSignal, intervalMs = 1000, onReconnect?: () => void): Promise<T> => {
  let failures = 0;
  let last: T | undefined;
  for (;;) {
    if (signal?.aborted) throw new DOMException(MOTION_TEXT_ABORTED, MOTION_TEXT_ABORTERROR);
    let data: { job: T };
    try {
      const timeout = AbortSignal.timeout(POLL.REQUEST_TIMEOUT_MS);
      const url = last?.resultRev && last.result !== undefined ? `${statusUrl}${POLL.REV_QUERY}${encodeURIComponent(last.resultRev)}` : statusUrl;
      data = await motionRequest<{ job: T }>(url, undefined, undefined, signal ? AbortSignal.any([signal, timeout]) : timeout);
      if (!data?.job || typeof data.job.id !== "string" || typeof data.job.status !== "string") throw new Error(POLL.INVALID_RESPONSE);
      if (data.job.resultSame && last) data.job.result = last.result;
      last = data.job;
      failures = 0;
    } catch (error) {
      if (signal?.aborted) throw new DOMException(MOTION_TEXT_ABORTED, MOTION_TEXT_ABORTERROR);
      const status = (error as { status?: number })?.status;
      if (status !== undefined && status < POLL.SERVER_ERROR_STATUS && !POLL.RETRY_HTTP_STATUSES.includes(status)) throw error;
      if (!failures) onReconnect?.();
      failures++;
      await waitForMotionPoll(Math.min(POLL.MAX_RETRY_INTERVAL_MS, POLL.RETRY_INTERVAL_MS * failures), signal);
      continue;
    }
    onUpdate(data.job);
    if (isDone(data.job)) return data.job;
    await waitForMotionPoll(lowSpecPollMs(intervalMs), signal);
  }
};

export const formatSeconds = (s?: number): string => {
  const v = Math.max(0, Math.round(_.toNumber(s) || 0));
  const h = Math.floor(v / 3600),
    m = Math.floor((v % 3600) / 60),
    sec = v % 60;
  return h ? MOTION_TEMPLATE_SYMBOL_10(`${h}`, `${String(m).padStart(2, MOTION_TEXT_0)}`, `${String(sec).padStart(2, MOTION_TEXT_0)}`) : MOTION_TEMPLATE_SYMBOL_11(`${m}`, `${String(sec).padStart(2, MOTION_TEXT_0)}`);
};

export const formatBytes = formatMediaFileSize;

export const readFileBase64 = readBlobAsDataUrl;

export const motionJobStatusUrl = (prefix: string, id: string): string => `${prefix}${encodeURIComponent(id)}`;

export const formatMotionProgress = (progress = 0, minimum = 0): string => MOTION_TEMPLATE_SYMBOL_3(String(Math.min(100, Math.max(minimum, Math.round(progress * 100)))));
