import path from "path";
import { closeChatBrowserIfIdle, closeChatPlanningRoomsForProject, closeChatPlanningRoom, beginChatPlanningRun, resumeChatPlanningResponse, getChatPlanningRoom, prepareChatPlanningRoom, generatePlanningWithChatUi, reloadChatPlanningRoom, probeChatPlanningRoomReady } from "../services/chatUiPlanningService.js";
import { AiPlanningFallbackProvider, AiPlanningExecutionMode, AiPlanningChatModel } from "../../types.js";
import _ from "lodash";
import { MotionAiRoomPool } from "./aiRoomPool.js";
import { type MotionAiExecution, type MotionAiLog } from "../../types/studio.js";
import { MotionAiWorkerPool } from "./aiWorkerPool.js";
import * as MR from "../../constants/runtime/textValues.js";
import { MOTION_TEXT_AI_KHONG_TRA_VE_JSON_HOP_LE, MOTION_TEXT_SYMBOL_51, MOTION_TEXT_SYMBOL_36, MOTION_TEXT_SYMBOL_50, MOTION_TEXT_SYMBOL_35, MOTION_TEXT_SYMBOL_47, MOTION_TEXT_SYMBOL_49, MOTION_TEXT_ARTIFACTTYPE, MOTION_TEXT_APPLICATION_JSON, MOTION_TEXT_BASE64, MOTION_TEXT_USER, MOTION_TEXT_GOI_AI_QUA_API, MOTION_TEMPLATE_PHONG_CHAT_LOI, MOTION_TEMPLATE_PHONG_CHAT_AI_KHONG_TRA_KET_QUA_SAU, MOTION_TEXT_ABORT, MOTION_TEXT_ROOMPAGE, MOTION_TEXT_PHONG_CHAT_DA_TRA_JSON_DAY_DU_NHUNG, MOTION_TEMPLATE_AI_TRA_LOI_KHONG_PHAI_JSON, MOTION_TEXT_KHONG, MOTION_TEXT_CO, MOTION_TEMPLATE_CHAN_DOAN_PHONG_CHAT_PHAN_HOI_KY_TU, MOTION_TEXT_DIAGNOSTICS, MOTION_TEXT_SYMBOL_13, MOTION_TEXT_ROLE_ALERT, MOTION_TEXT_BUTTON_ARIA_LABEL_GUI_I, MOTION_TEXT_BUTTON_ARIA_LABEL_SEND_I, MOTION_TEXT_BUTTON_ARIA_LABEL_STOP_I, MOTION_TEXT_CONTENTEDITABLE_TRUE, MOTION_TEXT_RICH_TEXTAREA, MOTION_TEXT_MARKDOWN, MOTION_TEXT_MODEL_RESPONSE_TEXT, MOTION_TEXT_ID_MODEL_RESPONSE_MESSAGE_CONTENT, MOTION_TEXT_USER_QUERY, MOTION_TEXT_MESSAGE_CONTENT, MOTION_TEXT_MODEL_RESPONSE, MOTION_TEXT_UTF8, MOTION_TEMPLATE_DOM_TXT, MOTION_TEMPLATE_PNG, MOTION_TEXT_AI_DEBUG, MOTION_TEXT_FUNCTION, MOTION_TEMPLATE_JSON, MOTION_TEMPLATE_GUI_YEU_CAU_TOI_PHONG_CHAT_AI_CAU, MOTION_TEMPLATE_MANDATORY_OUTPUT_RETURN_EXACTLY_ONE_VALID_JSON_OBJECT, MOTION_TEMPLATE_ARTIFACTTYPE_REQUESTID, MOTION_TEMPLATE_SYMBOL_5 } from "../../constants/runtime/textValues.js";
import { cancelGlobalBrowserCleanup, retainGlobalBrowser } from "../services/imageGeneratorService.js";
import { AsyncLocalStorage } from "async_hooks";
import { MOTION_STORY_CONFIG } from "../../constants/studioConfig.js";
import { randomUUID } from "crypto";
import { MOTION_EDITORIAL } from "../../constants/aiEditorial.js";
import { MOTION_AI_RECOVERY as AIR } from "../../constants/aiRecovery.js";
import { exhaustedMotionRoom, isChatAttachmentError, uncertainChatSubmission, isFinalChatResponseError, isMotionContentResponseError, type ChatPlanningSubmission } from "../services/chatSubmissionRecovery.js";
import { MOTION_PRODUCTION } from "../../constants/jobPersistence.js";
import { CHROME_BACKUP, CHAT_ROOM_RECOVERY } from "../../constants/chromeBackup.js";
import { MOTION_CAPTCHA } from "../../constants/captcha.js";
import { stringifyJson } from "../../lib/jsonStringify.js";
import { MOTION_AI_FALLBACK, MOTION_AI_ROLE, MOTION_LIGHT_ARTIFACTS } from "../../constants/aiFallback.js";
import { getLogsDirectory } from "../utils/paths.js";
import fs from "fs";
import { aiFallbackChain, aiOutageMs } from "../services/chromeBackupService.js";
import * as RT_MAINTENANCE from "../../constants/runtime/maintenance.js";
import { GEMINI_MODEL_ENCODING, parseGeminiChatModel } from "../../constants/geminiChatModels.js";
import { CINEMATIC_CHAT_PLANNING_CONFIG, CINEMATIC_CHAT_MODEL_OPTIONS } from "../../constants/index.js";
import { DEEPSEEK_CHAT_CONFIG, DEEPSEEK_CHAT_MODES } from "../../constants/deepseekChat.js";
import { isDeepSeekAccountUnavailable } from "../services/deepseekAccountService.js";
import { quoteBareJsonKeys } from "../../lib/jsonKeys.js";
import { MOTION_PATTERNS as MP } from "../../constants/textPatterns.js";
import { parseAiJson } from "../../lib/aiJson.js";
import { AiTaskCapability } from "../services/taskRouterService.js";
import { generateContentWithRetry } from "../services/geminiService.js";
import { CHAT_UI_AUTOMATION_MESSAGES } from "../../constants/messages.js";
import { RUNTIME_TEXT as RT_SERVER } from "../../constants/runtime/server.js";
import * as COMMON_RUNTIME from "../../constants/sourceText.js";
import { SOURCE_TEXT_DOMCONTENTLOADED } from "../../constants/sourceText.js";
import { CAPTCHA_ALERT } from "../../constants/captchaAlert.js";
import { reportCaptchaAlert } from "../services/captchaAlertService.js";
import { CHAT_PLANNING_RUNTIME as C } from "../../constants/chatPlanningRuntime.js";
import { MOTION_CAPTCHA_PROBE } from "../../constants/captchaProbe.js";
import { closeMotionJsonContainers } from "../../lib/jsonRecovery.js";
import { STUDIO_RUNTIME as XRT } from "../../constants/studioRuntime.js";
import { AI_AVAILABILITY } from "../../constants/aiAvailability.js";
import { setTimeout as delay } from "node:timers/promises";
import { parseClaudeChatModel } from "../../constants/claudeChatModels.js";
import { aiLoadPriority, acquireAiLoadSlot } from "../services/aiLoadGate.js";
import { motionContentWorkerIds, motionLightWorkerIds, motionPlanWorkerIds, motionSceneWorkerIds } from "../../lib/aiWorkers.js";
import { MotionProviderRecovery, waitMotionProviderReady } from "./aiProviderRecovery.js";
import { waitForMotionBrowser, MotionBrowserLifecycle } from "../../lib/browserLifecycle.js";
import { CHAT_BRIDGE } from "../../constants/chatBridge.js";
import { isChatBridgeEnabled } from "../services/chatBridgeService.js";
import { motionPromptBudget, motionPromptMeasurement, motionPromptEditorialContext } from "../../lib/aiPrompt.js";
import { MOTION_PROMPT as PROMPT } from "../../constants/aiPrompt.js";
import { sharedChromeTasks } from "../services/chromeTaskCoordinator.js";

export const extractJson = (raw: string): any => {
  const text = _.trim(_.toString(raw)).replace(MP.JSON_FENCE_START, MR.MOTION_TEXT_EMPTY).replace(MP.JSON_FENCE_END, MR.MOTION_TEXT_EMPTY);
  try {
    return parseAiJson(text);
  } catch {
    const a = text.indexOf(MOTION_TEXT_SYMBOL_35),
      b = text.lastIndexOf(MOTION_TEXT_SYMBOL_36);
    if (a >= 0 && b > a) {
      try {
        return parseAiJson(text.slice(a, b + 1));
      } catch {}
    }
    const starts = _.filter(_.range(text.length), (i) => text.startsWith(MOTION_TEXT_ARTIFACTTYPE, i));
    for (const start of _.reverse(starts.length ? starts : a >= 0 ? [a] : [])) {
      const repaired = closeJson(text.slice(start));
      if (repaired == null) continue;
      try {
        return parseAiJson(repaired);
      } catch {}
    }
    if (a >= 0 && b > a) {
      try {
        return parseAiJson(quoteBareJsonKeys(text.slice(a, b + 1)));
      } catch {}
    }
    throw new Error(MOTION_TEXT_AI_KHONG_TRA_VE_JSON_HOP_LE);
  }
};

const closeJson = (raw: string): string | null => {
  const stack: string[] = [];
  let out: string = MR.MOTION_TEXT_EMPTY;
  let inString = false,
    escaped = false,
    end = -1;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === MOTION_TEXT_SYMBOL_49) escaped = true;
      else if (ch === MOTION_TEXT_SYMBOL_47) inString = false;
      continue;
    }
    if (ch === MOTION_TEXT_SYMBOL_47) {
      inString = true;
      out += ch;
    } else if (ch === MOTION_TEXT_SYMBOL_35 || ch === MOTION_TEXT_SYMBOL_50) {
      stack.push(ch === MOTION_TEXT_SYMBOL_35 ? MOTION_TEXT_SYMBOL_36 : MOTION_TEXT_SYMBOL_51);
      out += ch;
    } else if (ch === MOTION_TEXT_SYMBOL_36 || ch === MOTION_TEXT_SYMBOL_51) {
      out = out.replace(/,\s*$/u, MR.MOTION_TEXT_EMPTY);
      if (stack.at(-1) === ch) {
        stack.pop();
      } else if (stack.includes(ch)) {
        while (stack.length && stack.at(-1) !== ch) out += stack.pop();
        stack.pop();
      } else {
        return null;
      }
      out += ch;
      if (!stack.length) {
        end = out.length - 1;
        break;
      }
    } else {
      out += ch;
    }
  }
  if (end >= 0) return out.slice(0, end + 1);
  if (!stack.length) return null;
  if (inString) {
    if (escaped) out += MOTION_TEXT_SYMBOL_49;
    out += MOTION_TEXT_SYMBOL_47;
  }
  return out.replace(MP.JSON_TRAILING_SEPARATOR, MR.MOTION_TEXT_EMPTY) + stack.reverse().join(MR.MOTION_TEXT_EMPTY);
};

const pickEnum = <T extends string>(values: readonly T[], v: unknown, fallback: T): T => (_.includes(values, v) ? (v as T) : fallback);

export const writeMotionAiDebug = async (requestId: string, data: Record<string, unknown>): Promise<void> => {
  try {
    const dir = path.join(getLogsDirectory(), MOTION_TEXT_AI_DEBUG);
    await fs.promises.mkdir(dir, { recursive: true });
    const filename = String(requestId).replace(/[<>:"/\\|?*]/g, COMMON_RUNTIME.SOURCE_TEXT_SYMBOL_25);
    await fs.promises.writeFile(path.join(dir, MOTION_TEMPLATE_JSON(filename)), stringifyJson({ at: new Date().toISOString(), requestId, ...data }, null, 2), MOTION_TEXT_UTF8);
  } catch {}
};

const probeRoomPage = async (page: any, requestId: string): Promise<Record<string, unknown> | undefined> => {
  if (!page || typeof page.evaluate !== MOTION_TEXT_FUNCTION || page.isClosed?.()) return undefined;
  try {
    const dir = path.join(getLogsDirectory(), MOTION_TEXT_AI_DEBUG);
    await fs.promises.mkdir(dir, { recursive: true });
    await page.screenshot({ path: path.join(dir, MOTION_TEMPLATE_PNG(String(requestId))), timeout: 15000 }).catch(_.noop);
    const html = await page.content().catch(() => MR.MOTION_TEXT_EMPTY);
    if (html) await fs.promises.writeFile(path.join(dir, MOTION_TEMPLATE_DOM_TXT(String(requestId))), html, MOTION_TEXT_UTF8).catch(_.noop);
    const dom = await page
      .evaluate(
        (motionBrowserTexts) => {
          const sels = [
            motionBrowserTexts.MOTION_TEXT_MODEL_RESPONSE,
            motionBrowserTexts.MOTION_TEXT_MESSAGE_CONTENT,
            motionBrowserTexts.MOTION_TEXT_USER_QUERY,
            motionBrowserTexts.MOTION_TEXT_ID_MODEL_RESPONSE_MESSAGE_CONTENT,
            motionBrowserTexts.MOTION_TEXT_MODEL_RESPONSE_TEXT,
            motionBrowserTexts.MOTION_TEXT_MARKDOWN,
            motionBrowserTexts.MOTION_TEXT_RICH_TEXTAREA,
            motionBrowserTexts.MOTION_TEXT_CONTENTEDITABLE_TRUE,
            motionBrowserTexts.MOTION_TEXT_BUTTON_ARIA_LABEL_STOP_I,
            motionBrowserTexts.MOTION_TEXT_BUTTON_ARIA_LABEL_SEND_I,
            motionBrowserTexts.MOTION_TEXT_BUTTON_ARIA_LABEL_GUI_I,
            motionBrowserTexts.MOTION_TEXT_ROLE_ALERT,
          ];
          const counts: Record<string, number> = {};
          sels.forEach((s) => {
            try {
              counts[s] = document.querySelectorAll(s).length;
            } catch {
              counts[s] = -1;
            }
          });
          const body = (document.body?.innerText || motionBrowserTexts.MOTION_TEXT_EMPTY).replace(new RegExp(motionBrowserTexts.WHITESPACE_SOURCE, motionBrowserTexts.WHITESPACE_FLAGS), motionBrowserTexts.MOTION_TEXT_SYMBOL_13);
          return { url: location.href, title: document.title, counts, textTail: body.slice(-1500), textHead: body.slice(0, 600) };
        },
        {
          MOTION_TEXT_EMPTY: MR.MOTION_TEXT_EMPTY,
          MOTION_TEXT_MODEL_RESPONSE,
          MOTION_TEXT_MESSAGE_CONTENT,
          MOTION_TEXT_USER_QUERY,
          MOTION_TEXT_ID_MODEL_RESPONSE_MESSAGE_CONTENT,
          MOTION_TEXT_MODEL_RESPONSE_TEXT,
          MOTION_TEXT_MARKDOWN,
          MOTION_TEXT_RICH_TEXTAREA,
          MOTION_TEXT_CONTENTEDITABLE_TRUE,
          MOTION_TEXT_BUTTON_ARIA_LABEL_STOP_I,
          MOTION_TEXT_BUTTON_ARIA_LABEL_SEND_I,
          MOTION_TEXT_BUTTON_ARIA_LABEL_GUI_I,
          MOTION_TEXT_ROLE_ALERT,
          MOTION_TEXT_SYMBOL_13,
          WHITESPACE_SOURCE: MP.WHITESPACE_GLOBAL.source,
          WHITESPACE_FLAGS: MP.WHITESPACE_GLOBAL.flags,
        },
      )
      .catch((e: any) => ({ error: _.toString(e?.message) }));
    return dom;
  } catch (e: any) {
    return { error: _.toString(e?.message) };
  }
};

const escapeStrayQuotes = (text: string): string => {
  let out: string = MR.MOTION_TEXT_EMPTY;
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString && c === MR.MOTION_TEXT_SYMBOL_49) {
      out += c + (text[i + 1] ?? MR.MOTION_TEXT_EMPTY);
      i++;
      continue;
    }
    if (c !== MR.MOTION_TEXT_SYMBOL_47) {
      out += c;
      continue;
    }
    if (!inString) {
      inString = true;
      out += c;
      continue;
    }
    const rest = text.slice(i + 1);
    const closes = MP.JSON_QUOTE_END.test(rest);
    if (closes) inString = false;
    out += closes ? c : MR.MOTION_TEXT_SYMBOL_53;
  }
  return out;
};

const salvageRoomJson = (text: string | undefined, artifactType: string, requestId: string, responseSchema?: string, diag?: { responseCount?: number; initialCount?: number; busy?: boolean }): any => {
  if (!text || text.length < 20) return undefined;
  const parsed = salvageOnce(text, artifactType, requestId, responseSchema, diag);
  const closed = closeMotionJsonContainers(text);
  return parsed ?? (closed && salvageOnce(closed, artifactType, requestId, responseSchema, diag)) ?? salvageOnce(escapeStrayQuotes(text), artifactType, requestId, responseSchema, diag);
};

const salvageOnce = (text: string, artifactType: string, requestId: string, _responseSchema?: string, diag?: { responseCount?: number; initialCount?: number; busy?: boolean }): any => {
  try {
    const parsed = extractJson(text);
    if (!_.isPlainObject(parsed)) return undefined;
    const kind = _.toString(parsed.artifactType);
    if (kind === artifactType && parsed.requestId === requestId) {
      return _.keys(parsed).length >= 3 ? parsed : undefined;
    }
    if (kind || parsed.requestId) return undefined;
    const isFreshCompletedTurn = (diag?.responseCount ?? 0) > (diag?.initialCount ?? 0) && !diag?.busy;
    if (!isFreshCompletedTurn) return undefined;
    return undefined;
  } catch {
    return undefined;
  }
};

const extractMotionRoomJson = (text: string): any => {
  try {
    return extractJson(text);
  } catch (cause) {
    throw Object.assign(new Error(CINEMATIC_CHAT_PLANNING_CONFIG.INVALID_JSON_RESPONSE_ERROR, { cause }), { diagnostics: { lastCandidate: text, candidateChars: text.length } });
  }
};

export interface MotionAiImage {
  name: string;
  mimeType: string;
  path: string;
}

interface MotionAiRun {
  projectId: string;
  workerId: string;
  lastWorkerId?: string;
  signal: AbortSignal;
  rooms: Map<string, AiPlanningFallbackProvider>;
  contextRooms: Set<string>;
  pending: Set<Promise<unknown>>;
  counts: Record<string, number>;
  workers: Map<string, MotionAiWorkerPool>;
  scenePreparations: Map<string, Promise<void>>;
  roomRecoveries: Map<string, number>;
  roomRefreshes: Set<string>;
  roomGenerations: Map<string, number>;
  browserGenerations: Map<string, number>;
  roomTurns?: Map<string, number>;
  bibles?: Map<string, string>;
  halt: { error?: Error };
  editorial?: { context: string; route?: MotionAiExecution };
  ledgers?: Map<string, Promise<string>>;
  workerMode?: boolean;
}

export interface MotionEditorialSession {
  id: string;
  revision: string;
  context: string;
  worker?: boolean;
}

interface RetainedEditorialSession {
  revision: string;
  projectId: string;
  controller: AbortController;
  gate: MotionAiWorkerPool;
  run?: MotionAiRun;
  timer?: ReturnType<typeof setTimeout>;
  active: Set<Promise<void>>;
}

const editorialSessions = new Map<string, RetainedEditorialSession>();

const motionRooms = new MotionAiRoomPool((identity) => closeChatPlanningRoom({ ...identity, provider: identity.provider as AiPlanningFallbackProvider }, true));

const closeMotionAiRun = async (run: MotionAiRun): Promise<void> => {
  await motionRooms.closeProject(run.projectId);
  await Promise.allSettled(_.map(_.values(AiPlanningFallbackProvider), (provider) => closeChatPlanningRoomsForProject({ provider, projectId: run.projectId }, false)));
  run.rooms.clear();
  run.contextRooms.clear();
  run.scenePreparations.clear();
};

export const releaseMotionEditorialSession = async (id: string): Promise<void> => {
  const session = editorialSessions.get(id);
  if (!session) return;
  editorialSessions.delete(id);
  clearTimeout(session.timer);
  session.controller.abort(new Error(MR.MOTION_TEXT_CANCELLED));
  await Promise.allSettled([...session.active]);
  const slot = await session.gate.acquire();
  try {
    if (session.run) await closeMotionAiRun(session.run);
  } finally {
    slot.release();
  }
};

const motionAiRunStore = new AsyncLocalStorage<MotionAiRun>();

const motionBrowserLifecycle = new MotionBrowserLifecycle();

let releaseMotionBrowser: (() => void) | undefined;

export const closeMotionStandaloneBrowser = async (): Promise<boolean> => {
  const sessions = [...editorialSessions.entries()];
  if (sessions.some(([, session]) => session.active.size)) return false;
  for (const [id] of sessions) await releaseMotionEditorialSession(id);
  releaseMotionBrowser?.();
  releaseMotionBrowser = undefined;
  return closeChatBrowserIfIdle();
};

const settleOrStuck = <T>(task: Promise<T>, signal: AbortSignal, onStuck: () => Promise<unknown>): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onAbort = () => {
      timer = setTimeout(() => {
        void Promise.race([onStuck(), delay(AIR.STUCK_CLOSE_MS)]).catch(_.noop);
        reject(new Error(CINEMATIC_CHAT_PLANNING_CONFIG.UI_READ_TIMEOUT_ERROR));
      }, AIR.STUCK_GRACE_MS);
    };
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener(MR.MOTION_TEXT_ABORT, onAbort);
    };
    if (signal.aborted) onAbort();
    else signal.addEventListener(MR.MOTION_TEXT_ABORT, onAbort, { once: true });
    task.then(
      (value) => {
        done();
        resolve(value);
      },
      (error) => {
        done();
        reject(error);
      },
    );
  });

const closeMotionAiRoom = async (run: MotionAiRun, workerId: string): Promise<void> => {
  run.bibles?.delete(workerId);
  run.roomTurns?.delete(workerId);
  const provider = run.rooms.get(workerId);
  if (!provider) return;
  await motionRooms.close({ provider, projectId: run.projectId, workerId });
};

const idleRoomTimers = new Map<string, ReturnType<typeof setTimeout>>();

const busyRoomCounts = new Map<string, number>();

const holdMotionRoom = (run: MotionAiRun, workerId: string): void => {
  const key = MOTION_STORY_CONFIG.ROOM_IDLE_KEY(run.projectId, workerId);
  clearTimeout(idleRoomTimers.get(key));
  idleRoomTimers.delete(key);
  busyRoomCounts.set(key, (busyRoomCounts.get(key) || 0) + 1);
};

const closeMotionRoomWhenIdle = (run: MotionAiRun, workerId: string, delayMs: number, log?: MotionAiLog): void => {
  const key = MOTION_STORY_CONFIG.ROOM_IDLE_KEY(run.projectId, workerId);
  const left = (busyRoomCounts.get(key) || 1) - 1;
  if (left > 0) {
    busyRoomCounts.set(key, left);
    return;
  }
  busyRoomCounts.delete(key);
  clearTimeout(idleRoomTimers.get(key));
  const timer = setTimeout(() => {
    idleRoomTimers.delete(key);
    if (busyRoomCounts.has(key) || !run.rooms.has(workerId)) return;
    void closeMotionAiRoom(run, workerId)
      .then(() => log?.(MOTION_STORY_CONFIG.ROOM_IDLE_CLOSED(AIR.TAB_LABELS[workerId] || workerId)))
      .catch(_.noop);
  }, delayMs);
  timer.unref?.();
  idleRoomTimers.set(key, timer);
};

const acquireMotionAiRoom = async (run: MotionAiRun, workerId: string, provider: AiPlanningFallbackProvider, signal?: AbortSignal): Promise<() => void> => {
  const release = await motionRooms.acquire(
    { provider, projectId: run.projectId, workerId },
    () => {
      run.rooms.delete(workerId);
      run.contextRooms.delete(workerId);
      run.roomRefreshes.delete(workerId);
      run.roomRecoveries.delete(workerId);
      run.roomTurns?.delete(workerId);
    },
    signal,
  );
  run.rooms.set(workerId, provider);
  return release;
};

export const runInMotionAiSession = async <T>(runId: string, fn: () => Promise<T>, log?: MotionAiLog, _keepBrowser = false, signal?: AbortSignal, editorial?: MotionEditorialSession): Promise<T> => {
  let retained: RetainedEditorialSession | undefined;
  let unlock: (() => void) | undefined;
  try {
    if (editorial) {
      while (editorialSessions.has(editorial.id) && editorialSessions.get(editorial.id)!.revision !== editorial.revision) await releaseMotionEditorialSession(editorial.id);
      retained = editorialSessions.get(editorial.id);
      if (!retained) {
        retained = { revision: editorial.revision, projectId: MOTION_EDITORIAL.ID_PREFIX + editorial.id + MR.MOTION_TEXT_SYMBOL_30 + randomUUID(), controller: new AbortController(), gate: new MotionAiWorkerPool([MOTION_STORY_CONFIG.WORKER_IDS[0]]), active: new Set() };
        editorialSessions.set(editorial.id, retained);
      }
      clearTimeout(retained.timer);
      if (!editorial.worker) unlock = (await retained.gate.acquire(AbortSignal.any(_.compact([signal, retained.controller.signal])))).release;
      retained.controller.signal.throwIfAborted();
      signal?.throwIfAborted();
    }
  } catch (error) {
    unlock?.();
    throw error;
  }
  const projectId = retained?.projectId || MR.MOTION_TEMPLATE_SYMBOL_287(MOTION_STORY_CONFIG.PROJECT_ID_PREFIX, runId);
  const planningRun = beginChatPlanningRun(projectId, Date.now(), runId);
  const shared: MotionAiRun = retained?.run || {
    projectId,
    workerId: MOTION_STORY_CONFIG.WORKER_IDS[0],
    signal: retained?.controller.signal || planningRun.signal,
    rooms: new Map(),
    contextRooms: new Set(),
    pending: new Set(),
    counts: {},
    workers: new Map(),
    scenePreparations: new Map(),
    roomRecoveries: new Map(),
    roomRefreshes: new Set(),
    roomGenerations: new Map(),
    browserGenerations: new Map(),
    halt: {},
  };
  if (editorial && retained) {
    shared.editorial ||= { context: editorial.context };
    if (!editorial.worker) shared.editorial.context = editorial.context;
    retained.run = shared;
  }
  const run: MotionAiRun = { ...shared, signal: AbortSignal.any(_.compact([planningRun.signal, signal, retained?.controller.signal])), pending: new Set(), workerMode: editorial?.worker };
  let finish!: () => void;
  const done = new Promise<void>((resolve) => (finish = resolve));
  retained?.active.add(done);
  let result: T;
  let failed = false;
  let failure: unknown;
  try {
    result = await motionAiRunStore.run(run, fn);
  } catch (error) {
    failed = true;
    failure = error;
  }
  try {
    while (run.pending.size) await Promise.allSettled([...run.pending]);
    planningRun.complete();
    if (!_.isEmpty(run.counts)) log?.(MOTION_STORY_CONFIG.REQUEST_COUNT_LOG(run.counts));
    if (!retained) {
      await closeMotionAiRun(run);
    }
    cancelGlobalBrowserCleanup();
  } catch (error) {
    failed = true;
    failure = error;
  } finally {
    retained?.active.delete(done);
    finish();
    unlock?.();
    if (editorial && retained && editorialSessions.get(editorial.id) === retained && !retained.active.size) {
      retained.timer = setTimeout(() => void releaseMotionEditorialSession(editorial.id).catch(_.noop), run.halt.error || retained.controller.signal.aborted ? 0 : MOTION_EDITORIAL.IDLE_MS);
      retained.timer.unref();
    }
  }
  if (run.halt.error) throw run.halt.error;
  if (failed) throw failure;
  return result;
};

const blockedRoomProviders = new Map<string, number>();

const unavailableRoomProviders = new Map<string, { error: Error; until: number }>();

const unavailableRoomProvider = (provider: string) => {
  const state = unavailableRoomProviders.get(provider);
  if (state && state.until > Date.now()) return state;
  unavailableRoomProviders.delete(provider);
  return undefined;
};

const blockedRoomModels = new Map<string, number>();

const providerRecoveries = new MotionProviderRecovery();

const providerGates = new Map<string, MotionAiWorkerPool>();

const acquireProviderGate = async (provider: string, signal?: AbortSignal, role?: MotionAiExecution["role"], multiSceneRooms?: boolean, multiRoom?: boolean): Promise<() => void> => {
  const drawing = role === MOTION_AI_ROLE.DRAW;
  const planning = role === MOTION_AI_ROLE.PLAN;
  const lightWork = role === MOTION_AI_ROLE.LIGHT;
  const workerIds = drawing ? motionSceneWorkerIds({ multiSceneRooms }) : planning ? motionPlanWorkerIds({ multiRoom }) : lightWork ? motionLightWorkerIds({ multiRoom }) : motionContentWorkerIds({ multiRoom });
  const limit = drawing || planning || lightWork ? workerIds.length : MOTION_STORY_CONFIG.PROVIDER_PARALLEL[provider];
  if (!limit) return _.noop;
  const gateIds = drawing || planning || lightWork ? workerIds : MOTION_STORY_CONFIG.WORKER_IDS;
  const key = drawing ? `${MOTION_EDITORIAL.SCENES}${limit}:${provider}` : planning || lightWork ? MOTION_STORY_CONFIG.ROOM_IDLE_KEY(`${role}${limit}`, provider) : provider;
  const gate = providerGates.get(key) || new MotionAiWorkerPool(gateIds.slice(0, limit));
  providerGates.set(key, gate);
  return (await gate.acquire(signal)).release;
};

const limitStrikes = new Map<string, number>();

const sendSlots = new Map<string, number>();

const staggerMotionSend = async (provider: string, signal: AbortSignal): Promise<void> => {
  const now = Date.now();
  const at = Math.max(now, sendSlots.get(provider) || 0);
  sendSlots.set(provider, at + AIR.SEND_STAGGER_MS);
  if (at > now) await motionServiceDelay(at - now, signal);
};

const motionLimitBlockUntil = (provider: string): number => {
  const strikes = (limitStrikes.get(provider) || 0) + 1;
  limitStrikes.set(provider, strikes);
  return Date.now() + AIR.LIMIT_BACKOFF_MS[Math.min(strikes - 1, AIR.LIMIT_BACKOFF_MS.length - 1)];
};

const clearMotionRoomBlocks = (provider: string, model?: string): void => {
  blockedRoomModels.delete(AIR.MODEL_KEY(provider, model));
  blockedRoomProviders.delete(provider);
  unavailableRoomProviders.delete(provider);
};

const motionRoomChatModel = (provider: string, model?: string): AiPlanningChatModel =>
  provider === AiPlanningFallbackProvider.ClaudeChat
    ? parseClaudeChatModel(model)
      ? (model as AiPlanningChatModel)
      : AiPlanningChatModel.ClaudeAuto
    : provider === AiPlanningFallbackProvider.GeminiChat
      ? parseGeminiChatModel(model)
        ? (model as AiPlanningChatModel)
        : AiPlanningChatModel.GeminiFlash
      : provider === AiPlanningFallbackProvider.DeepSeekChat
        ? pickEnum(
            DEEPSEEK_CHAT_MODES.map((item) => item.value),
            model,
            AiPlanningChatModel.DeepSeekAuto,
          )
        : provider === AiPlanningFallbackProvider.MetaAi
          ? pickEnum(
              CINEMATIC_CHAT_MODEL_OPTIONS[AiPlanningFallbackProvider.MetaAi].map((item) => item.value),
              model,
              AiPlanningChatModel.MetaAiAuto,
            )
          : provider === AiPlanningFallbackProvider.GrokChat
            ? (_.find(CINEMATIC_CHAT_MODEL_OPTIONS[AiPlanningFallbackProvider.GrokChat], { value: model as AiPlanningChatModel })?.value as AiPlanningChatModel | undefined as AiPlanningChatModel)
            : pickEnum(_.values(AiPlanningChatModel), model, AiPlanningChatModel.GeminiFlash);

const motionRoomBlockedMs = (provider: string, model?: string): number => Math.max(0, aiOutageMs(provider), (unavailableRoomProvider(provider)?.until || 0) - Date.now(), (blockedRoomProviders.get(provider) || 0) - Date.now(), (blockedRoomModels.get(AIR.MODEL_KEY(provider, model)) || 0) - Date.now());

const countMotionRequest = (provider: string, log?: MotionAiLog): void => {
  const run = motionAiRunStore.getStore();
  if (!run) return;
  run.counts[provider] = (run.counts[provider] || 0) + 1;
  log?.(MOTION_STORY_CONFIG.REQUEST_COUNT_LOG(run.counts));
};

const captchaHolds = new Map<string, Promise<void>>();

const captchaEpochs = new Map<string, number>();

export const motionCaptchaError = (error: unknown): boolean => !!_.get(error, MOTION_CAPTCHA.FLAG);

const markCaptcha = (error: Error): Error => Object.assign(error, { [MOTION_CAPTCHA.FLAG]: true });

const motionServiceDelay = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason instanceof Error ? signal.reason : new Error(MOTION_TEXT_ABORT));
    const timer = setTimeout(() => {
      signal?.removeEventListener(MOTION_TEXT_ABORT, stop);
      resolve();
    }, ms);
    function stop() {
      clearTimeout(timer);
      reject(signal?.reason instanceof Error ? signal.reason : new Error(MOTION_TEXT_ABORT));
    }
    signal?.addEventListener(MOTION_TEXT_ABORT, stop, { once: true });
  });

const captchaPageText = async (page: any): Promise<string> => {
  if (!page || page.isClosed?.()) return MR.MOTION_TEXT_EMPTY;
  const title = await page.title().catch(() => MR.MOTION_TEXT_EMPTY);
  const body = await page
    .locator(MOTION_CAPTCHA.BODY_SELECTOR)
    .innerText({ timeout: MOTION_CAPTCHA.TEXT_TIMEOUT_MS })
    .catch(() => MR.MOTION_TEXT_EMPTY);
  return [page.url(), title, body].join(MR.MOTION_TEXT_SYMBOL_27);
};

export const motionCaptchaPageReady = (provider: string, url: string, text: string, hasInput: boolean): boolean => !!text.trim() && !MOTION_CAPTCHA.PATTERN.test(url + MR.MOTION_TEXT_SYMBOL_27 + text) && (hasInput || (provider === RT_SERVER.GEMINI_CHAT && MOTION_CAPTCHA.VERIFIED_GEMINI_LANDING.test(url)));

const solveMotionCaptcha = async (provider: string, model: string, page: any, headless: boolean, signal?: AbortSignal, log?: MotionAiLog): Promise<void> => {
  const C = MOTION_CAPTCHA;
  const run = motionAiRunStore.getStore()!;
  const started = Date.now();
  let reminded = started;
  let stable = 0;
  let openFails = 0;
  const sourceUrl = page && !page.isClosed?.() ? page.url() : undefined;
  let view = headless ? undefined : page;
  const recoveryRoom = { provider: provider as AiPlanningFallbackProvider, projectId: run.projectId, workerId: run.workerId };
  reportCaptchaAlert(CAPTCHA_ALERT.SOURCE.MOTION);
  log?.(C.LOG_WAIT(provider));
  if (headless) {
    await closeChatPlanningRoom(recoveryRoom, true);
    run.contextRooms.delete(run.workerId);
  }
  for (;;) {
    if (Date.now() - started > C.WAIT_MS) throw markCaptcha(new Error(C.ERR_TIMEOUT(provider, Math.round(C.WAIT_MS / 60000))));
    if (!view || view.isClosed?.()) {
      try {
        await prepareChatPlanningRoom({ ...recoveryRoom, model: model as AiPlanningChatModel, prompt: MR.MOTION_TEXT_EMPTY, chromeHeadless: false, signal, allowDefaultGeminiModel: true });
        view = getChatPlanningRoom(recoveryRoom);
        if (view && sourceUrl && view.url() !== sourceUrl) await view.goto(sourceUrl, { waitUntil: SOURCE_TEXT_DOMCONTENTLOADED, timeout: CINEMATIC_CHAT_PLANNING_CONFIG.NAVIGATION_TIMEOUT_MS });
      } catch (error) {
        if (signal?.aborted) throw error;
        view = _.get(error, MOTION_TEXT_ROOMPAGE);
        if (!view && ++openFails >= C.OPEN_FAILS_MAX) throw markCaptcha(error instanceof Error ? error : new Error(String(error)));
      }
    } else {
      await view.bringToFront().catch(_.noop);
      const text = await captchaPageText(view);
      const hasInput = !!(await view
        .locator(C.READY_SELECTOR)
        .filter({ visible: true })
        .count()
        .catch(() => 0));
      if (!motionCaptchaPageReady(provider, view.url(), text, hasInput)) stable = 0;
      else if (++stable >= C.STABLE_POLLS) break;
    }
    if (Date.now() - reminded >= C.REMIND_MS) {
      reminded = Date.now();
      reportCaptchaAlert(CAPTCHA_ALERT.SOURCE.MOTION);
      log?.(C.LOG_REMIND(provider, Math.round((reminded - started) / 60000)));
    }
    await motionServiceDelay(C.POLL_MS, signal);
  }
  log?.(C.LOG_SOLVED(provider));
};

const waitMotionCaptcha = (provider: string, model: string, page: any, headless: boolean, signal?: AbortSignal, log?: MotionAiLog): Promise<void> => {
  const captchaHold = captchaHolds.get(provider);
  if (captchaHold) {
    log?.(MOTION_CAPTCHA.LOG_HOLD);
    return captchaHold;
  }
  captchaEpochs.set(provider, (captchaEpochs.get(provider) || 0) + 1);
  const hold = solveMotionCaptcha(provider, model, page, headless, signal, log).finally(() => {
    if (captchaHolds.get(provider) === hold) captchaHolds.delete(provider);
  });
  captchaHolds.set(provider, hold);
  return hold;
};

const holdForCaptcha = async (provider: string, log?: MotionAiLog): Promise<void> => {
  const captchaHold = captchaHolds.get(provider);
  if (!captchaHold) return;
  log?.(MOTION_CAPTCHA.LOG_HOLD);
  await captchaHold.catch(_.noop);
};

const logMotionAiChain = (entry: { artifact: string; step: number; total: number; provider: string; model?: string; result: string; reason?: string }): void => {
  try {
    fs.appendFileSync(path.join(getLogsDirectory(), MOTION_AI_FALLBACK.LOG_FILE), stringifyJson({ at: new Date().toISOString(), ...entry, reason: entry.reason ? _.truncate(entry.reason, { length: MOTION_AI_FALLBACK.REASON_MAX }) : undefined }) + MR.MOTION_TEXT_SYMBOL_27);
  } catch {
    _.noop();
  }
};

export const motionAiRoutes = (exec: MotionAiExecution): MotionAiExecution[] => {
  const primary = { ...exec, strictProvider: true, chained: true };
  if (exec.strictProvider || exec.allowFallback === false) return [primary];
  const list = exec.role === MOTION_AI_ROLE.DRAW ? aiFallbackChain().filter((route) => MOTION_AI_FALLBACK.DRAW.some((item) => item.provider === route.provider)) : aiFallbackChain();
  const rest = _.map(
    _.filter(list, (r) => r.provider !== exec.provider),
    (r): MotionAiExecution => ({ ...exec, provider: r.provider, model: r.model, mode: AiPlanningExecutionMode.RoomOnly, strictProvider: true, chained: true }),
  );
  return [primary, ...rest];
};

const motionFallbackChain = (exec: MotionAiExecution): string[] | undefined => (exec.allowFallback === false ? undefined : motionAiRoutes({ ...exec, strictProvider: false }).map((route) => String(route.provider)));

export const runMotionAi = async (prompt: string, artifactType: string, exec: MotionAiExecution, signal?: AbortSignal, log?: MotionAiLog, images?: MotionAiImage[], attempt = 0): Promise<any> => {
  const run = motionAiRunStore.getStore();
  if (!run) return runInMotionAiSession(randomUUID(), () => runMotionAi(prompt, artifactType, exec, signal, log, images, attempt), log, true, signal);
  const light = (!exec.role || exec.role === MOTION_AI_ROLE.MAIN) && exec.light?.provider && MOTION_LIGHT_ARTIFACTS.includes(artifactType) ? exec.light : undefined;
  if (light) exec = { ...exec, provider: light.provider, model: light.model, chromeHeadless: light.chromeHeadless, allowFallback: light.allowFallback, strictProvider: !light.allowFallback, multiRoom: light.multiRoom === true, role: MOTION_AI_ROLE.LIGHT, light: undefined, worker: undefined };
  const drawing = exec.role === MOTION_AI_ROLE.DRAW;
  const planning = exec.role === MOTION_AI_ROLE.PLAN;
  const lightWork = exec.role === MOTION_AI_ROLE.LIGHT;
  const workerIds: readonly string[] = drawing ? motionSceneWorkerIds(exec) : planning ? motionPlanWorkerIds(exec) : lightWork ? motionLightWorkerIds(exec) : motionContentWorkerIds(exec);
  const poolKey = drawing ? `${MOTION_EDITORIAL.SCENES}${workerIds.length}` : planning ? `${MOTION_STORY_CONFIG.ROOM_GROUPS.PLAN}${workerIds.length}` : lightWork ? `${MOTION_STORY_CONFIG.ROOM_GROUPS.LIGHT}${workerIds.length}` : `${MOTION_EDITORIAL.CONTENT}${workerIds.length}`;
  const workers = run.workers.get(poolKey) || new MotionAiWorkerPool(workerIds);
  run.workers.set(poolKey, workers);
  const seat = { pin: exec.worker && (workerIds as readonly string[]).includes(exec.worker) ? exec.worker : undefined, avoid: exec.avoidWorker && workerIds.length > 1 ? exec.avoidWorker : undefined, urgent: exec.urgent === true };
  const pending = (async () => {
    const linked = AbortSignal.any(_.compact([signal, run.signal]));
    const releaseSession = await motionBrowserLifecycle.acquireSession(linked, exec.renderRecovery === true);
    let slot: Awaited<ReturnType<MotionAiWorkerPool["acquire"]>>;
    const queueId = poolKey + randomUUID();
    try {
      log?.(MR.MOTION_TEXT_EMPTY, { workerId: queueId, provider: String(exec.provider), model: String(exec.model || MR.MOTION_TEXT_EMPTY), artifact: artifactType, phase: AIR.PHASE.QUEUED });
      slot = await workers.acquire(linked, seat);
    } catch (error) {
      releaseSession();
      throw error;
    } finally {
      log?.(MR.MOTION_TEXT_EMPTY, { workerId: queueId, provider: String(exec.provider), model: String(exec.model || MR.MOTION_TEXT_EMPTY), artifact: artifactType, phase: AIR.PHASE.DONE });
    }
    const workerId = slot.workerId;
    holdMotionRoom(run, workerId);
    exec.workerAssigned?.(workerId);
    const requestId = randomUUID();
    let phaseKey: string = MR.MOTION_TEXT_EMPTY,
      phaseStartedAt = Date.now();
    const activityLog: MotionAiLog = (line, activity) => {
      const next = activity && stringifyJson([activity.provider, activity.phase]);
      if (next && next !== phaseKey) {
        phaseKey = next;
        phaseStartedAt = Date.now();
      }
      const tab = line && activity?.workerId ? AIR.TAB_LABELS[activity.workerId] : undefined;
      const tabbedLine = tab ? line + AIR.TAB_SUFFIX(tab) : line;
      const scopedLine = drawing && tabbedLine && !/^\s*\[[^\]]+\]/u.test(tabbedLine) ? `${RT_MAINTENANCE.OPEN_BRACKET}${MOTION_PRODUCTION.STAGES.SCENES}${RT_MAINTENANCE.CLOSE_BRACKET_SPACE}${tabbedLine}` : tabbedLine;
      log?.(scopedLine, activity ? { ...activity, artifact: activity.artifact || artifactType, owner: run.projectId, requestId, phaseStartedAt, roomGeneration: run.roomGenerations.get(workerId) } : undefined);
    };
    let retryUncertain = false;
    try {
      signal?.throwIfAborted();
      run.signal.throwIfAborted();
      if (run.halt.error) throw run.halt.error;
      return await motionAiRunStore.run({ ...run, workerId }, () => runMotionAiTask(prompt, artifactType, exec, signal, activityLog, images, attempt));
    } catch (error) {
      if (!exec.singleResponse && _.get(error, AIR.UNCERTAIN_FLAG)) {
        if (!exec.uncertainRetry && !signal?.aborted && !run.signal.aborted) {
          run.roomRefreshes.add(workerId);
          retryUncertain = true;
          activityLog(AIR.UNCERTAIN_RETRY(String(exec.provider)));
        } else run.halt.error = error as Error;
      }
      if (!retryUncertain) throw error;
    } finally {
      run.lastWorkerId = workerId;
      try {
        log?.(MR.MOTION_TEXT_EMPTY, { workerId, provider: String(exec.provider), model: String(exec.model || MR.MOTION_TEXT_EMPTY), artifact: artifactType, phase: AIR.PHASE.DONE });
      } finally {
        slot.release();
        releaseSession();
        closeMotionRoomWhenIdle(run, workerId, planning ? MOTION_STORY_CONFIG.PLAN_ROOM_IDLE_CLOSE_MS : MOTION_STORY_CONFIG.ROOM_IDLE_CLOSE_MS, log);
      }
    }
    return runMotionAi(prompt, artifactType, { ...exec, uncertainRetry: true }, signal, log, images, attempt);
  })();
  pending.catch(_.noop);
  run.pending.add(pending);
  try {
    return await pending;
  } finally {
    run.pending.delete(pending);
  }
};

const runMotionAiTask = async (prompt: string, artifactType: string, exec: MotionAiExecution, signal?: AbortSignal, log?: MotionAiLog, images?: MotionAiImage[], attempt = 0): Promise<any> => {
  if (exec.allowFallback === false) exec = { ...exec, strictProvider: true };
  const editorial = motionAiRunStore.getStore()?.workerMode ? undefined : motionAiRunStore.getStore()?.editorial;
  const mode = pickEnum(_.values(AiPlanningExecutionMode), exec.mode, AiPlanningExecutionMode.ApiOnly);
  const request = async (route: MotionAiExecution, retry = 0) => {
    const run = motionAiRunStore.getStore();
    const linked = AbortSignal.any(_.compact([signal, run?.signal]));
    if (mode !== AiPlanningExecutionMode.ApiOnly) {
      const provider = String(route.provider);
      const activity = (phase: string) => ({ workerId: run!.workerId, provider, model: String(route.model || MR.MOTION_TEXT_EMPTY), artifact: artifactType, phase });
      await waitMotionProviderReady(
        () => motionRoomBlockedMs(provider, route.model),
        (ms) => motionServiceDelay(ms, linked),
        async () => {
          await probeChatPlanningRoomReady({
            provider: provider as AiPlanningFallbackProvider,
            model: motionRoomChatModel(provider, route.model),
            prompt: MR.MOTION_TEXT_EMPTY,
            projectId: run?.projectId || AIR.PROBE_WORKER,
            workerId: run?.workerId || AIR.PROBE_WORKER,
            chromeHeadless: route.chromeHeadless !== false,
            signal: AbortSignal.any([linked, AbortSignal.timeout(AIR.PROBE_TIMEOUT_MS)]),
            allowDefaultGeminiModel: true,
          });
          clearMotionRoomBlocks(provider, route.model);
        },
        {
          waiting: (ms) => log?.(AIR.WAIT(provider, ms), activity(AIR.PHASE.PROVIDER)),
          checking: (round) => log?.(AIR.PROBE_CHECK(provider, round), activity(AIR.PHASE.CHECKING)),
          ready: () => log?.(AIR.PROBE_READY(provider), activity(AIR.PHASE.PRIMARY)),
          notReady: (error) => log?.(AIR.PROBE_NOT_READY(provider, _.truncate(error instanceof Error ? error.message : _.toString(error), { length: 120 })), activity(AIR.PHASE.PROVIDER)),
        },
        linked,
      );
    }
    try {
      const out = await runMotionAiOnce(prompt, artifactType, route, signal, log, images, retry, undefined, false);
      limitStrikes.delete(String(route.provider));
      return out;
    } catch (error: any) {
      if (isDeepSeekAccountUnavailable(error)) unavailableRoomProviders.set(String(route.provider), { error, until: Number(error.retryAt) > Date.now() ? Number(error.retryAt) : Date.now() + DEEPSEEK_CHAT_CONFIG.ACCOUNT_RECHECK_MS });
      const roomRecoveryFailed = !!_.get(error, CHAT_ROOM_RECOVERY.COMPLETE) && !_.get(error, AIR.UNCERTAIN_FLAG) && (!!_.get(error, AIR.EXHAUSTED_FLAG) || AIR.TRANSPORT.test(String(error?.message)) || error?.message === CINEMATIC_CHAT_PLANNING_CONFIG.UI_READ_TIMEOUT_ERROR || String(error?.message).includes(GEMINI_MODEL_ENCODING.UI_NOT_READY_CODE));
      if (!linked.aborted && (roomRecoveryFailed || isChatAttachmentError(error) || ((AIR.REPLAYABLE_ARTIFACT.test(artifactType) || artifactType.startsWith(RT_MAINTENANCE.MOTION_HTML)) && error?.message === CINEMATIC_CHAT_PLANNING_CONFIG.PROVIDER_ERROR_RESPONSE_ERROR))) {
        if (!motionRoomBlockedMs(String(route.provider), route.model)) {
          blockedRoomModels.set(AIR.MODEL_KEY(String(route.provider), route.model), Date.now() + (isChatAttachmentError(error) ? AIR.ATTACHMENT_ERROR_COOLDOWN_MS : AIR.PROVIDER_ERROR_COOLDOWN_MS));
          log?.(roomRecoveryFailed ? AIR.ROOM_COOLDOWN(String(route.provider)) : isChatAttachmentError(error) ? AIR.ATTACHMENT_COOLDOWN(String(route.provider)) : AIR.PROVIDER_COOLDOWN(String(route.provider)));
        }
      }
      throw error;
    }
  };
  if (exec.strictProvider || exec.chained || attempt || mode === AiPlanningExecutionMode.ApiOnly || exec.provider === AiPlanningFallbackProvider.Disabled) {
    const workerId = motionAiRunStore.getStore()!.workerId;
    const provider = mode === AiPlanningExecutionMode.ApiOnly || exec.provider === AiPlanningFallbackProvider.Disabled ? MOTION_STORY_CONFIG.API_PROVIDER : String(exec.provider);
    log?.(AIR.ACTIVE(provider, String(exec.model || MR.MOTION_TEXT_EMPTY), artifactType), { workerId, provider, model: String(exec.model || MR.MOTION_TEXT_EMPTY), artifact: artifactType, phase: AIR.PHASE.PRIMARY });
    const out = await request(exec, attempt);
    exec.routeUsed?.({ provider, model: String(exec.model || "") });
    return out;
  }
  const configured = motionAiRoutes(exec);
  const routes = exec.allowFallback !== false && editorial?.route && (!exec.role || exec.role === MOTION_AI_ROLE.MAIN) ? [editorial.route, ...configured.filter((route) => route.provider !== editorial.route!.provider || route.model !== editorial.route!.model)] : configured;
  let failure: unknown = null;
  for (let i = 0; i < routes.length; i++) {
    signal?.throwIfAborted();
    motionAiRunStore.getStore()?.signal.throwIfAborted();
    if (motionAiRunStore.getStore()?.halt.error) throw motionAiRunStore.getStore()!.halt.error;
    if (motionRoomBlockedMs(String(routes[i].provider), routes[i].model) > 0) {
      log?.(MOTION_STORY_CONFIG.ROOM_SKIPPED_LOG(String(routes[i].provider)));
      continue;
    }
    log?.(MOTION_AI_FALLBACK.LOG_TRY(i + 1, routes.length, String(routes[i].provider)));
    const workerId = motionAiRunStore.getStore()!.workerId;
    log?.(AIR.ACTIVE(String(routes[i].provider), String(routes[i].model || MR.MOTION_TEXT_EMPTY), artifactType), { workerId, provider: String(routes[i].provider), model: String(routes[i].model || MR.MOTION_TEXT_EMPTY), artifact: artifactType, phase: routes[i].provider === exec.provider && routes[i].model === exec.model ? AIR.PHASE.PRIMARY : AIR.PHASE.FALLBACK });
    const step = { artifact: artifactType, step: i + 1, total: routes.length, provider: String(routes[i].provider), model: String(routes[i].model || MR.MOTION_TEXT_EMPTY) };
    try {
      const out = await request(routes[i]);
      if (editorial && (!exec.role || exec.role === MOTION_AI_ROLE.MAIN)) editorial.route = routes[i];
      exec.routeUsed?.({ provider: String(routes[i].provider), model: String(routes[i].model || "") });
      logMotionAiChain({ ...step, result: MOTION_AI_FALLBACK.RESULT_OK });
      return out;
    } catch (error: any) {
      logMotionAiChain({ ...step, result: motionCaptchaError(error) ? MOTION_AI_FALLBACK.RESULT_CAPTCHA : MOTION_AI_FALLBACK.RESULT_FAIL, reason: _.toString(error?.message) });
      if (
        signal?.aborted ||
        motionAiRunStore.getStore()?.signal.aborted ||
        motionCaptchaError(error) ||
        _.get(error, CHROME_BACKUP.ERROR_FLAG) ||
        _.get(error, AIR.UNCERTAIN_FLAG) ||
        _.get(error, MOTION_PRODUCTION.CONTRACT_EXHAUSTED) ||
        error?.message === CINEMATIC_CHAT_PLANNING_CONFIG.CANCELLED_ERROR ||
        (error?.message === CINEMATIC_CHAT_PLANNING_CONFIG.REFUSAL_RESPONSE_ERROR && !AIR.VECTOR_ARTIFACT.test(artifactType))
      )
        throw error;
      if (!failure || !_.get(error, MOTION_PRODUCTION.CONTRACT_ROUTE_EXHAUSTED)) failure = error;
      const next = routes[i + 1];
      if (next) log?.(MOTION_AI_FALLBACK.LOG_SWITCH(String(routes[i].provider), String(next.provider), _.truncate(_.toString(error?.message), { length: MOTION_AI_FALLBACK.REASON_MAX })));
    }
  }
  if (!failure && routes.length) {
    const last = [...routes].sort((a, b) => motionRoomBlockedMs(String(a.provider), a.model) - motionRoomBlockedMs(String(b.provider), b.model))[0];
    const out = await request(last);
    exec.routeUsed?.({ provider: String(last.provider), model: String(last.model || "") });
    return out;
  }
  log?.(MOTION_AI_FALLBACK.LOG_ALL_FAILED(_.map(routes, (r) => String(r.provider)).join(MOTION_AI_FALLBACK.LIST_SEP)));
  if (mode === AiPlanningExecutionMode.Hybrid) {
    const out = await request({ ...exec, mode: AiPlanningExecutionMode.ApiOnly });
    exec.routeUsed?.({ provider: MOTION_STORY_CONFIG.API_PROVIDER, model: String(exec.model || "") });
    return out;
  }
  if (AIR.REPLAYABLE_ARTIFACT.test(artifactType)) throw Object.assign(failure instanceof Error ? failure : exhaustedMotionRoom(String(exec.provider)), { [AIR.EXHAUSTED_FLAG]: true });
  throw failure;
};

const runMotionAiOnce = async (prompt: string, artifactType: string, exec: MotionAiExecution, signal?: AbortSignal, log?: MotionAiLog, images?: MotionAiImage[], attempt = 0, recovery?: { requestId: string; submission: ChatPlanningSubmission }, contentRepair = false): Promise<any> => {
  const mode = pickEnum(_.values(AiPlanningExecutionMode), exec.mode, AiPlanningExecutionMode.ApiOnly);
  const provider = pickEnum(_.values(AiPlanningFallbackProvider), exec.provider, AiPlanningFallbackProvider.GeminiChat);
  const useRoom = mode !== AiPlanningExecutionMode.ApiOnly && provider !== AiPlanningFallbackProvider.Disabled;
  const state: { requestId: string; submission: ChatPlanningSubmission } = recovery || { requestId: exec.requestId || MOTION_TEMPLATE_SYMBOL_5(String(artifactType), String(randomUUID().slice(0, 8))), submission: exec.submission || { attempted: false, completed: false } };
  const { requestId, submission } = state;
  const identity = MOTION_TEMPLATE_ARTIFACTTYPE_REQUESTID(String(artifactType), String(requestId));
  const currentRun = motionAiRunStore.getStore();
  const bibleKey = (): string | undefined => (exec.bible && currentRun ? MOTION_STORY_CONFIG.BIBLE_KEY(currentRun.roomGenerations.get(currentRun.workerId) || 0, exec.bible.key) : undefined);
  const requestPrompt = (room = false) => {
    if (currentRun && currentRun.browserGenerations.get(currentRun.workerId) !== sharedChromeTasks.generation) {
      currentRun.contextRooms.delete(currentRun.workerId);
      currentRun.bibles?.delete(currentRun.workerId);
      currentRun.browserGenerations.set(currentRun.workerId, sharedChromeTasks.generation);
    }
    const restoreContext = currentRun?.editorial && (!currentRun.contextRooms.has(currentRun.workerId) || currentRun.roomRefreshes.has(currentRun.workerId) || attempt > 0);
    const editorialContext = restoreContext ? motionPromptEditorialContext(artifactType, currentRun.editorial!.context) : MR.MOTION_TEXT_EMPTY;
    const bibleSent = room && !!currentRun && !!bibleKey() && attempt === 0 && currentRun.contextRooms.has(currentRun.workerId) && !currentRun.roomRefreshes.has(currentRun.workerId) && currentRun.bibles?.get(currentRun.workerId) === bibleKey();
    const basePrompt = editorialContext + (exec.bible && !bibleSent ? MOTION_STORY_CONFIG.BIBLE_WRAP(exec.bible.text) : MR.MOTION_TEXT_EMPTY) + prompt;
    const fullPrompt = MOTION_TEMPLATE_MANDATORY_OUTPUT_RETURN_EXACTLY_ONE_VALID_JSON_OBJECT(basePrompt, String(identity));
    log?.(PROMPT.LOG(artifactType, fullPrompt.length, images?.length || 0));
    const measurement = motionPromptMeasurement(prompt, fullPrompt, editorialContext.length, images?.length || 0, motionPromptBudget(artifactType, String(exec.provider || ""), String(exec.model || "")), false);
    if (measurement.overflow) log?.(PROMPT.OVERFLOW(artifactType, measurement.finalChars, measurement.budget));
    try {
      fs.appendFileSync(path.join(getLogsDirectory(), PROMPT.DIAGNOSTIC_FILE), stringifyJson({ at: new Date().toISOString(), artifact: artifactType, provider: exec.provider, model: exec.model, ...measurement }) + PROMPT.SEPARATOR);
    } catch {
      _.noop();
    }
    return { fullPrompt, measurement };
  };
  const runGeminiFallback = () => runMotionAiOnce(prompt, artifactType, { ...exec, provider: AiPlanningFallbackProvider.GeminiChat, model: AiPlanningChatModel.GeminiFlash }, signal, log, images, 0, undefined, contentRepair);
  const switchTo = MOTION_STORY_CONFIG.ROOM_SWITCH[provider];
  const limitTo = switchTo || MOTION_STORY_CONFIG.LIMIT_SWITCH[provider];
  const isBlocked = (name: string): boolean => (blockedRoomProviders.get(name) || 0) > Date.now();
  const runSwitched = (target = switchTo) => {
    log?.(MOTION_STORY_CONFIG.ROOM_SWITCH_LOG(provider, target.provider));
    return runMotionAiOnce(prompt, artifactType, { ...exec, provider: target.provider as AiPlanningFallbackProvider, model: target.model as AiPlanningChatModel }, signal, log, images, 0, undefined, contentRepair);
  };
  if (useRoom && isBlocked(provider) && !exec.strictProvider) {
    if (limitTo && !isBlocked(limitTo.provider)) return runSwitched(limitTo);
    if (provider !== AiPlanningFallbackProvider.GeminiChat && !isBlocked(AiPlanningFallbackProvider.GeminiChat)) return runGeminiFallback();
  }
  let fallbackToGemini = false,
    fallbackToSwitch = false,
    fallbackToLimit = false;
  if (useRoom) {
    const run = motionAiRunStore.getStore();
    const projectId = run?.projectId || MR.MOTION_TEMPLATE_SYMBOL_294(MOTION_STORY_CONFIG.PROJECT_ID_PREFIX, requestId);
    const workerId = run?.workerId;
    releaseMotionBrowser ||= retainGlobalBrowser();
    const roomCtrl = new AbortController();
    const relay = () => roomCtrl.abort();
    signal?.addEventListener(MOTION_TEXT_ABORT, relay, { once: true });
    run?.signal.addEventListener(MOTION_TEXT_ABORT, relay, { once: true });
    let timedOut = false;
    const roomTimeout = isChatBridgeEnabled() ? CHAT_BRIDGE.TIMEOUT_MS : _.includes([MOTION_STORY_CONFIG.ARTIFACT_ANALYSIS, MOTION_STORY_CONFIG.ARTIFACT_CHAPTER], artifactType) ? MOTION_STORY_CONFIG.ROOM_LONG_TIMEOUT_MS : _.includes(MOTION_STORY_CONFIG.ROOM_SHORT_ARTIFACTS, artifactType) ? MOTION_STORY_CONFIG.ROOM_SHORT_TIMEOUT_MS : MOTION_STORY_CONFIG.ROOM_TIMEOUT_MS;
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    let retryRoom = false;
    let replaceRoom = false;
    let roomOk = false;
    let releaseGate: () => void = _.noop;
    let releaseRoom: () => void = _.noop;
    let releaseLoad: () => void = _.noop;
    let fullPrompt: string = MR.MOTION_TEXT_EMPTY;
    let captchaRetry = false;
    let epoch = captchaEpochs.get(provider) || 0;
    const recoveryKey = AIR.MODEL_KEY(provider, exec.model);
    let terminalError: unknown;
    try {
      log?.(MR.MOTION_TEXT_EMPTY, { workerId: workerId!, provider, model: String(exec.model || MR.MOTION_TEXT_EMPTY), artifact: artifactType, phase: captchaHolds.has(provider) ? AIR.PHASE.CAPTCHA : AIR.PHASE.PROVIDER });
      await waitForMotionBrowser(holdForCaptcha(provider, log), roomCtrl.signal);
      if (providerRecoveries.waiting(recoveryKey, requestId)) log?.(AIR.SHARED_RECOVERY_WAIT(provider), { workerId: workerId!, provider, model: String(exec.model || MR.MOTION_TEXT_EMPTY), artifact: artifactType, phase: AIR.PHASE.PROVIDER });
      await providerRecoveries.wait(recoveryKey, requestId, roomCtrl.signal);
      epoch = captchaEpochs.get(provider) || 0;
      releaseGate = await acquireProviderGate(provider, roomCtrl.signal, exec.role, exec.multiSceneRooms, exec.multiRoom);
      if (run) releaseRoom = await acquireMotionAiRoom(run, workerId!, provider, roomCtrl.signal);
      releaseLoad = await acquireAiLoadSlot(aiLoadPriority(artifactType), roomCtrl.signal);
      const preparedPrompt = requestPrompt(true);
      fullPrompt = preparedPrompt.fullPrompt;
      const measurement = preparedPrompt.measurement;
      log?.(MR.MOTION_TEXT_EMPTY, { workerId: workerId!, provider, model: String(exec.model || MR.MOTION_TEXT_EMPTY), artifact: artifactType, phase: AIR.PHASE.READY });
      watchdog = setTimeout(() => {
        timedOut = true;
        roomCtrl.abort(AIR.READINESS_TIMEOUT_REASON);
      }, AIR.READINESS_TIMEOUT_MS);
      submission.onContextProgress = () => {
        clearTimeout(watchdog);
        watchdog = setTimeout(() => {
          timedOut = true;
          roomCtrl.abort(AIR.READINESS_TIMEOUT_REASON);
        }, roomTimeout);
      };
      submission.onContextRetry = (part, total, attempt, max) => log?.(CINEMATIC_CHAT_PLANNING_CONFIG.CONTEXT_ACK_RETRY_LOG(part, total, attempt, max), { workerId: workerId!, provider, model: String(exec.model || MR.MOTION_TEXT_EMPTY), artifact: artifactType, phase: AIR.PHASE.RECOVERING });
      submission.onRegenerate = (line) => log?.(line, { workerId: workerId!, provider, model: String(exec.model || MR.MOTION_TEXT_EMPTY), artifact: artifactType, phase: AIR.PHASE.RECOVERING });
      submission.onAttempt = () => {
        exec.submissionChanged?.();
        clearTimeout(watchdog);
        log?.(MR.MOTION_TEXT_EMPTY, { workerId: workerId!, provider, model: String(exec.model || MR.MOTION_TEXT_EMPTY), artifact: artifactType, phase: AIR.PHASE.RESPONSE });
        watchdog = setTimeout(() => {
          timedOut = true;
          roomCtrl.abort(AIR.TIMEOUT_REASON);
        }, roomTimeout);
      };
      signal?.throwIfAborted();
      run?.signal.throwIfAborted();
      log?.(MOTION_TEMPLATE_GUI_YEU_CAU_TOI_PHONG_CHAT_AI_CAU(String(provider)));
      const model =
        provider === AiPlanningFallbackProvider.ClaudeChat
          ? parseClaudeChatModel(exec.model)
            ? (exec.model as AiPlanningChatModel)
            : AiPlanningChatModel.ClaudeAuto
          : provider === AiPlanningFallbackProvider.GeminiChat
            ? parseGeminiChatModel(exec.model)
              ? (exec.model as AiPlanningChatModel)
              : AiPlanningChatModel.GeminiFlash
            : provider === AiPlanningFallbackProvider.DeepSeekChat
              ? pickEnum(
                  DEEPSEEK_CHAT_MODES.map((item) => item.value),
                  exec.model,
                  AiPlanningChatModel.DeepSeekAuto,
                )
              : provider === AiPlanningFallbackProvider.MetaAi
                ? pickEnum(
                    CINEMATIC_CHAT_MODEL_OPTIONS[AiPlanningFallbackProvider.MetaAi].map((item) => item.value),
                    exec.model,
                    AiPlanningChatModel.MetaAiAuto,
                  )
                : provider === AiPlanningFallbackProvider.GrokChat
                  ? (_.find(CINEMATIC_CHAT_MODEL_OPTIONS[AiPlanningFallbackProvider.GrokChat], { value: exec.model as AiPlanningChatModel })?.value as AiPlanningChatModel | undefined)
                  : pickEnum(_.values(AiPlanningChatModel), exec.model, AiPlanningChatModel.GeminiFlash);
      if (run?.roomRefreshes.delete(workerId!)) {
        const repairs = run.roomRecoveries.get(workerId!) || 0;
        if (repairs < AIR.ROOM_RELOADS) {
          run.roomRecoveries.set(workerId!, repairs + 1);
          await reloadChatPlanningRoom({ provider, projectId, workerId }).catch(_.noop);
        } else {
          run.roomRecoveries.delete(workerId!);
          await closeChatPlanningRoom({ provider, projectId, workerId }, true);
          run.contextRooms.delete(workerId!);
        }
      }
      if (run && !submission.attempted && attempt === 0 && PROMPT.SELF_CONTAINED_ARTIFACTS.includes(artifactType) && (run.roomTurns?.get(workerId!) || 0) >= AIR.MAX_SELF_CONTAINED_ROOM_TURNS) {
        run.roomTurns?.delete(workerId!);
        run.bibles?.delete(workerId!);
        await reloadChatPlanningRoom({ provider, projectId, workerId }).catch(_.noop);
      }
      if (run && (!run.contextRooms.has(workerId!) || attempt > 0)) {
        if (!run.contextRooms.has(workerId!)) run.roomGenerations.set(workerId!, (run.roomGenerations.get(workerId!) || 0) + 1);
        log?.(MR.MOTION_TEXT_EMPTY, { workerId: workerId!, provider, model: String(exec.model || MR.MOTION_TEXT_EMPTY), artifact: artifactType, phase: AIR.PHASE.READY });
        run.rooms.set(workerId!, provider);
        await prepareChatPlanningRoom({ provider, model, prompt: MR.MOTION_TEXT_EMPTY, projectId, workerId, chromeHeadless: exec.chromeHeadless !== false, signal: roomCtrl.signal, allowDefaultGeminiModel: true, fallbackChain: motionFallbackChain(exec) });
      }
      run?.contextRooms.add(workerId!);
      roomCtrl.signal.throwIfAborted();
      if (!submission.attempted) await staggerMotionSend(provider, roomCtrl.signal);
      countMotionRequest(provider, log);
      const r = await settleOrStuck(
        generatePlanningWithChatUi({
          loadHeld: true,
          provider,
          model,
          prompt: fullPrompt,
          promptMessageLimit: measurement.budget,
          projectId,
          workerId,
          chromeHeadless: exec.chromeHeadless !== false,
          artifactType,
          requestId,
          signal: roomCtrl.signal,
          oneGeneration: false,
          closeRoomOnComplete: !run,
          allowDefaultGeminiModel: true,
          allowFallback: false,
          fallbackChain: motionFallbackChain(exec),
          waitOnExhausted: exec.allowFallback === false,
          submission,
          restoreContext: () => {
            run?.contextRooms.delete(workerId!);
            run?.bibles?.delete(workerId!);
            fullPrompt = requestPrompt(true).fullPrompt;
            return fullPrompt;
          },
          onRecovery: (line) => {
            log?.(line, { workerId: workerId!, provider, model: String(exec.model || MR.MOTION_TEXT_EMPTY), artifact: artifactType, phase: AIR.PHASE.RECOVERING });
            clearTimeout(watchdog);
            if (line !== CHROME_BACKUP.WAIT && !line.startsWith(AI_AVAILABILITY.WAIT_PREFIX))
              watchdog = setTimeout(() => {
                timedOut = true;
                roomCtrl.abort(submission.attempted ? AIR.TIMEOUT_REASON : AIR.READINESS_TIMEOUT_REASON);
              }, roomTimeout);
          },
          attachments: images?.length ? _.map(images, (im) => ({ name: im.name, mimeType: im.mimeType, path: im.path })) : undefined,
        }),
        roomCtrl.signal,
        async () => {
          log?.(AIR.STUCK_LOG, { workerId: workerId!, provider, model: String(exec.model || MR.MOTION_TEXT_EMPTY), artifact: artifactType, phase: AIR.PHASE.RECOVERING });
          if (run) await closeMotionAiRoom(run, workerId!);
          else await closeChatPlanningRoom({ provider, projectId, workerId }, true);
        },
      );
      exec.responseReceived?.(r.text);
      const result = extractMotionRoomJson(r.text);
      run?.roomRecoveries.delete(workerId!);
      if (run) (run.roomTurns ||= new Map()).set(workerId!, (run.roomTurns.get(workerId!) || 0) + 1);
      if (run && bibleKey()) (run.bibles ||= new Map()).set(workerId!, bibleKey()!);
      roomOk = true;
      return result;
    } catch (error: any) {
      let caught = error;
      terminalError = error;
      if (signal?.aborted || run?.signal.aborted) throw caught;
      if (artifactType.startsWith(RT_MAINTENANCE.MOTION_HTML) && _.get(caught, AIR.UNCERTAIN_FLAG)) run?.roomRefreshes.add(workerId!);
      if (_.get(caught, CHROME_BACKUP.ERROR_FLAG)) throw caught;
      if (isDeepSeekAccountUnavailable(caught)) throw caught;
      const geminiSelection = _.get(caught, GEMINI_MODEL_ENCODING.DIAGNOSTICS);
      const unusable = _.toString(caught?.message).includes(GEMINI_MODEL_ENCODING.UNAVAILABLE_CODE) || (!switchTo && _.toString(caught?.message).includes(C.CLAUDE_MODEL_UNAVAILABLE_CODE)) || _.toString(caught?.message).includes(XRT.DEEPSEEK_MODEL_UNAVAILABLE_CODE);
      if (unusable) {
        if (geminiSelection) await writeMotionAiDebug(requestId, { stage: artifactType, provider, model: exec.model, error: _.toString(caught?.message), selection: geminiSelection, room: await probeRoomPage(_.get(caught, MOTION_TEXT_ROOMPAGE), requestId) });
        blockedRoomModels.set(AIR.MODEL_KEY(provider, exec.model), Date.now() + MOTION_STORY_CONFIG.ROOM_UNAVAILABLE_BLOCK_MS);
        log?.(AIR.MODEL_SKIP(provider, String(exec.model)));
        throw caught;
      }
      const diag = _.get(caught, MOTION_TEXT_DIAGNOSTICS) as { lastCandidate?: string; candidateChars?: number; busy?: boolean; identityMatch?: boolean; elapsedMs?: number; responseCount?: number; initialCount?: number } | undefined;
      const refused = _.toString(caught?.message) === CINEMATIC_CHAT_PLANNING_CONFIG.REFUSAL_RESPONSE_ERROR;
      const roomProbe = await probeRoomPage(_.get(caught, MOTION_TEXT_ROOMPAGE), requestId);
      await writeMotionAiDebug(requestId, { stage: artifactType, provider, error: _.toString(caught?.message), promptChars: fullPrompt.length, ...(diag || {}), selection: geminiSelection, room: roomProbe });
      if (diag) log?.(MOTION_TEMPLATE_CHAN_DOAN_PHONG_CHAT_PHAN_HOI_KY_TU(String(diag.candidateChars ?? 0), String(diag.busy ? MOTION_TEXT_CO : MOTION_TEXT_KHONG), String(diag.identityMatch ? MOTION_TEXT_CO : MOTION_TEXT_KHONG), String(Math.round((diag.elapsedMs || 0) / 1000))));
      if (!refused && MOTION_STORY_CONFIG.CANNED_REFUSAL_RE.test(_.toString(diag?.lastCandidate))) log?.(MOTION_STORY_CONFIG.CANNED_REFUSAL_LOG(provider, artifactType, fullPrompt.length));
      if (!refused && diag?.lastCandidate && diag.lastCandidate.length < 400 && !MP.BRACE.test(diag.lastCandidate)) log?.(MOTION_TEMPLATE_AI_TRA_LOI_KHONG_PHAI_JSON(String(_.truncate(diag.lastCandidate, { length: 160 }))));
      if (refused) {
        log?.(MOTION_STORY_CONFIG.ROOM_REFUSAL_LOG(provider));
        throw caught;
      }
      const salvaged = salvageRoomJson(diag?.lastCandidate, artifactType, requestId, exec.responseSchema, diag);
      if (salvaged) {
        log?.(MOTION_TEXT_PHONG_CHAT_DA_TRA_JSON_DAY_DU_NHUNG);
        roomOk = true;
        return salvaged;
      }
      if (_.toString(caught?.message) === CINEMATIC_CHAT_PLANNING_CONFIG.INVALID_RESPONSE_ERROR && (diag?.responseCount ?? 0) > (diag?.initialCount ?? 0) && !diag?.busy) {
        submission.completed = true;
      }
      const limitText = [_.toString(caught?.message), _.toString(diag?.lastCandidate), stringifyJson(roomProbe || {})] as string[];
      const limited =
        !!limitTo &&
        (_.includes([CINEMATIC_CHAT_PLANNING_CONFIG.CHATGPT_RATE_LIMIT_ERROR, CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_RATE_LIMIT_ERROR, CINEMATIC_CHAT_PLANNING_CONFIG.GROK_RATE_LIMIT_ERROR, DEEPSEEK_CHAT_CONFIG.RATE_LIMIT_ERROR], limitText[0]) || _.some(limitText, (text) => CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_RATE_LIMIT_PATTERN.test(text) || MOTION_STORY_CONFIG.ROOM_LIMIT_PATTERN.test(text)));
      const captcha = _.some([limitText[0], stringifyJson(_.pick(roomProbe || {}, [MOTION_CAPTCHA_PROBE.URL, MOTION_CAPTCHA_PROBE.TITLE, MOTION_CAPTCHA_PROBE.HEAD]))] as string[], (text) => MOTION_CAPTCHA.PATTERN.test(text));
      if (captcha || captchaHolds.has(provider) || epoch !== (captchaEpochs.get(provider) || 0)) {
        clearTimeout(watchdog);
        log?.(MR.MOTION_TEXT_EMPTY, { workerId: workerId!, provider, model: String(exec.model || MR.MOTION_TEXT_EMPTY), artifact: artifactType, phase: AIR.PHASE.CAPTCHA });
        if (captcha) await waitMotionCaptcha(provider, _.toString(exec.model), _.get(caught, MOTION_TEXT_ROOMPAGE), exec.chromeHeadless !== false, AbortSignal.any(_.compact([signal, run?.signal])), log);
        else await holdForCaptcha(provider, log);
        captchaRetry = true;
      }
      if (!captchaRetry && contentRepair && isMotionContentResponseError(caught)) {
        roomOk = true;
        throw caught;
      }
      const earlyError = _.toString(caught?.message);
      const recovered = !!_.get(caught, CHAT_ROOM_RECOVERY.COMPLETE);
      const isTimeoutError = _.get(caught, RT_MAINTENANCE.CODE) === CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_TIMEOUT_CODE || earlyError === CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_TIMEOUT_MESSAGE;
      const unsent =
        !recovered && !submission.attempted && !limited && attempt < AIR.ROOM_RETRIES && (AIR.TRANSPORT.test(earlyError) || isTimeoutError || earlyError === CINEMATIC_CHAT_PLANNING_CONFIG.UI_READ_TIMEOUT_ERROR || earlyError === CHAT_UI_AUTOMATION_MESSAGES.INPUT_AREA_NOT_FOUND || earlyError.includes(GEMINI_MODEL_ENCODING.UI_NOT_READY_CODE) || MOTION_STORY_CONFIG.ROOM_UI_ERROR_RE.test(earlyError));
      if (!captchaRetry && exec.singleResponse && !unsent) {
        roomOk = submission.completed;
        throw caught;
      }
      if (!recovered && !captchaRetry && submission.attempted && !submission.completed && !limited && !isFinalChatResponseError(caught)) {
        clearTimeout(watchdog);
        if (artifactType.startsWith(RT_MAINTENANCE.MOTION_HTML)) {
          run?.roomRefreshes.add(workerId!);
          throw Object.assign(uncertainChatSubmission(provider), { [CHAT_ROOM_RECOVERY.COMPLETE]: true, cause: caught });
        }
        log?.(AIR.RESUME(provider), { workerId: workerId!, provider, model: String(exec.model || MR.MOTION_TEXT_EMPTY), artifact: artifactType, phase: AIR.PHASE.CHECKING });
        const replayable = !!run?.editorial || AIR.REPLAYABLE_ARTIFACT.test(artifactType) || artifactType.startsWith(RT_MAINTENANCE.MOTION_HTML);
        for (let check = 0; check <= (replayable ? AIR.ROOM_RELOADS : 0); check++) {
          try {
            if (check) log?.(AIR.RESUME_RELOAD(provider, check, AIR.ROOM_RELOADS), { workerId: workerId!, provider, model: String(exec.model || MR.MOTION_TEXT_EMPTY), artifact: artifactType, phase: AIR.PHASE.RECOVERING });
            const resumeSignal = AbortSignal.any(_.compact([signal, run?.signal, AbortSignal.timeout(AIR.RESUME_MS)]));
            const result = await resumeChatPlanningResponse({ provider, model: exec.model as AiPlanningChatModel, prompt: fullPrompt, projectId, workerId, artifactType, requestId, signal: resumeSignal, chromeHeadless: exec.chromeHeadless !== false, submission, reloadPendingResponse: check > 0 });
            exec.responseReceived?.(result.text);
            const parsed = extractMotionRoomJson(result.text);
            roomOk = true;
            return parsed;
          } catch (resumeError) {
            if (signal?.aborted || run?.signal.aborted) throw resumeError;
            if (isFinalChatResponseError(resumeError)) {
              submission.completed = true;
              if (resumeError instanceof Error && resumeError.message === CINEMATIC_CHAT_PLANNING_CONFIG.REFUSAL_RESPONSE_ERROR) throw resumeError;
              caught = resumeError;
              break;
            }
            if (check < (replayable ? AIR.ROOM_RELOADS : 0)) continue;
            if (!replayable) throw uncertainChatSubmission(provider);
            submission.abandoned = true;
            caught = exhaustedMotionRoom(provider);
            if (attempt < AIR.ROOM_RETRIES) {
              retryRoom = true;
              replaceRoom = true;
              log?.(AIR.RESTART(provider), { workerId: workerId!, provider, model: String(exec.model || MR.MOTION_TEXT_EMPTY), artifact: artifactType, phase: AIR.PHASE.RECOVERING });
            }
          }
        }
      }
      const currentError = _.toString(caught?.message);
      terminalError = caught;
      if (!captchaRetry && currentError === CINEMATIC_CHAT_PLANNING_CONFIG.PROVIDER_ERROR_RESPONSE_ERROR && !providerRecoveries.claim(recoveryKey, requestId)) {
        clearTimeout(watchdog);
        releaseGate();
        releaseGate = _.noop;
        releaseLoad();
        releaseLoad = _.noop;
        log?.(AIR.SHARED_RECOVERY_WAIT(provider), { workerId: workerId!, provider, model: String(exec.model || MR.MOTION_TEXT_EMPTY), artifact: artifactType, phase: AIR.PHASE.PROVIDER });
        await providerRecoveries.wait(recoveryKey, requestId, AbortSignal.any(_.compact([signal, run?.signal])));
      }
      const noInput = !limited && !captcha && currentError === CHAT_UI_AUTOMATION_MESSAGES.INPUT_AREA_NOT_FOUND;
      const transport = (timedOut && !submission.completed && !submission.abandoned) || isTimeoutError || AIR.TRANSPORT.test(currentError) || currentError === CINEMATIC_CHAT_PLANNING_CONFIG.UI_READ_TIMEOUT_ERROR || noInput || currentError.includes(GEMINI_MODEL_ENCODING.UI_NOT_READY_CODE) || MOTION_STORY_CONFIG.ROOM_UI_ERROR_RE.test(currentError);
      const retryableResponse = isChatAttachmentError(caught) || _.includes([CINEMATIC_CHAT_PLANNING_CONFIG.PROVIDER_ERROR_RESPONSE_ERROR, CINEMATIC_CHAT_PLANNING_CONFIG.INVALID_JSON_RESPONSE_ERROR, CINEMATIC_CHAT_PLANNING_CONFIG.INVALID_RESPONSE_ERROR], _.toString(caught?.message));
      if (!recovered && !retryRoom && !captchaRetry && !limited && (!submission.attempted || submission.completed) && (transport || retryableResponse) && attempt < AIR.ROOM_RETRIES) {
        retryRoom = true;
        log?.(attempt < AIR.ROOM_RELOADS ? AIR.RECOVER(provider, attempt + 1, AIR.ROOM_RELOADS) : AIR.REPLACE(provider), { workerId: workerId!, provider, model: String(exec.model || MR.MOTION_TEXT_EMPTY), artifact: artifactType, phase: AIR.PHASE.RECOVERING });
      }
      if (!retryRoom && !captchaRetry && exec.strictProvider) {
        if (limited) blockedRoomProviders.set(provider, motionLimitBlockUntil(provider));
        const error = timedOut && !submission.completed && !submission.abandoned ? new Error(MOTION_TEMPLATE_PHONG_CHAT_AI_KHONG_TRA_KET_QUA_SAU(String(Math.round(roomTimeout / 60000)))) : caught;
        if (attempt >= AIR.ROOM_RETRIES && transport && (!submission.attempted || submission.completed)) Object.assign(error, { [AIR.EXHAUSTED_FLAG]: true, [CHAT_ROOM_RECOVERY.COMPLETE]: true });
        log?.(MOTION_TEMPLATE_PHONG_CHAT_LOI(String(_.truncate(_.toString(error?.message), { length: 140 }))));
        throw error;
      }
      const unavailable = noInput && !!limitTo && !switchTo && attempt > 0;
      if (!retryRoom && !captchaRetry) {
        if (unavailable) {
          log?.(MOTION_STORY_CONFIG.ROOM_UNAVAILABLE_LOG(provider, limitTo.provider));
          fallbackToLimit = !isBlocked(limitTo.provider);
          if (!fallbackToLimit && mode === AiPlanningExecutionMode.RoomOnly) throw caught;
        } else if (limited) {
          blockedRoomProviders.set(provider, motionLimitBlockUntil(provider));
          log?.(MOTION_STORY_CONFIG.ROOM_LIMIT_LOG(provider, limitTo.provider));
          fallbackToLimit = !isBlocked(limitTo.provider);
          if (!fallbackToLimit && mode === AiPlanningExecutionMode.RoomOnly) throw caught;
        } else {
          const error = timedOut ? new Error(MOTION_TEMPLATE_PHONG_CHAT_AI_KHONG_TRA_KET_QUA_SAU(String(Math.round(roomTimeout / 60000)))) : caught;
          log?.(MOTION_TEMPLATE_PHONG_CHAT_LOI(String(_.truncate(_.toString(error?.message), { length: 140 }))));
          const blocked = !timedOut && provider !== AiPlanningFallbackProvider.GeminiChat && MOTION_STORY_CONFIG.ROOM_BLOCKED_RE.test(_.toString(error?.message));
          if (switchTo) fallbackToSwitch = true;
          else if (blocked) {
            log?.(MOTION_STORY_CONFIG.ROOM_FALLBACK_LOG(provider));
            fallbackToGemini = true;
          } else if (mode === AiPlanningExecutionMode.RoomOnly) throw error;
        }
      }
    } finally {
      releaseGate();
      releaseLoad();
      clearTimeout(watchdog);
      submission.onAttempt = undefined;
      submission.onContextProgress = undefined;
      submission.onContextRetry = undefined;
      submission.onRegenerate = undefined;
      signal?.removeEventListener(MOTION_TEXT_ABORT, relay);
      run?.signal.removeEventListener(MOTION_TEXT_ABORT, relay);
      if (!retryRoom && !captchaRetry) providerRecoveries.finish(recoveryKey, requestId, roomOk || signal?.aborted || run?.signal.aborted ? undefined : terminalError);
      try {
        if (run) {
          if (retryRoom) {
            if (!replaceRoom && attempt < AIR.ROOM_RELOADS) await reloadChatPlanningRoom({ provider, projectId, workerId }).catch(_.noop);
            else await closeMotionAiRoom(run, workerId!);
          } else if (!roomOk && !captchaRetry && !(artifactType.startsWith(RT_MAINTENANCE.MOTION_HTML) && submission.attempted && !submission.abandoned)) await closeMotionAiRoom(run, workerId!);
        } else {
          await closeChatPlanningRoom({ provider, projectId }).catch(_.noop);
        }
        cancelGlobalBrowserCleanup();
      } finally {
        releaseRoom();
      }
    }
    if (captchaRetry) return runMotionAiOnce(prompt, artifactType, exec, signal, log, images, attempt, state, contentRepair);
    if (retryRoom) {
      submission.attempted = false;
      submission.completed = false;
      submission.abandoned = false;
      submission.pending = undefined;
      return runMotionAiOnce(prompt, artifactType, exec, signal, log, images, replaceRoom ? AIR.ROOM_RETRIES : attempt + 1, state, contentRepair);
    }
    if (fallbackToLimit) return runSwitched(limitTo);
    if (fallbackToSwitch) return runSwitched();
    if (fallbackToGemini) return runGeminiFallback();
  }
  log?.(MOTION_TEXT_GOI_AI_QUA_API);
  countMotionRequest(MOTION_STORY_CONFIG.API_PROVIDER, log);
  const { fullPrompt } = requestPrompt();
  const contents = images?.length ? [{ role: MOTION_TEXT_USER, parts: [{ text: fullPrompt }, ..._.map(images, (im) => ({ inlineData: { mimeType: im.mimeType, data: fs.readFileSync(im.path).toString(MOTION_TEXT_BASE64) } }))] }] : fullPrompt;
  const response = await generateContentWithRetry({ contents, task: { capability: AiTaskCapability.ScriptWriting }, config: { responseMimeType: MOTION_TEXT_APPLICATION_JSON } });
  const text = _.isString(response) ? response : response?.candidates?.[0]?.content?.parts?.[0]?.text || response?.text || MR.MOTION_TEXT_EMPTY;
  exec.responseReceived?.(text);
  return extractJson(text);
};
