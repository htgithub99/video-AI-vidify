import * as RT_MAINTENANCE from "../../constants/runtime/maintenance.js";
import { askChatBridge, isChatBridgeEnabled } from "./chatBridgeService.js";
import fs from "node:fs";
import path from "node:path";
import { CHAT_SPEED } from "../../constants/chatSpeed.js";
import { getLogsDirectory } from "../utils/paths.js";
import { deleteProviderConversationHistory } from "./chatHistoryCleanupService.js";
import { CHAT_HISTORY_CLEANUP } from "../../constants/chatHistoryCleanup.js";
import { RUNTIME_VALUES } from "../../constants/runtime/values.js";
import { RUNTIME_TEXT as RT_SERVER } from "../../constants/runtime/server.js";
import { RUNTIME_TEXT as RT_SHARED } from "../../constants/runtime/shared.js";
import { stringifyJson } from "../../lib/jsonStringify.js";
import { BROWSER_DEAD_PAGE, BROWSER_LIFECYCLE_TEXTS, MOTION_BROWSER_HANDOFF } from "../../constants/browserLifecycle.js";
import { MOTION_AI_RECOVERY as AIR } from "../../constants/aiRecovery.js";
import { chatResponseIdentity } from "./chatResponseIdentity.js";
import { isCompletedChatResponseError, isFinalChatResponseError, uncertainChatSubmission, type ChatPlanningSubmission, type ChatPendingSubmission } from "./chatSubmissionRecovery.js";
import { observeGeminiGeneration } from "./geminiGenerationObserver.js";
import { STUDIO_RUNTIME as XRT } from "../../constants/studioRuntime.js";
import { CHAT_PLANNING_RUNTIME as C, CHAT_JSON_PATTERNS as JP } from "../../constants/chatPlanningRuntime.js";
import * as ST from "../../constants/sourceText.js";
import { clickPlanningControl, throwIfPlanningCancelled, readPlanningUi, planningPromptTransport } from "../../lib/chatPlanningUtils.js";
import { promptReferenceChat, promptReferenceDocs } from "./promptReferenceDocs.js";
import * as MR from "../../constants/runtime/textValues.js";
import {
  SOURCE_TEMPLATE_SYMBOL_683,
  SOURCE_TEMPLATE_SYMBOL_75,
  SOURCE_TEMPLATE_SYMBOL_86,
  SOURCE_TEXT_ABORT,
  SOURCE_TEXT_0_2,
  SOURCE_TEXT_ALREADY_SELECTED,
  SOURCE_TEXT_ARIA_DISABLED,
  SOURCE_TEXT_ARTIFACTTYPE,
  SOURCE_TEXT_BASE_MODEL_UNAVAILABLE,
  SOURCE_TEXT_BODY,
  SOURCE_TEXT_BUTTON,
  SOURCE_TEXT_CHAT_ATTACHMENT_COMPLETED,
  SOURCE_TEXT_CHAT_ATTACHMENT_FAILED,
  SOURCE_TEXT_CHAT_ATTACHMENT_STARTED,
  SOURCE_TEXT_CHAT_ATTEMPT_FAILED,
  SOURCE_TEXT_CHAT_ATTEMPT_STARTED,
  SOURCE_TEXT_CHAT_COMPOSER_MISMATCH,
  SOURCE_TEXT_CHAT_INPUT_FAILED,
  SOURCE_TEXT_CHAT_MODEL_SELECTED,
  SOURCE_TEXT_CHAT_MODEL_SELECTION_FAILED,
  SOURCE_TEXT_CHAT_PENDING_RESPONSE_RESUMED,
  SOURCE_TEXT_CHAT_PLANNING_ROOM_UNAVAILABLE_FOR_RELOAD,
  SOURCE_TEXT_CHAT_PREVIOUS_REQUEST_COMPLETED,
  SOURCE_TEXT_CHAT_PREVIOUS_REQUEST_WAIT_STARTED,
  SOURCE_TEXT_CHAT_PROVIDER_ALERT,
  SOURCE_TEXT_CHAT_PROVIDER_RESPONSE_ERROR,
  SOURCE_TEXT_CHAT_REQUEST_FAILED,
  SOURCE_TEXT_CHAT_REQUEST_STARTED,
  SOURCE_TEXT_CHAT_RESPONSE_COMPLETED,
  SOURCE_TEXT_CHAT_RESPONSE_TIMEOUT,
  SOURCE_TEXT_CHAT_RESPONSE_UI_CONFIRMED,
  SOURCE_TEXT_CHAT_ROOM_IDLE_FAILED,
  SOURCE_TEXT_CHAT_ROOM_PREVIOUS_RESPONSE_STILL_RUNNING,
  SOURCE_TEXT_CHAT_SEND_BUTTON_CHECKED,
  SOURCE_TEXT_CHAT_SUBMISSION_CHECKED,
  SOURCE_TEXT_CHAT_SUBMISSION_UNCERTAIN_WAITING_RESPONSE,
  SOURCE_TEXT_CHATGPT,
  SOURCE_TEXT_CLOSE_2,
  SOURCE_TEXT_CODE,
  SOURCE_TEXT_COMPLETIONMARKER,
  SOURCE_TEXT_CONFIRMED,
  SOURCE_TEXT_DISABLED,
  SOURCE_TEXT_DOMCONTENTLOADED,
  SOURCE_TEXT_ESCAPE,
  SOURCE_TEXT_FILECHOOSER,
  SOURCE_TEXT_GEMINI_CHAT,
  SOURCE_TEXT_GROK_CHAT,
  SOURCE_TEXT_GROK_CHAT_NOT_READY_OR_LOGIN,
  SOURCE_TEXT_GROK_CHAT_PAGE_CLOSED_DURING_BOOTSTRAP,
  SOURCE_TEXT_GROK_COM,
  SOURCE_TEXT_GROK_COM_2,
  SOURCE_TEXT_GROK_SECURITY_VERIFICATION_TIMEOUT,
  SOURCE_TEXT_HEX,
  SOURCE_TEXT_HIDDEN,
  SOURCE_TEXT_ID,
  SOURCE_TEXT_IDENTITY,
  SOURCE_TEXT_INPUT_TYPE_FILE,
  SOURCE_TEXT_MENUITEM,
  SOURCE_TEXT_MENUITEMRADIO,
  SOURCE_TEXT_MESSAGE,
  SOURCE_TEXT_MODEL_PICKER,
  SOURCE_TEXT_MODEL_UNAVAILABLE,
  SOURCE_TEXT_MUSIC_MIXER_RANKING,
  SOURCE_TEXT_NETWORKIDLE,
  SOURCE_TEXT_NONE,
  SOURCE_TEXT_NOT_REQUIRED,
  SOURCE_TEXT_OPTION,
  SOURCE_TEXT_PAGE,
  SOURCE_TEXT_PATH,
  SOURCE_TEXT_PICKER_NOT_FOUND,
  SOURCE_TEXT_PLANNING,
  SOURCE_TEXT_READY,
  SOURCE_TEXT_REQUESTID,
  SOURCE_TEXT_ROLE_ALERT,
  SOURCE_TEXT_ROLE_LISTBOX_ROLE_OPTION_ROLE_MENU,
  SOURCE_TEXT_SCENES,
  SOURCE_TEXT_SELECTED,
  SOURCE_TEXT_SELECTED_WITH_THINKING_LEVEL,
  SOURCE_TEXT_SHA256,
  SOURCE_TEXT_SYMBOL_16,
  SOURCE_TEXT_SYMBOL_4,
  SOURCE_TEXT_TEXT,
  SOURCE_TEXT_THINKING_LEVEL_UNAVAILABLE,
  SOURCE_TEXT_TRUE,
  SOURCE_TEXT_UNAVAILABLE,
  SOURCE_TEXT_UNCONFIRMED,
  SOURCE_TEXT_VISIBLE,
} from "../../constants/sourceText.js";
import { createHash } from "crypto";
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import _ from "lodash";
import { MOTION_AI_FALLBACK } from "../../constants/aiFallback.js";
import { CHAT_EXECUTION_POLICY } from "../../constants/chatExecutionPolicy.js";
import { requestContext } from "../utils/requestContext.js";
import type { BrowserContext, Locator, Page } from "playwright";
import { waitForMusicMixerUploads } from "../../features/music-mixer/server/services/musicMixerUploadReadiness.js";
import { CINEMATIC_CHAT_MODEL_LABELS, CINEMATIC_CHAT_PLANNING_CONFIG, EXTERNAL_URLS, GEMINI_CHAT_BASE_MODEL_LABELS, GEMINI_CHAT_THINKING_LEVEL_LABELS, normalizeCinematicArtifactIdentity } from "../../constants/index.js";
import { CHAT_UI_AUTOMATION_MESSAGES } from "../../constants/messages.js";
import { MOTION_TEMPLATE_SYMBOL_12, MOTION_TEMPLATE_SYMBOL_26, MOTION_TEXT_ALERT, MOTION_TEXT_RESPONSE, MOTION_TEXT_ROOMPAGE, MOTION_TEXT_SYMBOL_27, MOTION_TEXT_SYMBOL_35, MOTION_TEXT_SYMBOL_36, MOTION_TEXT_SYMBOL_37 } from "../../constants/runtime/textValues.js";
import { jsonUtils } from "../../lib/json.js";
import { appLog, appWarn } from "../../lib/logger.js";
import { delayAsync } from "../../lib/shared-utils.js";
import { AiPlanningChatModel, AiPlanningFallbackProvider } from "../../types.js";
import { assessChatComposerContent, normalizeChatComposerText } from "./chatComposerValidation.js";
import { getClaudeComposerScope, observeClaudeUploads, readClaudeUploadState, waitForClaudeUploads } from "./claudeUploadReadiness.js";
import { attachGeminiLocalFiles, geminiLocalFiles, reconcileGeminiQueuedFiles } from "./geminiFileAttachmentService.js";
import { ChatUploadError, uploadFailure } from "./chatUploadRecovery.js";
import { AsyncTaskLimiter } from "../../lib/asyncTaskLimiter.js";
import { SUNO_AUTOMATION_CONFIG } from "../../constants/sunoAutomation.js";
import { assertChatGptUploadsAvailable, chatGptUploadPolicy, observeChatGptUploads } from "./chatGptUploadReadiness.js";
import { geminiUploadPolicy, observeGeminiUploads, verifyGeminiSubmittedFiles, withGeminiUploadIdentityRecovery } from "./geminiUploadReadiness.js";
import { geminiSessionInterruption, waitForGeminiSession, withGeminiSession } from "./geminiSessionService.js";
import { selectClaudeChatModel } from "./claudeModelService.js";
import { DEEPSEEK_CHAT_CONFIG as D } from "../../constants/deepseekChat.js";
import { selectDeepSeekChatModel } from "./deepseekModelService.js";
import { META_AI_CHAT_CONFIG as M } from "../../constants/metaAiChat.js";
import { selectMetaAiChatModel } from "./metaAiModelService.js";
import { parseGeminiChatModel } from "../../constants/geminiChatModels.js";
import { assertGeminiFlashQuota, geminiModelStillSelected, getGeminiModelButton, markGeminiModel, selectGeminiThinkingModel, waitForGeminiModelUi } from "./geminiModelService.js";
import { acquireAiLoadSlot, aiLoadPriority } from "./aiLoadGate.js";
import { withChromeBackupRecovery, saveChatResponse, isAutoChromeSwitchEnabled, chromeWaitPolicy, earliestProviderReset, activeChromeId, aiFallbackChain, providerChromeId, providerRouteGeneration, onProviderRouted, onProviderExhausted } from "./chromeBackupService.js";
import { classifyAiError, tagAiAvailability, aiAvailabilityOf, isAiExhausted, aiUnavailableUntil, formatAiUntil, waitAiReset } from "./aiAvailabilityService.js";
import { AI_AVAILABILITY } from "../../constants/aiAvailability.js";
import { sharedChromeTasks } from "./chromeTaskCoordinator.js";
import { CHAT_ROOM_RECOVERY as RECOVERY, CHROME_BACKUP as BACKUP } from "../../constants/chromeBackup.js";
import { clickCurrentChatRetry, isRecoverableChatRefusal } from "./chatRoomRecovery.js";
import { parseAiJson } from "../../lib/aiJson.js";
import { claimBlankChatRoom, claimChatRoom, pruneBlankChromePages, releaseChatRoom } from "./sharedChromePage.js";
import { ChatContextReceipts, confirmChatContextPart, observeChatContextReceipts, parseChatContextReceipt } from "./chatContextReceipt.js";
import { createDeepSeekRetryRecovery } from "./deepseekRetryService.js";
import { throwIfDeepSeekAccountUnavailable } from "./deepseekAccountService.js";
import { acquireGeminiActivityUse } from "./geminiActivityCleanupService.js";
import { getDeepSeekComposerScope, observeDeepSeekUploads, waitForDeepSeekUploads } from "./deepseekUploadReadiness.js";
import { closeAppBrowserAfterTask, closeIdleProviderChrome, ensureGeminiDesktopViewport, closeIdleSharedChrome, closeOwnedGrokBrowserIfIdle, getOrLaunchGrokBrowser, getOrLaunchProviderBrowser, scheduleGlobalBrowserCleanup, retainGlobalBrowser, SimpleMutex } from "./imageGeneratorService.js";
import { musicErrorDetails, musicUploadDetails, writeMusicDiagnostic } from "./musicDiagnosticService.js";
import { reportCaptchaAlert } from "./captchaAlertService.js";
import { CAPTCHA_ALERT } from "../../constants/captchaAlert.js";
import { humanClick, waitHumanSendTurn } from "./humanInteractionService.js";
interface ChatRoomAttachment {
  name: string;
  mimeType: string;
  buffer?: Buffer;
  path?: string;
}
interface ChatResponseSnapshot {
  identity: string;
  text: string;
}
type PendingRoomResponse = ChatPendingSubmission;
interface ChatPlanningRequest {
  chromeOnlyFailFast?: boolean;
  loadHeld?: boolean;
  allowFallback?: boolean;
  fallbackChain?: readonly string[];
  waitOnExhausted?: boolean;
  oneGeneration?: boolean;
  onRecovery?: (line: string) => void;
  restoreContext?: () => string;
  onUploadProgress?: (progress: import("../../types/musicDownloadProgress.js").MusicUploadProgress) => void;
  promptMessageLimit?: number;
  provider: AiPlanningFallbackProvider;
  model?: AiPlanningChatModel;
  prompt: string;
  projectId: string;
  chromeHeadless?: boolean;
  expectedSceneIds?: string[];
  workerId?: string;
  signal?: AbortSignal;
  attachments?: ChatRoomAttachment[];
  completionMarker?: string;
  artifactType?: string;
  requestId?: string;
  closeRoomOnComplete?: boolean;
  allowDefaultGeminiModel?: boolean;
  submission?: ChatPlanningSubmission;
  reloadPendingResponse?: boolean;
  thinkingStallTimeoutMs?: number;
}
interface ChatPlanningRoomIdentity {
  provider: AiPlanningFallbackProvider;
  projectId: string;
  workerId?: string;
}
const planningMutexes = new Map<string, SimpleMutex>();
const geminiRooms = new Map<string, Page>();
const grokRooms = new Map<string, Page>();
const chatGptRooms = new Map<string, Page>();
const claudeRooms = new Map<string, Page>();
const deepseekRooms = new Map<string, Page>();
const metaAiRooms = new Map<string, Page>();
const pendingRoomResponses = new Map<string, PendingRoomResponse>();
let activeMusicMixerRequests = 0;
const scheduleChatBrowserCleanup = (): void => {
  if (activeMusicMixerRequests === 0) scheduleGlobalBrowserCleanup();
};
const providerErrorCounts = new Map<string, number>();
const grokBootstrapMutexes = new WeakMap<BrowserContext, SimpleMutex>();
const grokReadyContexts = new WeakSet<BrowserContext>();
const geminiUploadSlots = new WeakMap<BrowserContext, AsyncTaskLimiter>();
interface ActivePlanningController {
  controller: AbortController;
  provider: AiPlanningFallbackProvider;
}
const activePlanningControllers = new Map<string, Map<string, ActivePlanningController>>();
export const beginChatPlanningRun = (runId: string, startedAt: number, workerId: string = CINEMATIC_CHAT_PLANNING_CONFIG.DEFAULT_WORKER_ID, provider: AiPlanningFallbackProvider = AiPlanningFallbackProvider.Disabled): { signal: AbortSignal; cancel: () => void; complete: () => void } => {
  if (_.isEmpty(_.trim(runId)) || startedAt <= 0) {
    const unversionedController = new AbortController();
    unversionedController.abort();
    return { signal: unversionedController.signal, cancel: _.noop, complete: _.noop };
  }
  const runControllers = activePlanningControllers.get(runId) || new Map<string, ActivePlanningController>();
  runControllers.get(workerId)?.controller.abort();
  const controller = new AbortController();
  runControllers.set(workerId, { controller, provider });
  activePlanningControllers.set(runId, runControllers);
  const complete = () => {
    const currentRunControllers = activePlanningControllers.get(runId);
    if (!_.isEqual(currentRunControllers?.get(workerId)?.controller, controller)) return;
    currentRunControllers?.delete(workerId);
    if (_.isEmpty(currentRunControllers)) activePlanningControllers.delete(runId);
  };
  return {
    signal: controller.signal,
    cancel: () => {
      controller.abort();
      complete();
    },
    complete,
  };
};
export const cancelChatPlanningRun = (runId?: string): boolean => {
  const normalizedRunId = _.trim(runId);
  if (!_.isEmpty(normalizedRunId)) {
    const controllers = activePlanningControllers.get(normalizedRunId);
    if (!controllers) return false;
    _.forEach([...controllers.values()], (record) => record.controller.abort());
    activePlanningControllers.delete(normalizedRunId);
    return true;
  }
  const controllers = _.flatMap([...activePlanningControllers.values()], (runControllers) => [...runControllers.values()]);
  _.forEach(controllers, (record) => record.controller.abort());
  activePlanningControllers.clear();
  return !_.isEmpty(controllers);
};
const normalizeRoomPrompt = (prompt: string): string => _.trim(_.replace(_.replace(prompt, CINEMATIC_CHAT_PLANNING_CONFIG.WINDOWS_LINE_ENDING_PATTERN, MOTION_TEXT_SYMBOL_27), CINEMATIC_CHAT_PLANNING_CONFIG.EXCESS_BLANK_LINES_PATTERN, MOTION_TEXT_SYMBOL_37));
const closesString = (rest: string, isKey: boolean): boolean => {
  const tail = rest.trimStart();
  if (isKey) return tail.startsWith(MR.MOTION_TEXT_SYMBOL_39);
  if (!tail) return true;
  if (tail[0] === MR.MOTION_TEXT_COMMA) return JP.VALUE_AFTER_COMMA.test(tail.slice(1));
  if (tail[0] === MR.MOTION_TEXT_SYMBOL_36 || tail[0] === MR.MOTION_TEXT_SYMBOL_51) return JP.AFTER_CONTAINER.test(tail.slice(1));
  return false;
};
const repairLooseJson = (text: string): string => {
  let out: string = MR.MOTION_TEXT_EMPTY,
    inString = false,
    isKey = false,
    escaped = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === MR.MOTION_TEXT_SYMBOL_49) escaped = true;
      else if (ch === MR.MOTION_TEXT_SYMBOL_47) {
        if (!closesString(text.slice(i + 1), isKey)) {
          out += MR.MOTION_TEXT_SYMBOL_53;
          continue;
        }
        inString = false;
      }
      out += ch;
      continue;
    }
    if (ch === MR.MOTION_TEXT_SYMBOL_47) {
      inString = true;
      isKey = JP.OBJECT_KEY_PREFIX.test(out) && !JP.ARRAY_PREFIX.test(out) && closesString(text.slice(text.indexOf(MR.MOTION_TEXT_SYMBOL_47, i + 1) + 1), true);
      out += ch;
      continue;
    }
    if (ch === MR.MOTION_TEXT_COMMA) {
      const rest = text.slice(i + 1).match(JP.CONTAINER_END);
      if (rest) continue;
    }
    if (JP.IDENTIFIER_START.test(ch) && JP.OBJECT_KEY_PREFIX.test(out)) {
      const key = text.slice(i).match(JP.UNQUOTED_KEY);
      if (key) {
        out += MR.MOTION_TEXT_SYMBOL_47 + key[1] + MR.MOTION_TEXT_SYMBOL_47;
        i += key[1].length + key[2].length - 1;
        continue;
      }
    }
    out += ch;
  }
  return out;
};
const parseStrictRoomJson = (text: string, artifactType?: string): unknown => {
  if (artifactType === CINEMATIC_CHAT_PLANNING_CONFIG.CONTEXT_ARTIFACT) {
    const receipt = parseChatContextReceipt(text);
    if (receipt !== undefined) return receipt;
  }
  const trimmed = _.trim(text);
  try {
    return parseAiJson(trimmed);
  } catch {
    const start = trimmed.indexOf(MOTION_TEXT_SYMBOL_35);
    const end = trimmed.lastIndexOf(MOTION_TEXT_SYMBOL_36);
    if (start < 0 || end <= start) return undefined;
    const candidate = trimmed.slice(start, end + 1);
    try {
      return parseAiJson(candidate);
    } catch {
      try {
        const cleaned = candidate.replace(JP.JSON_FENCE, MR.MOTION_TEXT_EMPTY).replace(JP.CODE_FENCE, MR.MOTION_TEXT_EMPTY).trim();
        const cleanStart = cleaned.indexOf(MOTION_TEXT_SYMBOL_35);
        const cleanEnd = cleaned.lastIndexOf(MOTION_TEXT_SYMBOL_36);
        if (cleanStart >= 0 && cleanEnd > cleanStart) {
          const body = cleaned.slice(cleanStart, cleanEnd + 1);
          try {
            return parseAiJson(body);
          } catch {
            return parseAiJson(repairLooseJson(body));
          }
        }
      } catch {
        return undefined;
      }
      return undefined;
    }
  }
};
const getPlanningRoomKey = (request: ChatPlanningRoomIdentity): string => _.join([request.provider, request.projectId, request.workerId || CINEMATIC_CHAT_PLANNING_CONFIG.DEFAULT_WORKER_ID], CINEMATIC_CHAT_PLANNING_CONFIG.ROOM_KEY_SEPARATOR);
const getProviderRooms = (provider: AiPlanningFallbackProvider): Map<string, Page> | undefined => {
  if (_.isEqual(provider, AiPlanningFallbackProvider.GeminiChat)) return geminiRooms;
  if (_.isEqual(provider, AiPlanningFallbackProvider.GrokChat)) return grokRooms;
  if (_.isEqual(provider, AiPlanningFallbackProvider.ChatGptUi)) return chatGptRooms;
  if (_.isEqual(provider, AiPlanningFallbackProvider.ClaudeChat)) return claudeRooms;
  if (_.isEqual(provider, AiPlanningFallbackProvider.DeepSeekChat)) return deepseekRooms;
  if (_.isEqual(provider, AiPlanningFallbackProvider.MetaAi)) return metaAiRooms;
  return undefined;
};
const hasActiveChatRooms = (): boolean => _.some([geminiRooms, grokRooms, chatGptRooms, claudeRooms, deepseekRooms, metaAiRooms], (rooms) => _.some([...rooms.values()], (page) => !page.isClosed()));
export const closeChatBrowserIfIdle = async (log?: (line: string) => void): Promise<boolean> => {
  if (sharedChromeTasks.switching) return false;
  if (manualCleanupFlights.size || hasActiveChatRooms()) {
    log?.(MOTION_BROWSER_HANDOFF.ACTIVE_ROOMS(_.flatMap([geminiRooms, grokRooms, chatGptRooms, claudeRooms, deepseekRooms, metaAiRooms], (rooms) => [...rooms.values()].filter((page) => !page.isClosed()).map((page) => page.url())).join(BROWSER_LIFECYCLE_TEXTS.urlSeparator)));
    return false;
  }
  const grokClosed = await closeOwnedGrokBrowserIfIdle();
  if (!grokClosed) {
    log?.(MOTION_BROWSER_HANDOFF.GROK_BUSY);
    return false;
  }
  const closed = (await closeAppBrowserAfterTask(true)) || (await closeIdleSharedChrome());
  if (!closed) log?.(MOTION_BROWSER_HANDOFF.SHARED_BUSY);
  return closed;
};
const closeProviderRooms = (provider: string): void => {
  const rooms = getProviderRooms(provider as AiPlanningFallbackProvider);
  if (!rooms) return;
  for (const [key, page] of [...rooms]) {
    rooms.delete(key);
    pendingRoomResponses.delete(key);
    releaseChatRoom(page);
    if (!page.isClosed()) void page.close().catch(() => undefined);
  }
};
onProviderRouted(closeProviderRooms);
onProviderExhausted(closeProviderRooms);
export const closeChatPlanningRoom = async (request: ChatPlanningRoomIdentity, requireClosed = false): Promise<void> => {
  const rooms = getProviderRooms(request.provider);
  if (!rooms) return;
  const roomKey = getPlanningRoomKey(request);
  const page = rooms.get(roomKey);
  const openPages =
    page && !page.isClosed()
      ? (page
          .context?.()
          ?.pages?.()
          .filter((candidate) => !candidate.isClosed()) ?? [])
      : [];
  if (requireClosed && page && !page.isClosed()) {
    contextReceipts.get(page)?.invalidate();
    if (openPages.length === 1) await page.goto(RT_MAINTENANCE.ABOUT_BLANK).catch(() => undefined);
    else await page.close();
    releaseChatRoom(page);
  }
  rooms.delete(roomKey);
  pendingRoomResponses.delete(roomKey);
  if (!requireClosed && page && !page.isClosed()) {
    contextReceipts.get(page)?.invalidate();
    releaseChatRoom(page);
    if (openPages.length === 1) await page.goto(RT_MAINTENANCE.ABOUT_BLANK).catch(() => undefined);
    else await page.close().catch(() => undefined);
  }
  const context = page && !page.isClosed() ? page.context?.() : openPages[0]?.context?.();
  if (context) await pruneBlankChromePages(context).catch(() => undefined);
  if (![...rooms.values()].some((open) => !open.isClosed())) closeIdleProviderChrome(String(request.provider));
  if (!hasActiveChatRooms()) scheduleChatBrowserCleanup();
};
export const closeChatPlanningRoomsForProject = async (request: Pick<ChatPlanningRoomIdentity, "provider" | "projectId">, closeBrowser = true): Promise<void> => {
  const rooms = getProviderRooms(request.provider);
  if (!rooms || _.isEmpty(request.projectId)) return;
  const prefix = SOURCE_TEMPLATE_SYMBOL_683(String(request.provider), String(CINEMATIC_CHAT_PLANNING_CONFIG.ROOM_KEY_SEPARATOR), String(request.projectId), String(CINEMATIC_CHAT_PLANNING_CONFIG.ROOM_KEY_SEPARATOR));
  const roomKeys = _.filter([...rooms.keys()], (key) => _.startsWith(key, prefix));
  await Promise.allSettled(
    _.map(roomKeys, async (key) => {
      const page = rooms.get(key);
      rooms.delete(key);
      pendingRoomResponses.delete(key);
      if (page && !page.isClosed()) {
        contextReceipts.get(page)?.invalidate();
        releaseChatRoom(page);
        const openPages =
          page
            .context?.()
            ?.pages?.()
            .filter((candidate) => !candidate.isClosed()) ?? [];
        if (!closeBrowser && openPages.length === 1) await page.goto(RT_MAINTENANCE.ABOUT_BLANK).catch(() => undefined);
        else await page.close().catch(() => undefined);
      }
    }),
  );
  if (closeBrowser) await closeChatBrowserIfIdle();
};
const providerRoomUrls: Partial<Record<AiPlanningFallbackProvider, string>> = {
  [AiPlanningFallbackProvider.GeminiChat]: EXTERNAL_URLS.GEMINI_CHAT,
  [AiPlanningFallbackProvider.GrokChat]: EXTERNAL_URLS.GROK_CHAT,
  [AiPlanningFallbackProvider.ChatGptUi]: EXTERNAL_URLS.CHATGPT,
  [AiPlanningFallbackProvider.ClaudeChat]: EXTERNAL_URLS.CLAUDE_CHAT,
  [AiPlanningFallbackProvider.DeepSeekChat]: EXTERNAL_URLS.DEEPSEEK_CHAT,
  [AiPlanningFallbackProvider.MetaAi]: EXTERNAL_URLS.META_AI_CHAT,
};
export const reloadChatPlanningRoom = async (request: ChatPlanningRoomIdentity): Promise<void> => {
  const rooms = getProviderRooms(request.provider);
  const roomKey = getPlanningRoomKey(request);
  const page = rooms?.get(roomKey);
  pendingRoomResponses.delete(roomKey);
  if (!page || page.isClosed()) throw new Error(SOURCE_TEXT_CHAT_PLANNING_ROOM_UNAVAILABLE_FOR_RELOAD);
  contextReceipts.get(page)?.invalidate();
  const roomUrl = providerRoomUrls[request.provider];
  if (roomUrl && BROWSER_DEAD_PAGE.test(page.url())) await page.goto(roomUrl, { waitUntil: SOURCE_TEXT_DOMCONTENTLOADED, timeout: CINEMATIC_CHAT_PLANNING_CONFIG.NAVIGATION_TIMEOUT_MS });
  else if (request.provider === AiPlanningFallbackProvider.GeminiChat && page.url().startsWith(EXTERNAL_URLS.GEMINI_CHAT)) await page.goto(EXTERNAL_URLS.GEMINI_CHAT, { waitUntil: SOURCE_TEXT_DOMCONTENTLOADED, timeout: CINEMATIC_CHAT_PLANNING_CONFIG.PAGE_READY_TIMEOUT_MS });
  else await page.reload({ waitUntil: SOURCE_TEXT_DOMCONTENTLOADED, timeout: CINEMATIC_CHAT_PLANNING_CONFIG.PAGE_READY_TIMEOUT_MS });
};
const getProviderConversationSelectors = (provider: AiPlanningFallbackProvider): { url: string } | undefined => {
  if (provider === AiPlanningFallbackProvider.GeminiChat) return { url: EXTERNAL_URLS.GEMINI_CHAT };
  if (provider === AiPlanningFallbackProvider.GrokChat) return { url: EXTERNAL_URLS.GROK_CHAT };
  if (provider === AiPlanningFallbackProvider.ChatGptUi) return { url: EXTERNAL_URLS.CHATGPT };
  if (provider === AiPlanningFallbackProvider.MetaAi) return { url: EXTERNAL_URLS.META_AI_CHAT };
  return undefined;
};
const manualCleanupFlights = new Map<AiPlanningFallbackProvider, Promise<{ closedRoomCount: number; deletedConversationCount: number; deletedAll: boolean }>>();
export const clearChatPlanningRooms = (provider: AiPlanningFallbackProvider): Promise<{ closedRoomCount: number; deletedConversationCount: number; deletedAll: boolean }> => {
  const pending = manualCleanupFlights.get(provider);
  if (pending) return pending;
  const releaseBrowser = retainGlobalBrowser();
  const flight = executeClearChatPlanningRooms(provider).finally(async () => {
    manualCleanupFlights.delete(provider);
    releaseBrowser();
    await closeChatBrowserIfIdle();
  });
  manualCleanupFlights.set(provider, flight);
  return flight;
};
const executeClearChatPlanningRooms = async (provider: AiPlanningFallbackProvider): Promise<{ closedRoomCount: number; deletedConversationCount: number; deletedAll: boolean }> => {
  const rooms = getProviderRooms(provider);
  const selectors = getProviderConversationSelectors(provider);
  if (!rooms || !selectors) throw new Error(CHAT_HISTORY_CLEANUP.UNSUPPORTED);
  const pages = [...rooms.values()];
  _.forEach([...activePlanningControllers.entries()], ([runId, runControllers]) => {
    _.forEach([...runControllers.entries()], ([workerId, record]) => {
      if (!_.isEqual(record.provider, provider)) return;
      record.controller.abort();
      runControllers.delete(workerId);
    });
    if (_.isEmpty(runControllers)) activePlanningControllers.delete(runId);
  });
  const mutexPrefix = SOURCE_TEMPLATE_SYMBOL_75(String(provider), String(CINEMATIC_CHAT_PLANNING_CONFIG.ROOM_KEY_SEPARATOR));
  _.forEach([...planningMutexes.keys()], (roomKey) => {
    if (_.startsWith(roomKey, mutexPrefix)) planningMutexes.delete(roomKey);
  });
  _.forEach([...pendingRoomResponses.keys()], (roomKey) => {
    if (_.startsWith(roomKey, mutexPrefix)) pendingRoomResponses.delete(roomKey);
  });
  await Promise.allSettled(_.map(pages, (page) => (page.isClosed() ? Promise.resolve() : page.close())));
  await delayAsync(CINEMATIC_CHAT_PLANNING_CONFIG.ROOM_DELETE_SETTLE_MS);
  let cleanupPage: Page | undefined;
  try {
    const browser = provider === AiPlanningFallbackProvider.GrokChat ? await getOrLaunchGrokBrowser(false) : await getOrLaunchProviderBrowser(provider, false);
    cleanupPage = await browser.context.newPage();
    const deletedConversationCount = await deleteProviderConversationHistory(cleanupPage, provider);
    appLog(CHAT_UI_AUTOMATION_MESSAGES.CLEANUP_ALL_ACTIVITY_DELETED(provider));
    return { closedRoomCount: pages.length, deletedConversationCount, deletedAll: true };
  } catch (error) {
    appWarn(CHAT_UI_AUTOMATION_MESSAGES.CLEANUP_ERROR(provider, _.toString(_.get(error, SOURCE_TEXT_MESSAGE, error))));
    throw error;
  } finally {
    rooms.clear();
    const pagesToClose = _.uniq(_.compact([...pages, cleanupPage]));
    await Promise.allSettled(_.map(pagesToClose, (page) => (page.isClosed() ? Promise.resolve() : page.close())));
  }
};
const activeRooms = new WeakSet<Page>();
const keepRoomActive = async (page: Page): Promise<void> => {
  if (activeRooms.has(page) || page.isClosed()) return;
  activeRooms.add(page);
  try {
    const session = await page.context().newCDPSession(page);
    await session.send(CHAT_SPEED.FOCUS_EMULATION as any, { enabled: true } as any);
    await session.send(CHAT_SPEED.LIFECYCLE as any, { state: CHAT_SPEED.ACTIVE } as any).catch(() => undefined);
  } catch {
    activeRooms.delete(page);
  }
};
const roomTimings = new WeakMap<Page, Record<string, number>>();
const markRoomTiming = (page: Page, key: string): void => {
  const marks = roomTimings.get(page) || {};
  if (marks[key] === undefined) marks[key] = Date.now();
  roomTimings.set(page, marks);
};
const writeGeminiTiming = (page: Page | undefined, request: ChatPlanningRequest, started: number, phases: Record<string, number>, ok: boolean): void => {
  const marks = (page && roomTimings.get(page)) || {};
  if (page) roomTimings.delete(page);
  const at = (value?: number) => (value ? Math.round((value - started) / 100) / 10 : undefined);
  try {
    fs.appendFileSync(
      path.join(getLogsDirectory(), CHAT_SPEED.TIMING_FILE),
      stringifyJson({
        at: new Date().toISOString(),
        artifact: request.artifactType,
        worker: request.workerId,
        model: request.model,
        ok,
        tab: at(phases.tab),
        model_ready: at(phases.model),
        uploaded: at(marks[CHAT_SPEED.MARK.UPLOADED]),
        compose: at(marks[CHAT_SPEED.MARK.COMPOSE]),
        prompt_chars: request.prompt?.length,
        written: at(marks[CHAT_SPEED.MARK.WRITTEN]),
        sent: at(marks[CHAT_SPEED.MARK.SENT]),
        first_text: at(marks[CHAT_SPEED.MARK.FIRST_TEXT]),
        done: at(phases.done),
      }) + CHAT_SPEED.NEWLINE,
    );
  } catch {}
};
const getLiveRoom = (rooms: Map<string, Page>, projectId: string): Page | undefined => {
  const room = rooms.get(projectId);
  if (room && !room.isClosed()) return room;
  rooms.delete(projectId);
  return undefined;
};
const createRoom = async (context: BrowserContext, url: string, rooms: Map<string, Page>, projectId: string, signal?: AbortSignal): Promise<Page> => {
  const provider = _.find([...manualCleanupFlights.keys()], (candidate) => _.startsWith(projectId, `${candidate}${CINEMATIC_CHAT_PLANNING_CONFIG.ROOM_KEY_SEPARATOR}`));
  if (provider) await manualCleanupFlights.get(provider);
  throwIfPlanningCancelled(signal);
  const existingRoom = getLiveRoom(rooms, projectId);
  if (existingRoom && existingRoom.context() === context) {
    await keepRoomActive(existingRoom);
    if (BROWSER_DEAD_PAGE.test(existingRoom.url())) await existingRoom.goto(url, { waitUntil: SOURCE_TEXT_DOMCONTENTLOADED, timeout: CINEMATIC_CHAT_PLANNING_CONFIG.NAVIGATION_TIMEOUT_MS });
    return existingRoom;
  }
  if (existingRoom) {
    releaseChatRoom(existingRoom);
    rooms.delete(projectId);
  }
  await pruneBlankChromePages(context).catch(() => undefined);
  const page = (url === EXTERNAL_URLS.GROK_CHAT ? undefined : claimBlankChatRoom(context)) || claimChatRoom(await context.newPage());
  try {
    throwIfPlanningCancelled(signal);
    rooms.set(projectId, page);
    await keepRoomActive(page);
    await page.goto(url, { waitUntil: SOURCE_TEXT_DOMCONTENTLOADED, timeout: CINEMATIC_CHAT_PLANNING_CONFIG.NAVIGATION_TIMEOUT_MS });
    throwIfPlanningCancelled(signal);
    return page;
  } catch (error) {
    if (!signal?.aborted && url === EXTERNAL_URLS.GEMINI_CHAT && (await geminiSessionInterruption(page))) return page;
    if (!page.isClosed()) await page.close().catch(() => undefined);
    if (page.isClosed()) rooms.delete(projectId);
    else rooms.set(projectId, page);
    throw error;
  }
};
const getLastVisibleLocator = async (page: Page, selector: string, timeoutMs: number = CINEMATIC_CHAT_PLANNING_CONFIG.PAGE_READY_TIMEOUT_MS): Promise<Locator> => {
  const candidates = page.locator(selector);
  const visibleCandidate = candidates.filter({ visible: true }).last();
  await visibleCandidate
    .waitFor({ state: SOURCE_TEXT_VISIBLE, timeout: timeoutMs })
    .then(() => true)
    .catch(() => false);
  for (let index = (await candidates.count()) - 1; index >= 0; index--) {
    const candidate = candidates.nth(index);
    if (await candidate.isVisible().catch(() => false)) return candidate;
  }
  throw Object.assign(new Error(CHAT_UI_AUTOMATION_MESSAGES.INPUT_AREA_NOT_FOUND), { [MR.MOTION_TEXT_ROOMPAGE]: page });
};
export const getChatResponseSnapshots = async (page: Page, responseSelector: string, _artifactType?: string, known?: readonly ChatResponseSnapshot[]): Promise<ChatResponseSnapshot[]> => {
  const knownText = new Map((known || []).filter((snapshot) => snapshot.identity).map((snapshot) => [snapshot.identity, snapshot.text]));
  if (responseSelector === M.RESPONSE) {
    const clickedExpandOrRaw = await page
      .locator(responseSelector)
      .evaluateAll(
        (elements, selectors) => {
          let didClick = false;
          for (const el of elements) {
            el.querySelectorAll<HTMLElement>(selectors.expandCode).forEach((btn) => {
              if (btn.getClientRects().length > 0) {
                btn.click();
                didClick = true;
              }
            });
            el.querySelectorAll<HTMLElement>(selectors.jsonRaw).forEach((btn) => {
              if (btn.getClientRects().length > 0 && /^raw$/i.test((btn.textContent || "").trim())) {
                btn.click();
                didClick = true;
              }
            });
          }
          return didClick;
        },
        { expandCode: M.EXPAND_CODE_BUTTON, jsonRaw: M.JSON_RAW_BUTTON },
      )
      .catch(() => false);
    if (clickedExpandOrRaw) await delayAsync(150);
  }
  const snapshots = await readPlanningUi(
    page
      .locator(responseSelector)
      .evaluateAll(
        (elements, browserPayload) => {
          const { ST } = browserPayload.sharedTexts;
          const { SOURCE_TEXT_HIDDEN, SOURCE_TEXT_NONE, SOURCE_TEXT_SYMBOL_16, MOTION_TEXT_EMPTY } = browserPayload.texts;
          const identityConfig = browserPayload.payload;
          const knownIds = new Set(browserPayload.knownIds);
          return elements
            .filter((element) => {
              if (elements.some((other) => other !== element && element.contains(other))) return false;
              if (!(element instanceof HTMLElement)) return false;
              const style = window.getComputedStyle(element);
              return style.visibility !== SOURCE_TEXT_HIDDEN && style.display !== SOURCE_TEXT_NONE && element.getClientRects().length > 0;
            })
            .map((element, index, visible) => {
              const identityElement = element.closest(identityConfig.selector) || element;
              const messageId = identityElement.getAttribute(identityConfig.messageIdAttribute) || MOTION_TEXT_EMPTY;
              const currentMessageId = browserPayload.currentMessageIdAttribute ? element.getAttribute(browserPayload.currentMessageIdAttribute) || MOTION_TEXT_EMPTY : MOTION_TEXT_EMPTY;
              const testId = identityElement.getAttribute(identityConfig.testIdAttribute) || identityElement.getAttribute(identityConfig.legacyTestIdAttribute) || MOTION_TEXT_EMPTY;
              const identity = messageId || currentMessageId || (testId ? testId + SOURCE_TEXT_SYMBOL_16 + index : identityElement.id);
              if (identity && index < visible.length - 1 && knownIds.has(identity)) return { identity, text: null as string | null };
              const content = browserPayload.contentSelector ? element.querySelector(browserPayload.contentSelector) || element : element;
              if (browserPayload.jsonRawButtonSelector) {
                content.querySelectorAll<HTMLElement>(browserPayload.jsonRawButtonSelector).forEach((btn) => {
                  if (/^raw$/i.test((btn.textContent || MOTION_TEXT_EMPTY).trim())) btn.click();
                });
              }
              const codeText = browserPayload.preferCodeBlocks
                ? Array.from(content.querySelectorAll(browserPayload.codeSelector))
                    .filter((block) => {
                      if (!browserPayload.filterVisibleCodeBlocks) return true;
                      if (!(block instanceof HTMLElement)) return false;
                      const blockStyle = window.getComputedStyle(block);
                      return blockStyle.visibility !== SOURCE_TEXT_HIDDEN && blockStyle.display !== SOURCE_TEXT_NONE && block.getClientRects().length > 0;
                    })
                    .map((block) => {
                      const flat = block.textContent || MOTION_TEXT_EMPTY;
                      if (flat.includes("\n") || !(block instanceof HTMLElement)) return flat;
                      const rendered = block.innerText || MOTION_TEXT_EMPTY;
                      return rendered.includes("\n") ? rendered : flat;
                    })
                    .join(ST.SOURCE_TEXT_SYMBOL_56)
                : MOTION_TEXT_EMPTY;
              const visibleText = codeText.trim() || (content instanceof HTMLElement ? content.innerText : content.textContent || MOTION_TEXT_EMPTY);
              return { identity, text: visibleText.trim() as string | null };
            });
        },
        {
          knownIds: [...knownText.keys()],
          preferCodeBlocks:
            responseSelector === CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_RESPONSE_SELECTOR ||
            responseSelector === CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_RESPONSE_SELECTOR ||
            responseSelector === D.RESPONSE ||
            responseSelector === M.RESPONSE,
          filterVisibleCodeBlocks: responseSelector === M.RESPONSE,
          contentSelector: responseSelector === CINEMATIC_CHAT_PLANNING_CONFIG.CHATGPT_RESPONSE_SELECTOR ? CINEMATIC_CHAT_PLANNING_CONFIG.CHATGPT_RESPONSE_CONTENT_SELECTOR : MR.MOTION_TEXT_EMPTY,
          currentMessageIdAttribute: responseSelector === CINEMATIC_CHAT_PLANNING_CONFIG.CHATGPT_RESPONSE_SELECTOR ? CINEMATIC_CHAT_PLANNING_CONFIG.CHATGPT_RESPONSE_ID_ATTRIBUTE : MR.MOTION_TEXT_EMPTY,
          codeSelector: responseSelector === D.RESPONSE ? D.CODE : responseSelector === M.RESPONSE ? M.CODE : C.CODE_BLOCK_SELECTOR,
          jsonRawButtonSelector: responseSelector === M.RESPONSE ? M.JSON_RAW_BUTTON : MR.MOTION_TEXT_EMPTY,
          payload: {
            selector: responseSelector === D.RESPONSE ? XRT.RESPONSE_ROW_SELECTOR : CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_IDENTITY_SELECTOR,
            messageIdAttribute: responseSelector === D.RESPONSE ? XRT.RESPONSE_ROW_ATTRIBUTE : CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_MESSAGE_ID_ATTRIBUTE,
            testIdAttribute: CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_TEST_ID_ATTRIBUTE,
            legacyTestIdAttribute: CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_LEGACY_TEST_ID_ATTRIBUTE,
          },
          texts: { SOURCE_TEXT_HIDDEN, SOURCE_TEXT_NONE, SOURCE_TEXT_SYMBOL_16, MOTION_TEXT_EMPTY: MR.MOTION_TEXT_EMPTY },
          sharedTexts: { C: { CODE_BLOCK_SELECTOR: C.CODE_BLOCK_SELECTOR }, ST: { SOURCE_TEXT_SYMBOL_56: ST.SOURCE_TEXT_SYMBOL_56 } },
        },
      )
      .catch(() => []),
    undefined,
    CINEMATIC_CHAT_PLANNING_CONFIG.UI_READ_TIMEOUT_MS,
    CINEMATIC_CHAT_PLANNING_CONFIG.UI_READ_RESPONSE,
  );
  return snapshots.map((snapshot) => ({ identity: snapshot.identity, text: snapshot.text ?? knownText.get(snapshot.identity) ?? MR.MOTION_TEXT_EMPTY }));
};
const isPlanningResponseForScenes = (text: string, expectedSceneIds: string[]): boolean => {
  if (_.isEmpty(text)) return false;
  const parsed = parseStrictRoomJson(text);
  const scenes = _.isArray(parsed) ? parsed : _.get(parsed, SOURCE_TEXT_SCENES);
  if (!_.isArray(scenes)) return false;
  const returnedSceneIds = _.map(scenes, (item) => _.toString(_.get(item, SOURCE_TEXT_ID)));
  return _.isEqual(returnedSceneIds.length, expectedSceneIds.length) && _.isEqual(_.uniq(returnedSceneIds).length, returnedSceneIds.length) && _.isEmpty(_.difference(expectedSceneIds, returnedSceneIds)) && _.isEmpty(_.difference(returnedSceneIds, expectedSceneIds));
};
const throwIfGrokRateLimited = async (page: Page, busySelector: string): Promise<void> => {
  if (busySelector === CINEMATIC_CHAT_PLANNING_CONFIG.CHATGPT_BUSY_SELECTOR) {
    const notices = await page
      .locator(CINEMATIC_CHAT_PLANNING_CONFIG.CHATGPT_USAGE_NOTICE_SELECTOR)
      .allTextContents()
      .catch(() => []);
    const composerNotices = await page
      .locator(RUNTIME_VALUES.MAIN_0D6E4079)
      .getByText(/^(?:Chúng tôi đang kiểm tra nhanh để ChatGPT|We(?:'|’)?re (?:doing |running )?a quick check to keep ChatGPT)/i)
      .filter({ visible: true })
      .allTextContents()
      .catch(() => []);
    notices.push(...composerNotices);
    if (notices.some((notice) => CINEMATIC_CHAT_PLANNING_CONFIG.CHATGPT_RATE_LIMIT_PATTERN.test(notice))) throw new Error(CINEMATIC_CHAT_PLANNING_CONFIG.CHATGPT_RATE_LIMIT_ERROR);
    return;
  }
  if (busySelector === D.BUSY) {
    await throwIfDeepSeekAccountUnavailable(page);
    const alerts = await page
      .locator(D.ALERT)
      .filter({ visible: true })
      .allTextContents()
      .catch(() => []);
    if (alerts.some((alert) => D.RATE_LIMIT.test(alert))) throw new Error(D.RATE_LIMIT_ERROR);
    return;
  }
  if (busySelector === M.BUSY) {
    const alerts = await page
      .locator(SOURCE_TEXT_ROLE_ALERT)
      .filter({ visible: true })
      .allTextContents()
      .catch(() => []);
    if (alerts.some((alert) => M.RATE_LIMIT_PATTERN.test(alert))) throw new Error(M.RATE_LIMIT_ERROR);
    return;
  }
  if (_.isEqual(busySelector, CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_BUSY_SELECTOR)) {
    const alerts = await page
      .locator(C.CLAUDE_USAGE_NOTICE_SELECTOR)
      .allTextContents()
      .catch(() => []);
    if (alerts.some((alert) => CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_RATE_LIMIT_PATTERN.test(alert))) throw new Error(CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_RATE_LIMIT_ERROR);
    return;
  }
  if (!_.isEqual(busySelector, CINEMATIC_CHAT_PLANNING_CONFIG.GROK_BUSY_SELECTOR)) return;
  const alerts = await page
    .locator(SOURCE_TEXT_ROLE_ALERT)
    .allTextContents()
    .catch(() => []);
  if (_.some(alerts, (alert) => CINEMATIC_CHAT_PLANNING_CONFIG.GROK_RATE_LIMIT_PATTERN.test(alert))) {
    throw new Error(CINEMATIC_CHAT_PLANNING_CONFIG.GROK_RATE_LIMIT_ERROR);
  }
};
const metaLastTurnError = async (page: Page): Promise<string | undefined> => {
  const turnError = page.locator(M.TURN_ITEM).last().locator(M.TURN_ERROR);
  if (!(await turnError.count().catch(() => 0))) return undefined;
  return (
    _.trim(
      (await turnError
        .first()
        .textContent()
        .catch(() => null)) || M.TURN_EMPTY,
    ) || M.TURN_ERROR
  );
};
const metaTurnFailed = async (page: Page, prompt?: string): Promise<string | undefined> => {
  const head = _.trim(prompt || M.TURN_EMPTY)
    .replace(new RegExp(M.TURN_SPACE, M.TURN_SPACE_FLAGS), M.TURN_JOIN)
    .slice(0, M.TURN_PROMPT_HEAD_CHARS);
  if (!head) return undefined;
  return page
    .evaluate(
      ({ head, source, flags, selector, space, spaceFlags, join, empty }) => {
        const pattern = new RegExp(source, flags);
        const flat = (value: string | null) => (value || empty).replace(new RegExp(space, spaceFlags), join).trim();
        let lastPrompt: Element | null = null;
        let lastError: Element | null = null;
        for (const element of Array.from(document.querySelectorAll(selector))) {
          const text = flat(element.textContent);
          if (!text) continue;
          if (text.includes(head) && !Array.from(element.children).some((child) => flat(child.textContent).includes(head))) lastPrompt = element;
          if (pattern.test(text) && element.getClientRects().length > 0 && !Array.from(element.children).some((child) => pattern.test(flat(child.textContent)))) lastError = element;
        }
        if (!lastPrompt || !lastError) return undefined;
        return lastPrompt.compareDocumentPosition(lastError) & Node.DOCUMENT_POSITION_FOLLOWING ? flat(lastError.textContent) : undefined;
      },
      { head, source: M.TURN_ERROR_PATTERN.source, flags: M.TURN_ERROR_PATTERN.flags, selector: M.TURN_SCAN_SELECTOR, space: M.TURN_SPACE, spaceFlags: M.TURN_SPACE_FLAGS, join: M.TURN_JOIN, empty: M.TURN_EMPTY },
    )
    .catch(() => undefined);
};
export const waitForStableResponse = async (page: Page, responseSelector: string, busySelector: string, initialCount: number, expectedSceneIds: string[], initialResponseSnapshots: ChatResponseSnapshot[], completionMarker?: string, artifactType?: string, requestId?: string, signal?: AbortSignal, prompt?: string, waitForSession?: () => Promise<number>, regenerating = false, thinkingStallTimeoutMs?: number): Promise<string> => {
  const startedAt = Date.now();
  let absoluteDeadline = startedAt + CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_MAX_TIMEOUT_MS;
  let activityDeadline = startedAt + CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_TIMEOUT_MS;
  const initialResponseSet = new Set(_.map(initialResponseSnapshots, (snapshot) => _.trim(snapshot.text)));
  const initialResponseIdentitySet = new Set(_.compact(_.map(initialResponseSnapshots, SOURCE_TEXT_IDENTITY)));
  const initialRequestIds = new Set(initialResponseSnapshots.map((snapshot) => normalizeCinematicArtifactIdentity(chatResponseIdentity(snapshot.text).requestId)).filter(Boolean));
  let previousText: string = MR.MOTION_TEXT_EMPTY;
  let stablePolls = 0;
  let lastResponseCount = initialCount;
  let lastCandidateLength = 0;
  let lastBusyState = false;
  let lastIdentityMatch = false;
  let lastObservedResponseCount = initialCount;
  let lastObservedCandidate: string = MR.MOTION_TEXT_EMPTY;
  let busyWaitLogged = false;
  let lastJsonCandidate: string = MR.MOTION_TEXT_EMPTY;
  let regenerationObserved = false;
  const recoverDeepSeek = busySelector === D.BUSY ? createDeepSeekRetryRecovery(page, prompt, signal) : undefined;
  while (Date.now() < absoluteDeadline) {
    throwIfPlanningCancelled(signal);
    if (page.isClosed()) throw new Error(AIR.CLOSED);
    const pausedMs = (await waitForSession?.()) || 0;
    absoluteDeadline += pausedMs;
    activityDeadline += pausedMs;
    if (responseSelector === CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_RESPONSE_SELECTOR && /^https?:/.test(page.url()) && new URL(page.url()).origin !== new URL(EXTERNAL_URLS.GEMINI_CHAT).origin) {
      const error = Object.assign(new Error(`${RT_MAINTENANCE.PHONG_GEMINI_DA_CHUYEN_SANG}${new URL(page.url()).origin}${RT_MAINTENANCE.GIU_YEU_CAU_CU_DE_DOC_LAI_KHONG_GUI_LAP}`), {
        code: CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_TIMEOUT_CODE,
        diagnostics: { responseCount: lastObservedResponseCount, initialCount, candidateChars: lastJsonCandidate.length, busy: lastBusyState, identityMatch: !!lastJsonCandidate, elapsedMs: Date.now() - startedAt, lastCandidate: lastJsonCandidate, unexpectedOrigin: new URL(page.url()).origin },
      });
      Object.defineProperty(error, MOTION_TEXT_ROOMPAGE, { value: page, enumerable: false });
      throw error;
    }
    await throwIfGrokRateLimited(page, busySelector);
    if (await page.getByText(CINEMATIC_CHAT_PLANNING_CONFIG.PROMPT_LIMIT_MESSAGE_PATTERN).filter({ visible: true }).count()) throw new Error(CINEMATIC_CHAT_PLANNING_CONFIG.PROMPT_LIMIT_RESPONSE_ERROR);
    if (await recoverDeepSeek?.()) {
      stablePolls = 0;
      activityDeadline = Math.min(absoluteDeadline, Date.now() + CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_ACTIVITY_GRACE_MS);
      await delayAsync(CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_POLL_MS);
      continue;
    }
    const alertLocator = responseSelector === CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_RESPONSE_SELECTOR ? page.locator(SOURCE_TEXT_ROLE_ALERT).or(page.locator(CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_ERROR_SNACKBAR_SELECTOR)) : page.locator(SOURCE_TEXT_ROLE_ALERT);
    const visibleAlerts = await alertLocator
      .filter({ visible: true })
      .allTextContents()
      .catch(() => []);
    const providerErrorAlert = _.find(visibleAlerts, (alert) => CINEMATIC_CHAT_PLANNING_CONFIG.PROVIDER_ERROR_RESPONSE_PATTERN.test(alert));
    const metaTurnError = busySelector === M.BUSY ? (await metaLastTurnError(page)) || (await metaTurnFailed(page, prompt)) : undefined;
    const responseSnapshots = await getChatResponseSnapshots(page, responseSelector, artifactType, initialResponseSnapshots);
    const count = responseSnapshots.length;
    const responseTexts = _.map(responseSnapshots, SOURCE_TEXT_TEXT);
    if (regenerating) {
      const busy = await page.locator(busySelector).filter({ visible: true }).count();
      if (busy || responseSnapshots.length < initialCount || responseSnapshots.some((snapshot) => !initialResponseSnapshots.some((initial) => initial.identity === snapshot.identity && initial.text === snapshot.text))) regenerationObserved = true;
    }
    const lastResponse = _.trim(_.last(responseTexts) || MR.MOTION_TEXT_EMPTY);
    const changedLastResponse = !_.isEmpty(lastResponse) && !initialResponseSet.has(lastResponse) ? lastResponse : MR.MOTION_TEXT_EMPTY;
    const newResponseTexts = count > initialCount ? _.slice(responseTexts, initialCount) : [];
    const responsesNotPresentBeforeSubmission = _.filter(responseTexts, (value) => !_.isEmpty(value) && !initialResponseSet.has(value));
    const responsesWithNewIdentity = _.map(
      _.filter(responseSnapshots, (snapshot) => !_.isEmpty(snapshot.identity) && !initialResponseIdentitySet.has(snapshot.identity)),
      SOURCE_TEXT_TEXT,
    );
    const freshResponses = newResponseTexts.length ? newResponseTexts : responsesWithNewIdentity.length ? responsesWithNewIdentity : regenerating && regenerationObserved ? [lastResponse] : [...responsesNotPresentBeforeSubmission, changedLastResponse];
    const normalizedExpectedRequestId = normalizeCinematicArtifactIdentity(requestId);
    const responseCandidates = _.uniq(_.compact(freshResponses)).filter((candidate) => {
      const identity = normalizeCinematicArtifactIdentity(chatResponseIdentity(candidate).requestId);
      return !identity || identity === normalizedExpectedRequestId || !initialRequestIds.has(identity);
    });
    const matchingJsonResponse = _.findLast(responseCandidates, (candidate) => {
      const parsedCandidate = parseStrictRoomJson(candidate, artifactType);
      if (_.isUndefined(parsedCandidate)) return false;
      const returnedArtifactType = _.trim(_.toString(_.get(parsedCandidate, SOURCE_TEXT_ARTIFACTTYPE)));
      const returnedRequestId = normalizeCinematicArtifactIdentity(_.get(parsedCandidate, SOURCE_TEXT_REQUESTID));
      return (_.isEmpty(artifactType) || _.isEqual(returnedArtifactType, artifactType)) && (_.isEmpty(normalizedExpectedRequestId) || _.isEqual(returnedRequestId, normalizedExpectedRequestId));
    });
    const matchingRawResponse = _.findLast(responseCandidates, (candidate) => {
      const identity = chatResponseIdentity(candidate);
      return !!normalizedExpectedRequestId && normalizeCinematicArtifactIdentity(identity.requestId) === normalizedExpectedRequestId && (!artifactType || identity.artifactType === artifactType);
    });
    const parseableJsonResponse = _.findLast(responseCandidates, (candidate) => !_.isUndefined(parseStrictRoomJson(candidate, artifactType)));
    const selectedResponse = matchingJsonResponse || matchingRawResponse || _.last(responseCandidates) || MR.MOTION_TEXT_EMPTY;
    if (matchingJsonResponse || (!normalizedExpectedRequestId && parseableJsonResponse)) lastJsonCandidate = matchingJsonResponse || parseableJsonResponse!;
    const latestText = selectedResponse;
    const isBusy = await page
      .locator(busySelector)
      .filter({ visible: true })
      .count()
      .then((visibleCount) => visibleCount > 0)
      .catch(() => false);
    const responseProgressed = count > lastObservedResponseCount || (!_.isEmpty(latestText) && !_.isEqual(latestText, lastObservedCandidate));
    if (providerErrorAlert && !isBusy && !parseableJsonResponse && (!regenerating || regenerationObserved)) {
      await writeMusicDiagnostic(SOURCE_TEXT_CHAT_PROVIDER_ALERT, { runId: requestId ? createHash(SOURCE_TEXT_SHA256).update(requestId).digest(SOURCE_TEXT_HEX).slice(0, 12) : undefined, stage: artifactType, errorMessage: providerErrorAlert });
      throw _.assign(new Error(CINEMATIC_CHAT_PLANNING_CONFIG.PROVIDER_ERROR_RESPONSE_ERROR), { diagnostics: { source: MOTION_TEXT_ALERT, busy: false, elapsedMs: Date.now() - startedAt, lastCandidate: _.toString(providerErrorAlert) } });
    }
    if (metaTurnError && !parseableJsonResponse) {
      await writeMusicDiagnostic(SOURCE_TEXT_CHAT_PROVIDER_ALERT, { runId: requestId ? createHash(SOURCE_TEXT_SHA256).update(requestId).digest(SOURCE_TEXT_HEX).slice(0, 12) : undefined, stage: artifactType, errorMessage: metaTurnError, busy: isBusy });
      throw _.assign(new Error(CINEMATIC_CHAT_PLANNING_CONFIG.PROVIDER_ERROR_RESPONSE_ERROR), { diagnostics: { source: MOTION_TEXT_ALERT, busy: false, elapsedMs: Date.now() - startedAt, lastCandidate: metaTurnError } });
    }
    if (responseSelector === CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_RESPONSE_SELECTOR && !isBusy && !parseableJsonResponse && count <= initialCount && Date.now() - startedAt > CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_TURN_CHECK_MS && (await geminiTurnLost(page))) throw new Error(CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_TURN_LOST_ERROR);
    if (responseProgressed || isBusy) {
      activityDeadline = _.min([absoluteDeadline, Date.now() + CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_ACTIVITY_GRACE_MS]) || absoluteDeadline;
    }
    if (
      thinkingStallTimeoutMs &&
      thinkingStallTimeoutMs > 0 &&
      Date.now() - startedAt >= thinkingStallTimeoutMs &&
      !parseableJsonResponse &&
      !latestText.includes("{") &&
      (_.isEmpty(_.trim(latestText)) || CINEMATIC_CHAT_PLANNING_CONFIG.THINKING_PLACEHOLDER_PATTERN.test(_.trim(latestText)))
    ) {
      if (isBusy) {
        await page
          .locator(busySelector)
          .filter({ visible: true })
          .first()
          .click({ timeout: 2000 })
          .catch(_.noop);
      }
      throw _.assign(new Error(CINEMATIC_CHAT_PLANNING_CONFIG.THINKING_STALL_ERROR), {
        diagnostics: {
          responseCount: count,
          initialCount,
          candidateChars: latestText.length,
          busy: isBusy,
          identityMatch: false,
          elapsedMs: Date.now() - startedAt,
          lastCandidate: latestText,
        },
      });
    }
    if (isBusy && !busyWaitLogged && Date.now() - startedAt >= CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_TIMEOUT_MS) {
      busyWaitLogged = true;
      appLog(CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_BUSY_WAIT_LOG);
    }
    lastObservedResponseCount = count;
    lastObservedCandidate = latestText;
    const parsedLatest = parseStrictRoomJson(latestText, artifactType);
    const returnedCompletionMarker = _.trim(_.toString(_.get(parsedLatest, SOURCE_TEXT_COMPLETIONMARKER)));
    const returnedArtifactType = _.trim(_.toString(_.get(parsedLatest, SOURCE_TEXT_ARTIFACTTYPE)));
    const returnedRequestId = normalizeCinematicArtifactIdentity(_.get(parsedLatest, SOURCE_TEXT_REQUESTID));
    const hasRequiredCompletionMarker = _.isEmpty(completionMarker) || _.isEqual(returnedCompletionMarker, completionMarker);
    const hasRequiredArtifactIdentity = (_.isEmpty(artifactType) || _.isEqual(returnedArtifactType, artifactType)) && (_.isEmpty(normalizedExpectedRequestId) || _.isEqual(returnedRequestId, normalizedExpectedRequestId));
    const belongsToCurrentRequest = (_.isEmpty(expectedSceneIds) || isPlanningResponseForScenes(latestText, expectedSceneIds)) && hasRequiredCompletionMarker && hasRequiredArtifactIdentity;
    lastResponseCount = count;
    lastCandidateLength = latestText.length;
    lastBusyState = isBusy;
    lastIdentityMatch = belongsToCurrentRequest;
    const isCompleteJson = !_.isUndefined(parsedLatest);
    const isRefusal = !isCompleteJson && CINEMATIC_CHAT_PLANNING_CONFIG.REFUSAL_RESPONSE_PATTERN.test(latestText);
    if (latestText) markRoomTiming(page, CHAT_SPEED.MARK.FIRST_TEXT);
    if ((_.gte(latestText.length, CINEMATIC_CHAT_PLANNING_CONFIG.MIN_RESPONSE_CHARACTERS) || isRefusal) && !isBusy) {
      stablePolls = _.isEqual(latestText, previousText) ? _.add(stablePolls, 1) : 0;
      previousText = latestText;
      if (_.gte(stablePolls, isCompleteJson && belongsToCurrentRequest ? CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_STABLE_POLLS_MATCHED : CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_STABLE_POLLS)) {
        if (isRefusal && !_.isEmpty(responseCandidates)) {
          throw _.assign(new Error(CINEMATIC_CHAT_PLANNING_CONFIG.REFUSAL_RESPONSE_ERROR), { diagnostics: { responseCount: count, initialCount, candidateChars: latestText.length, busy: false, identityMatch: false, elapsedMs: Date.now() - startedAt, lastCandidate: latestText } });
        }
        const mayUseUnmarkedJsonFallback = (_.isEmpty(expectedSceneIds) && _.isEmpty(completionMarker) && _.isEmpty(artifactType) && _.isEmpty(normalizedExpectedRequestId) && isCompleteJson);
        if (isCompleteJson && (belongsToCurrentRequest || mayUseUnmarkedJsonFallback)) {
          if (!belongsToCurrentRequest) {
            appWarn(CHAT_UI_AUTOMATION_MESSAGES.PLANNING_RAW_CONTRACT_FALLBACK(_.join(expectedSceneIds, SOURCE_TEXT_SYMBOL_4) || SOURCE_TEXT_NOT_REQUIRED, completionMarker || SOURCE_TEXT_NOT_REQUIRED));
          }
          appLog(CHAT_UI_AUTOMATION_MESSAGES.PLANNING_RESPONSE_COMPLETE(latestText.length));
          await writeMusicDiagnostic(SOURCE_TEXT_CHAT_RESPONSE_UI_CONFIRMED, { runId: requestId ? createHash(SOURCE_TEXT_SHA256).update(requestId).digest(SOURCE_TEXT_HEX).slice(0, 12) : undefined, stage: artifactType, responseChars: latestText.length, stablePolls, elapsedMs: Date.now() - startedAt, identityMatch: belongsToCurrentRequest });
          return jsonUtils.safeStringify(parsedLatest);
        }
        if (!isCompleteJson && CINEMATIC_CHAT_PLANNING_CONFIG.PROVIDER_ERROR_RESPONSE_PATTERN.test(latestText) && latestText.length < CINEMATIC_CHAT_PLANNING_CONFIG.PROVIDER_ERROR_MAX_CHARS) {
          await writeMusicDiagnostic(SOURCE_TEXT_CHAT_PROVIDER_RESPONSE_ERROR, { stage: artifactType, errorMessage: latestText });
          throw _.assign(new Error(CINEMATIC_CHAT_PLANNING_CONFIG.PROVIDER_ERROR_RESPONSE_ERROR), { diagnostics: { source: MOTION_TEXT_RESPONSE, responseCount: count, initialCount, candidateChars: latestText.length, elapsedMs: Date.now() - startedAt, lastCandidate: latestText } });
        }
        if (!isCompleteJson && !_.isEmpty(responseCandidates) && stablePolls >= CINEMATIC_CHAT_PLANNING_CONFIG.INVALID_RESPONSE_STABLE_POLLS) {
          appWarn(CINEMATIC_CHAT_PLANNING_CONFIG.INVALID_JSON_RESPONSE_PREVIEW_LOG(_.truncate(latestText, { length: 800 })));
          if (CINEMATIC_CHAT_PLANNING_CONFIG.PROVIDER_ERROR_RESPONSE_PATTERN.test(latestText)) {
            await writeMusicDiagnostic(SOURCE_TEXT_CHAT_PROVIDER_RESPONSE_ERROR, { stage: artifactType, errorMessage: latestText });
            throw _.assign(new Error(CINEMATIC_CHAT_PLANNING_CONFIG.PROVIDER_ERROR_RESPONSE_ERROR), { diagnostics: { source: MOTION_TEXT_RESPONSE, responseCount: count, initialCount, candidateChars: latestText.length, elapsedMs: Date.now() - startedAt, lastCandidate: latestText } });
          }
          throw _.assign(new Error(CINEMATIC_CHAT_PLANNING_CONFIG.INVALID_JSON_RESPONSE_ERROR), { diagnostics: { responseCount: count, initialCount, candidateChars: latestText.length, busy: isBusy, identityMatch: false, elapsedMs: Date.now() - startedAt, lastCandidate: latestText } });
        }
        if (isCompleteJson && !_.isEmpty(responseCandidates) && stablePolls >= CINEMATIC_CHAT_PLANNING_CONFIG.INVALID_RESPONSE_STABLE_POLLS) {
          throw _.assign(new Error(CINEMATIC_CHAT_PLANNING_CONFIG.INVALID_RESPONSE_ERROR), { diagnostics: { responseCount: count, initialCount, candidateChars: latestText.length, busy: isBusy, identityMatch: false, elapsedMs: Date.now() - startedAt, lastCandidate: latestText } });
        }
      }
    } else {
      stablePolls = 0;
      previousText = latestText;
    }
    if (!isBusy && Date.now() >= activityDeadline) break;
    if (
      !isBusy &&
      page.url().includes(CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_HOST) &&
      Date.now() - startedAt >= CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_USER_TURN_WAIT_MS * 2 &&
      (!CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_CHAT_URL.test(page.url()) ||
        (count === 0 &&
          !(await page
            .locator(CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_USER_TURN_SELECTOR)
            .filter({ visible: true })
            .count()
            .catch(() => 1))))
    )
      break;
    if (!isBusy && count === initialCount && !regenerationObserved && _.isEmpty(responseCandidates) && Date.now() - startedAt >= CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_TIMEOUT_MS) break;
    await delayAsync(isBusy ? CHAT_SPEED.BUSY_POLL_MS : CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_POLL_MS);
  }
  appWarn(CHAT_UI_AUTOMATION_MESSAGES.PLANNING_RESPONSE_TIMEOUT_LOG(lastResponseCount, initialCount, lastCandidateLength, lastBusyState, lastIdentityMatch, completionMarker || SOURCE_TEXT_NOT_REQUIRED));
  await page.screenshot({ path: path.join(getLogsDirectory(), CHAT_SPEED.TIMEOUT_SHOT), type: "jpeg", quality: 60, fullPage: false }).catch(_.noop);
  await writeMusicDiagnostic(SOURCE_TEXT_CHAT_RESPONSE_TIMEOUT, { runId: requestId ? createHash(SOURCE_TEXT_SHA256).update(requestId).digest(SOURCE_TEXT_HEX).slice(0, 12) : undefined, stage: artifactType, responseCount: lastResponseCount, candidateChars: lastCandidateLength, busy: lastBusyState, identityMatch: lastIdentityMatch, elapsedMs: Date.now() - startedAt });
  const timeoutError = new Error(CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_TIMEOUT_MESSAGE);
  Object.defineProperty(timeoutError, MOTION_TEXT_ROOMPAGE, { value: page, enumerable: false });
  _.assign(timeoutError, { code: CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_TIMEOUT_CODE, diagnostics: { responseCount: lastResponseCount, initialCount, candidateChars: lastCandidateLength, busy: lastBusyState, identityMatch: lastIdentityMatch, elapsedMs: Date.now() - startedAt, lastCandidate: lastJsonCandidate || lastObservedCandidate } });
  throw timeoutError;
};
const isPendingResponseForRequest = (pendingResponse: PendingRoomResponse, page: Page, expectedSceneIds: string[], completionMarker?: string, artifactType?: string, requestId?: string): boolean =>
  _.isEqual(pendingResponse.page, page) &&
  !page.isClosed() &&
  _.isEqual(pendingResponse.expectedSceneIds, expectedSceneIds) &&
  _.isEqual(pendingResponse.completionMarker || MR.MOTION_TEXT_EMPTY, completionMarker || MR.MOTION_TEXT_EMPTY) &&
  _.isEqual(pendingResponse.artifactType || MR.MOTION_TEXT_EMPTY, artifactType || MR.MOTION_TEXT_EMPTY) &&
  _.isEqual(normalizeCinematicArtifactIdentity(pendingResponse.requestId), normalizeCinematicArtifactIdentity(requestId));
const isResponseTimeoutError = (error: unknown): boolean => _.isEqual(_.toString(_.get(error, SOURCE_TEXT_CODE)), CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_TIMEOUT_CODE);
const setLocalFilePathsViaCdp = async (page: Page, filePaths: string[]): Promise<boolean> => {
  if (_.isEmpty(filePaths)) return false;
  const session = await page
    .context()
    .newCDPSession(page)
    .catch(() => null);
  if (!session) return false;
  try {
    await session.send(CINEMATIC_CHAT_PLANNING_CONFIG.CDP_DOM_ENABLE as any);
    const { nodes } = await session.send(CINEMATIC_CHAT_PLANNING_CONFIG.CDP_DOM_GET_FLATTENED_DOCUMENT as any, { depth: -1, pierce: true });
    const fileInputNode = _.findLast(nodes, (node) => {
      if (!_.isEqual(_.toUpper(node.nodeName), CINEMATIC_CHAT_PLANNING_CONFIG.CDP_INPUT_TAG_NAME)) return false;
      const attributes = _.chunk(node.attributes || [], 2);
      return _.some(attributes, ([name, value]) => _.isEqual(_.toLower(String(name)), CINEMATIC_CHAT_PLANNING_CONFIG.CDP_INPUT_TYPE_ATTR) && _.isEqual(_.toLower(String(value)), CINEMATIC_CHAT_PLANNING_CONFIG.CDP_INPUT_FILE_VALUE));
    });
    if (!fileInputNode?.backendNodeId) return false;
    await session.send(CINEMATIC_CHAT_PLANNING_CONFIG.CDP_DOM_SET_FILE_INPUT_FILES as any, { files: filePaths, backendNodeId: fileInputNode.backendNodeId });
    return true;
  } catch {
    return false;
  } finally {
    await session.detach().catch(() => undefined);
  }
};
const clearQueuedRoomAttachments = async (page: Page, scopedComposer?: Locator, removeSelector: string = CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_REMOVE_ATTACHMENT_SELECTOR): Promise<void> => {
  const removableAttachments = scopedComposer ? scopedComposer.locator(removeSelector) : page.locator(CINEMATIC_CHAT_PLANNING_CONFIG.ATTACHMENT_REMOVABLE_BUTTON_SELECTOR);
  for (let index = (await removableAttachments.count().catch(() => 0)) - 1; index >= 0; index--) {
    await removableAttachments
      .nth(index)
      .click({ timeout: 5000 })
      .catch(() => undefined);
  }
  if (scopedComposer && (await removableAttachments.filter({ visible: true }).count())) throw new Error(removeSelector === D.REMOVE ? D.UPLOAD_NOT_READY : removeSelector === geminiUploadPolicy.remove ? geminiUploadPolicy.notReadyError : removeSelector === chatGptUploadPolicy.remove ? chatGptUploadPolicy.notReadyError : CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_UPLOAD_NOT_READY_ERROR);
};
const attachRoomFiles = async (page: Page, attachments: ChatRoomAttachment[], artifactType?: string, scopedComposer?: Locator, removeSelector?: string, signal?: AbortSignal): Promise<void> => {
  const allowLocalFileFallback = Boolean(scopedComposer) || artifactType === SOURCE_TEXT_MUSIC_MIXER_RANKING;
  const localFilePaths = _.compact(_.map(attachments, SOURCE_TEXT_PATH));
  const usesOnlyLocalPaths = _.size(localFilePaths) === _.size(attachments);
  const geminiFiles = scopedComposer && removeSelector === geminiUploadPolicy.remove ? await geminiLocalFiles(attachments) : undefined;
  if (geminiFiles && scopedComposer) {
    throwIfPlanningCancelled(signal);
    const uploadStartedAt = Date.now();
    const method = await attachGeminiLocalFiles(page, scopedComposer, geminiFiles, signal);
    await writeMusicDiagnostic(RT_SERVER.CHAT_ATTACHMENT_TRANSPORT_COMPLETED, { stage: artifactType, attachmentCount: attachments.length, uploadMethod: method, elapsedMs: Date.now() - uploadStartedAt });
    return;
  }
  const inputFiles = usesOnlyLocalPaths ? localFilePaths : await Promise.all(_.map(attachments, async (attachment) => ({ name: attachment.path ? basename(attachment.path) : attachment.name, mimeType: attachment.mimeType, buffer: attachment.path ? await readFile(attachment.path) : (attachment.buffer as Buffer) })));
  await clearQueuedRoomAttachments(page, scopedComposer, removeSelector);
  let uploaded = false;
  let lastUploadError: unknown;
  const fileInputs = (scopedComposer || page).locator(SOURCE_TEXT_INPUT_TYPE_FILE);
  if (usesOnlyLocalPaths && !scopedComposer) uploaded = await setLocalFilePathsViaCdp(page, localFilePaths);
  if (!uploaded && (!usesOnlyLocalPaths || allowLocalFileFallback))
    for (let index = 0; index < (await fileInputs.count().catch(() => 0)); index++) {
      try {
        await fileInputs.nth(index).setInputFiles(inputFiles as any);
        uploaded = true;
        break;
      } catch (error) {
        lastUploadError = error;
      }
    }
  if (!uploaded) {
    const attachmentScope = scopedComposer || page;
    const attachmentButton = attachmentScope.getByRole(SOURCE_TEXT_BUTTON, { name: CINEMATIC_CHAT_PLANNING_CONFIG.ATTACHMENT_BUTTON_NAME_PATTERN }).or(attachmentScope.locator(CINEMATIC_CHAT_PLANNING_CONFIG.ATTACHMENT_BUTTON_SELECTOR)).filter({ visible: true }).last();
    let chooser = await Promise.all([
      page.waitForEvent(SOURCE_TEXT_FILECHOOSER, { timeout: CINEMATIC_CHAT_PLANNING_CONFIG.ROOM_DELETE_ACTION_TIMEOUT_MS }).catch(() => null),
      attachmentButton.click().catch((error) => {
        lastUploadError = error;
      }),
    ]).then(([fileChooser]) => fileChooser);
    if (!chooser) {
      const revealedFileInputs = page.locator(SOURCE_TEXT_INPUT_TYPE_FILE);
      if (usesOnlyLocalPaths && !scopedComposer) uploaded = await setLocalFilePathsViaCdp(page, localFilePaths);
      if (!uploaded && (!usesOnlyLocalPaths || allowLocalFileFallback))
        for (let index = 0; index < (await revealedFileInputs.count().catch(() => 0)); index++) {
          try {
            await revealedFileInputs.nth(index).setInputFiles(inputFiles as any);
            uploaded = true;
            break;
          } catch (error) {
            lastUploadError = error;
          }
        }
    }
    if (!chooser && !uploaded) {
      const uploadMenuItem = page
        .getByRole(SOURCE_TEXT_MENUITEM, { name: CINEMATIC_CHAT_PLANNING_CONFIG.UPLOAD_FILE_MENU_NAME_PATTERN })
        .or(page.getByRole(SOURCE_TEXT_BUTTON, { name: CINEMATIC_CHAT_PLANNING_CONFIG.ATTACHMENT_MENU_ITEM_NAME_PATTERN }))
        .filter({ visible: true })
        .last();
      if (await uploadMenuItem.count().catch(() => 0))
        chooser = await Promise.all([
          page.waitForEvent(SOURCE_TEXT_FILECHOOSER, { timeout: CINEMATIC_CHAT_PLANNING_CONFIG.ROOM_DELETE_ACTION_TIMEOUT_MS }).catch(() => null),
          uploadMenuItem.click().catch((error) => {
            lastUploadError = error;
          }),
        ]).then(([fileChooser]) => fileChooser);
    }
    if (chooser && !uploaded) {
      if (usesOnlyLocalPaths && !scopedComposer) uploaded = await setLocalFilePathsViaCdp(page, localFilePaths);
      if (!uploaded && (!usesOnlyLocalPaths || allowLocalFileFallback))
        try {
          await chooser.setFiles(inputFiles);
          uploaded = true;
        } catch (error) {
          lastUploadError = error;
        }
    }
  }
  if (!uploaded) throw new Error(MOTION_TEMPLATE_SYMBOL_12(SOURCE_TEMPLATE_SYMBOL_86(String(CINEMATIC_CHAT_PLANNING_CONFIG.ATTACHMENT_FALLBACK_ERROR_PREFIX)), SOURCE_TEMPLATE_SYMBOL_86(String(_.toString(_.get(lastUploadError, SOURCE_TEXT_MESSAGE, MR.MOTION_TEXT_EMPTY))))).trim());
  if (scopedComposer) await page.keyboard.press(SOURCE_TEXT_ESCAPE);
};
const getComposerReadings = async (input: Locator, signal?: AbortSignal): Promise<string[]> => {
  return readPlanningUi(
    input.evaluate((element, empty) => [element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement ? element.value : empty, element.textContent || empty], MR.MOTION_TEXT_EMPTY, { timeout: CINEMATIC_CHAT_PLANNING_CONFIG.UI_READ_TIMEOUT_MS }),
    signal,
    CINEMATIC_CHAT_PLANNING_CONFIG.UI_READ_TIMEOUT_MS,
    CINEMATIC_CHAT_PLANNING_CONFIG.UI_READ_COMPOSER,
  );
};
const getComposerText = async (input: Locator): Promise<string> => _.trim(_.maxBy(await getComposerReadings(input), (text) => text.length) || MR.MOTION_TEXT_EMPTY);
const waitForSendButtonReady = async (sendButtons: Locator[], timeoutMs: number, signal?: AbortSignal, page?: Page, busySelector?: string): Promise<Locator | null> => {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    throwIfPlanningCancelled(signal);
    if (page && busySelector) await throwIfGrokRateLimited(page, busySelector);
    for (const sendButton of sendButtons) {
      if ((await sendButton.count().catch(() => 0)) > 0 && (await sendButton.isVisible().catch(() => false)) && (await sendButton.isEnabled().catch(() => false))) return sendButton;
    }
    await delayAsync(CINEMATIC_CHAT_PLANNING_CONFIG.SUBMISSION_POLL_MS);
  }
  return null;
};
const waitForSubmissionConfirmation = async (input: Locator, page: Page, responseSelector: string, initialResponseSnapshots: ChatResponseSnapshot[], timeoutMs: number, signal?: AbortSignal): Promise<boolean> => {
  const startedAt = Date.now();
  const initialResponseTexts = new Set(_.map(initialResponseSnapshots, (snapshot) => _.trim(snapshot.text)));
  const initialResponseIds = new Set(_.compact(_.map(initialResponseSnapshots, SOURCE_TEXT_IDENTITY)));
  while (Date.now() - startedAt < timeoutMs) {
    throwIfPlanningCancelled(signal);
    if (responseSelector === D.RESPONSE) await throwIfDeepSeekAccountUnavailable(page);
    const responseSnapshots = await getChatResponseSnapshots(page, responseSelector).catch(() => []);
    if (responseSnapshots.length > initialResponseSnapshots.length || _.some(responseSnapshots, (snapshot) => (!_.isEmpty(snapshot.identity) && !initialResponseIds.has(snapshot.identity)) || (!_.isEmpty(_.trim(snapshot.text)) && !initialResponseTexts.has(_.trim(snapshot.text))))) return true;
    if (!(await input.isVisible().catch(() => false))) {
      await delayAsync(CINEMATIC_CHAT_PLANNING_CONFIG.SUBMISSION_POLL_MS);
      continue;
    }
    const composerIsEmpty = (await getComposerText(input)).length <= CINEMATIC_CHAT_PLANNING_CONFIG.COMPOSER_EMPTY_MAX_CHARACTERS;
    if (composerIsEmpty) return true;
    await delayAsync(CINEMATIC_CHAT_PLANNING_CONFIG.SUBMISSION_POLL_MS);
  }
  return false;
};
const waitGeminiUserTurn = async (page: Page, before: number, signal?: AbortSignal, initialResponseCount = 0): Promise<boolean> => {
  const deadline = Date.now() + CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_USER_TURN_WAIT_MS;
  while (Date.now() < deadline) {
    throwIfPlanningCancelled(signal);
    const [turnCount, busyCount, responseCount] = await Promise.all([
      page
        .locator(CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_USER_TURN_SELECTOR)
        .count()
        .catch(() => 0),
      page
        .locator(CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_BUSY_SELECTOR)
        .filter({ visible: true })
        .count()
        .catch(() => 0),
      page
        .locator(CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_RESPONSE_SELECTOR)
        .count()
        .catch(() => 0),
    ]);
    if (turnCount > before || busyCount > 0 || responseCount > initialResponseCount) return true;
    await delayAsync(CINEMATIC_CHAT_PLANNING_CONFIG.SUBMISSION_POLL_MS);
  }
  return false;
};
const sentTurnStart = new WeakMap<Page, { start: string; previous?: string }>();
const geminiTurnLost = async (page: Page): Promise<boolean> => {
  const sent = sentTurnStart.get(page);
  if (!sent?.previous) return false;
  const last = await page
    .locator(CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_USER_TURN_SELECTOR)
    .filter({ visible: true })
    .last()
    .innerText({ timeout: 2000 })
    .catch(() => null);
  const text = last === null ? "" : normalizeChatComposerText(last);
  return !!text && !text.includes(sent.start) && text.includes(sent.previous);
};
const geminiChatVanished = async (request: ChatPlanningRoomIdentity): Promise<boolean> => {
  if (request.provider !== AiPlanningFallbackProvider.GeminiChat) return false;
  const page = getProviderRooms(request.provider)?.get(getPlanningRoomKey(request));
  if (!page || page.isClosed()) return false;
  if (!CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_CHAT_URL.test(page.url())) return true;
  const turns = await page
    .locator(CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_USER_TURN_SELECTOR)
    .filter({ visible: true })
    .count()
    .catch(() => 1);
  const answers = await page
    .locator(CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_RESPONSE_SELECTOR)
    .filter({ visible: true })
    .count()
    .catch(() => 1);
  return (turns === 0 && answers === 0) || (await geminiTurnLost(page));
};
const composerGates = new Map<string, Promise<void>>();
const withComposerGate = async <T>(key: string, signal: AbortSignal | undefined, fn: () => Promise<T>): Promise<T> => {
  const previous = composerGates.get(key) || Promise.resolve();
  let release: () => void = _.noop;
  const current = new Promise<void>((resolve) => (release = resolve));
  composerGates.set(key, current);
  try {
    await previous;
    throwIfPlanningCancelled(signal);
    return await fn();
  } finally {
    release();
    if (composerGates.get(key) === current) composerGates.delete(key);
  }
};
const uiActionCap = (chars: number): number => Math.min(CINEMATIC_CHAT_PLANNING_CONFIG.UI_ACTION_MAX_MS, CINEMATIC_CHAT_PLANNING_CONFIG.UI_ACTION_BASE_MS + chars * CINEMATIC_CHAT_PLANNING_CONFIG.UI_ACTION_PER_CHAR_MS);
const waitPageResponsive = async (page: Page, signal?: AbortSignal, deadline: number = Date.now() + CINEMATIC_CHAT_PLANNING_CONFIG.UI_RESPONSIVE_MAX_MS): Promise<void> => {
  const startedAt = Date.now();
  let warned = false;
  while (Date.now() < Math.min(deadline, startedAt + CINEMATIC_CHAT_PLANNING_CONFIG.UI_RESPONSIVE_MAX_MS)) {
    throwIfPlanningCancelled(signal);
    const answered = await Promise.race([
      page
        .evaluate(() => true)
        .then(() => true)
        .catch(() => false),
      delayAsync(CINEMATIC_CHAT_PLANNING_CONFIG.UI_PROBE_MS).then(() => false),
    ]);
    if (answered) return;
    if (!warned) {
      appLog(CINEMATIC_CHAT_PLANNING_CONFIG.UI_BUSY_LOG(Date.now() - startedAt));
      warned = true;
    }
  }
  throw Object.assign(new Error(CINEMATIC_CHAT_PLANNING_CONFIG.UI_READ_TIMEOUT_ERROR), { name: CINEMATIC_CHAT_PLANNING_CONFIG.UI_READ_TIMEOUT_NAME(CINEMATIC_CHAT_PLANNING_CONFIG.UI_READ_RESPONSIVENESS) });
};
const waitComposerFilled = async (input: Locator, prompt: string, directive: string, requestId: string | undefined, deadline: number, settled: () => boolean, signal?: AbortSignal): Promise<boolean> => {
  let afterSettle = 0;
  while (Date.now() < deadline) {
    throwIfPlanningCancelled(signal);
    if (assessChatComposerContent(prompt, directive, requestId, await getComposerReadings(input, signal)).valid) return true;
    if (settled() && ++afterSettle > CINEMATIC_CHAT_PLANNING_CONFIG.COMPOSER_SETTLE_POLLS) return false;
    await delayAsync(CINEMATIC_CHAT_PLANNING_CONFIG.SUBMISSION_POLL_MS);
  }
  return false;
};
const writeComposer = async (page: Page, input: Locator, prompt: string, directive: string, requestId: string | undefined, signal?: AbortSignal): Promise<void> => {
  const deadline = Date.now() + CINEMATIC_CHAT_PLANNING_CONFIG.UI_COMPOSE_MAX_MS;
  for (let pass = 0; pass < 2 && Date.now() < deadline; pass++) {
    await waitPageResponsive(page, signal, deadline);
    const cap = Math.max(CINEMATIC_CHAT_PLANNING_CONFIG.UI_PROBE_MS, Math.min(uiActionCap(prompt.length), deadline - Date.now()));
    if (pass) appLog(CINEMATIC_CHAT_PLANNING_CONFIG.UI_REWRITE_LOG);
    const hasInlineImage =
      (await input
        .locator(M.INLINE_IMAGE_NODE)
        .count()
        .catch(() => 0)) > 0;
    if (hasInlineImage) {
      await input
        .evaluate((el, inlineImgSel) => {
          Array.from(el.querySelectorAll("p, span[data-lexical-text]")).forEach((node) => {
            if (!node.querySelector(inlineImgSel) && !node.closest(inlineImgSel)) {
              node.textContent = "";
            }
          });
        }, M.INLINE_IMAGE_NODE)
        .catch(() => undefined);
      await input.focus({ timeout: cap });
      await page.keyboard.press("End").catch(() => undefined);
      await page.keyboard.insertText(prompt);
    } else if (pass) {
      await input.focus({ timeout: cap });
      await page.keyboard.press(CINEMATIC_CHAT_PLANNING_CONFIG.SELECT_ALL_KEY);
      await page.keyboard.insertText(prompt);
    } else {
      await humanClick(page, input, cap).catch(() => undefined);
      await input.fill(prompt, { timeout: cap });
    }
    throwIfPlanningCancelled(signal);
    if (await waitComposerFilled(input, prompt, directive, requestId, Math.min(deadline, Date.now() + cap), () => true, signal)) return;
  }
  throw new Error(CINEMATIC_CHAT_PLANNING_CONFIG.COMPOSER_CONTENT_MISMATCH_ERROR);
};
const clickSendButton = async (page: Page, button: Locator, signal?: AbortSignal): Promise<void> => {
  await waitPageResponsive(page, signal);
  throwIfPlanningCancelled(signal);
  await humanClick(page, button, CINEMATIC_CHAT_PLANNING_CONFIG.UI_ACTION_BASE_MS);
};
const composerStillHolds = async (input: Locator, prompt: string, directive: string, requestId: string | undefined, signal?: AbortSignal): Promise<boolean> => assessChatComposerContent(prompt, directive, requestId, await getComposerReadings(input, signal)).valid;
const canRegenerateChatResponse = (error: unknown, artifactType?: string): boolean => {
  const message = _.toString(_.get(error, SOURCE_TEXT_MESSAGE, error));
  return message === CINEMATIC_CHAT_PLANNING_CONFIG.PROVIDER_ERROR_RESPONSE_ERROR || message === CINEMATIC_CHAT_PLANNING_CONFIG.INVALID_JSON_RESPONSE_ERROR || message === CINEMATIC_CHAT_PLANNING_CONFIG.INVALID_RESPONSE_ERROR || isRecoverableChatRefusal(error, artifactType) || isResponseTimeoutError(error);
};
const regenerateProviderError = async (page: Page, responseSelector: string, busySelector: string, artifactType: string, requestId: string, signal: AbortSignal | undefined, send: () => Promise<string>, onRegenerate?: (line: string) => void): Promise<string> => {
  let run = send;
  for (let attempt = 0; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (!canRegenerateChatResponse(error, artifactType) || attempt >= RECOVERY.REGENERATE_LIMIT || page.isClosed()) throw error;
      if (CINEMATIC_CHAT_PLANNING_CONFIG.ROOM_REQUEST_COOLDOWN_MS > 0) await delayAsync(RECOVERY.RETRY_CLICK_COOLDOWN_MS * (attempt + 1));
      throwIfPlanningCancelled(signal);
      const snapshots = await getChatResponseSnapshots(page, responseSelector, artifactType).catch(() => []);
      if (!(await clickCurrentChatRetry(page, signal).catch(() => false))) throw error;
      onRegenerate?.(RECOVERY.CLICK_LOG);
      appLog(RECOVERY.CLICK_LOG);
      run = () => waitForStableResponse(page, responseSelector, busySelector, snapshots.length, [], snapshots, undefined, artifactType, requestId, signal, undefined, undefined, true);
    }
  }
};
const contextReceipts = new WeakMap<Page, ChatContextReceipts>();
const roomContextReceipts = (page: Page): ChatContextReceipts => {
  let receipts = contextReceipts.get(page);
  if (!receipts) {
    receipts = observeChatContextReceipts(page);
    contextReceipts.set(page, receipts);
  }
  return receipts;
};
const referenceDocsByChat = new Map<string, Set<string>>();
const submitPrompt = async (
  page: Page,
  roomKey: string,
  prompt: string,
  inputSelector: string,
  sendSelector: string,
  responseSelector: string,
  busySelector: string,
  expectedSceneIds: string[],
  attachments: ChatRoomAttachment[] = [],
  completionMarker?: string,
  artifactType?: string,
  requestId?: string,
  signal?: AbortSignal,
  submission?: ChatPlanningSubmission,
  promptMessageLimit?: number,
  onUploadProgress?: (progress: import("../../types/musicDownloadProgress.js").MusicUploadProgress) => void,
  thinkingStallTimeoutMs?: number,
): Promise<string> => {
  let referenceKeys: string[] = [];
  if (inputSelector === CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_INPUT_SELECTOR) {
    const chat = promptReferenceChat(page.url());
    const reference = promptReferenceDocs(prompt, (chat && referenceDocsByChat.get(chat)) || undefined);
    if (reference.prompt !== prompt) {
      prompt = reference.prompt;
      attachments = [...attachments, ...reference.attachments];
      referenceKeys = reference.keys;
    }
  }
  const isClaude = inputSelector === CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_INPUT_SELECTOR;
  const isDeepSeek = inputSelector === D.INPUT;
  const singleMessage = false;
  const responseDirective = isDeepSeek ? D.DIRECTIVE : isClaude ? CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_INLINE_RESPONSE_DIRECTIVE : CINEMATIC_CHAT_PLANNING_CONFIG.JSON_ONLY_DIRECTIVE;
  const normalizedPrompt = normalizeRoomPrompt(prompt);
  const submittedPrompt = MOTION_TEMPLATE_SYMBOL_26(SOURCE_TEMPLATE_SYMBOL_86(String(normalizedPrompt)), SOURCE_TEMPLATE_SYMBOL_86(String(responseDirective)));
  const { limit, parts, final } = planningPromptTransport(prompt, submittedPrompt.length, promptMessageLimit, singleMessage, inputSelector === M.INPUT && artifactType !== CINEMATIC_CHAT_PLANNING_CONFIG.CONTEXT_ARTIFACT);
  if (parts.length) {
    const request = requestId || createHash(SOURCE_TEXT_SHA256).update(prompt).digest(SOURCE_TEXT_HEX).slice(0, 12);
    await writeMusicDiagnostic(CINEMATIC_CHAT_PLANNING_CONFIG.PROMPT_DIAGNOSTIC, { runId: request, stage: artifactType, promptChars: prompt.length, submittedChars: submittedPrompt.length, messageLimit: limit, chunkCount: parts.length, attachmentCount: attachments.length, status: CINEMATIC_CHAT_PLANNING_CONFIG.PROMPT_ATOMIC });
    const receipts = roomContextReceipts(page);
    const receiptKey = createHash(SOURCE_TEXT_SHA256).update(prompt).digest(SOURCE_TEXT_HEX);
    receipts.select(receiptKey);
    let generationChanges = 0;
    for (let index = 0; index < parts.length; index++) {
      throwIfPlanningCancelled(signal);
      if (receipts.has(index + 1)) continue;
      const id = CINEMATIC_CHAT_PLANNING_CONFIG.CONTEXT_PART_ID(request, index + 1);
      submission?.onContextProgress?.();
      await confirmChatContextPart(
        CINEMATIC_CHAT_PLANNING_CONFIG.CONTEXT_PART(id, request, index + 1, parts.length, parts[index]),
        id,
        index + 1,
        async (question) =>
          parseStrictRoomJson(
            await regenerateProviderError(
              page,
              responseSelector,
              busySelector,
              CINEMATIC_CHAT_PLANNING_CONFIG.CONTEXT_ARTIFACT,
              id,
              signal,
              () => submitPrompt(page, roomKey, question, inputSelector, sendSelector, responseSelector, busySelector, [], [], undefined, CINEMATIC_CHAT_PLANNING_CONFIG.CONTEXT_ARTIFACT, id, signal, undefined, limit),
              isDeepSeek
                ? undefined
                : (line) => {
                    submission?.onContextProgress?.();
                    submission?.onRegenerate?.(line);
                  },
            ),
          ),
        signal,
        async (attempt) => {
          submission?.onContextProgress?.();
          submission?.onContextRetry?.(index + 1, parts.length, attempt, CINEMATIC_CHAT_PLANNING_CONFIG.CONTEXT_ACK_REPAIRS);
          appWarn(CINEMATIC_CHAT_PLANNING_CONFIG.CONTEXT_ACK_RETRY_LOG(index + 1, parts.length, attempt, CINEMATIC_CHAT_PLANNING_CONFIG.CONTEXT_ACK_REPAIRS));
          await writeMusicDiagnostic(CINEMATIC_CHAT_PLANNING_CONFIG.CONTEXT_ACK_RETRY_DIAGNOSTIC, { runId: request, stage: artifactType, part: index + 1, totalParts: parts.length, attempt, maxRetries: CINEMATIC_CHAT_PLANNING_CONFIG.CONTEXT_ACK_REPAIRS });
        },
      );
      submission?.onContextProgress?.();
      if (!receipts.matches(receiptKey)) {
        if (++generationChanges > CINEMATIC_CHAT_PLANNING_CONFIG.CONTEXT_ACK_REPAIRS) throw new Error(CINEMATIC_CHAT_PLANNING_CONFIG.CONTEXT_ACK_ERROR);
        receipts.select(receiptKey);
        if (index === 0) receipts.accept(1);
        index = -1;
        continue;
      }
      receipts.accept(index + 1);
    }
    if (final !== undefined) return submitPrompt(page, roomKey, final, inputSelector, sendSelector, responseSelector, busySelector, expectedSceneIds, attachments, completionMarker, artifactType, requestId, signal, submission, limit, onUploadProgress);
    const executionPrompt = [CINEMATIC_CHAT_PLANNING_CONFIG.CONTEXT_EXECUTE(request, artifactType, parts.length)].filter(Boolean).join(MR.MOTION_TEXT_SYMBOL_27);
    return submitPrompt(page, roomKey, executionPrompt, inputSelector, sendSelector, responseSelector, busySelector, expectedSceneIds, attachments, completionMarker, artifactType, requestId, signal, submission, limit, onUploadProgress);
  }
  const isChatGpt = inputSelector === CINEMATIC_CHAT_PLANNING_CONFIG.CHATGPT_INPUT_SELECTOR;
  const isGemini = inputSelector === CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_INPUT_SELECTOR && artifactType !== SOURCE_TEXT_MUSIC_MIXER_RANKING;
  const sessionOptions = { signal, expected: attachments.length, onProgress: onUploadProgress, retainBrowser: retainGlobalBrowser };
  const waitForSession = isGemini ? () => waitForGeminiSession(page, sessionOptions) : undefined;
  const uploadObservation = attachments.length ? (isClaude ? observeClaudeUploads(page) : isDeepSeek ? observeDeepSeekUploads(page) : isChatGpt ? observeChatGptUploads(page) : isGemini ? observeGeminiUploads(page) : undefined) : undefined;
  const generation = isGemini ? observeGeminiGeneration(page) : undefined;
  if (generation) signal = AbortSignal.any(_.compact([signal, generation.signal]));
  const perform = async (): Promise<string> => {
    try {
      throwIfPlanningCancelled(signal);
      const diagnosticRunId = requestId ? createHash(SOURCE_TEXT_SHA256).update(requestId).digest(SOURCE_TEXT_HEX).slice(0, 12) : undefined;
      const pendingResponse = pendingRoomResponses.get(roomKey);
      if (pendingResponse && isPendingResponseForRequest(pendingResponse, page, expectedSceneIds, completionMarker, artifactType, requestId)) {
        await writeMusicDiagnostic(SOURCE_TEXT_CHAT_PENDING_RESPONSE_RESUMED, { runId: diagnosticRunId, stage: artifactType, attachmentCount: attachments.length });
        appLog(CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_RESUME_LOG);
        try {
          const resumedResponse = await waitForStableResponse(page, responseSelector, busySelector, pendingResponse.initialCount, expectedSceneIds, pendingResponse.initialResponseSnapshots, completionMarker, artifactType, requestId, signal, pendingResponse.prompt, waitForSession);
          pendingRoomResponses.delete(roomKey);
          if (submission) submission.completed = true;
          return resumedResponse;
        } catch (error) {
          if (!isResponseTimeoutError(error)) pendingRoomResponses.delete(roomKey);
          throw error;
        }
      }
      if (pendingResponse && !page.isClosed()) {
        await writeMusicDiagnostic(SOURCE_TEXT_CHAT_PREVIOUS_REQUEST_WAIT_STARTED, { runId: diagnosticRunId, stage: artifactType });
        try {
          await waitForStableResponse(page, responseSelector, busySelector, pendingResponse.initialCount, pendingResponse.expectedSceneIds, pendingResponse.initialResponseSnapshots, pendingResponse.completionMarker, pendingResponse.artifactType, pendingResponse.requestId, signal, pendingResponse.prompt, waitForSession);
          pendingRoomResponses.delete(roomKey);
          await writeMusicDiagnostic(SOURCE_TEXT_CHAT_PREVIOUS_REQUEST_COMPLETED, { runId: diagnosticRunId, stage: artifactType });
        } catch (error) {
          if (!isResponseTimeoutError(error)) pendingRoomResponses.delete(roomKey);
          throw error;
        }
      }
      pendingRoomResponses.delete(roomKey);
      const uiReadyStartedAt = Date.now();
      appLog(CHAT_UI_AUTOMATION_MESSAGES.PLANNING_WAITING_INPUT);
      const input = isGemini ? await withGeminiSession(page, () => getLastVisibleLocator(page, inputSelector), sessionOptions) : await getLastVisibleLocator(page, inputSelector);
      try {
        await input.waitFor({ state: SOURCE_TEXT_VISIBLE, timeout: CINEMATIC_CHAT_PLANNING_CONFIG.PAGE_READY_TIMEOUT_MS });
      } catch (error) {
        await waitForSession?.();
        const title = await page.title().catch(() => MR.MOTION_TEXT_EMPTY);
        const selectorMatches = await page
          .locator(inputSelector)
          .count()
          .catch(() => 0);
        await writeMusicDiagnostic(SOURCE_TEXT_CHAT_INPUT_FAILED, { runId: diagnosticRunId, stage: artifactType, status: String(selectorMatches), ...musicErrorDetails(error) });
        throw new Error(CHAT_UI_AUTOMATION_MESSAGES.INPUT_NOT_FOUND_DETAIL(page.url(), title, selectorMatches, _.toString(_.get(error, SOURCE_TEXT_MESSAGE, error))));
      }
      if (isGemini) await ensureGeminiDesktopViewport(page);
      if (isGemini && !CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_CHAT_URL.test(page.url()) && (!_.isEmpty(attachments) || !(await input.isEditable().catch(() => false)))) {
        await page.waitForLoadState(SOURCE_TEXT_NETWORKIDLE, { timeout: CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_SETTLE_MS }).catch(_.noop);
      }
      appLog(CHAT_UI_AUTOMATION_MESSAGES.PLANNING_INPUT_READY(Date.now() - uiReadyStartedAt));
      let initialResponseSnapshots: ChatResponseSnapshot[] = [];
      let initialCount = 0;
      await writeMusicDiagnostic(CINEMATIC_CHAT_PLANNING_CONFIG.PROMPT_DIAGNOSTIC, { runId: diagnosticRunId, stage: artifactType, promptChars: submittedPrompt.length, messageLimit: limit, attachmentCount: attachments.length, status: CINEMATIC_CHAT_PLANNING_CONFIG.PROMPT_DIRECT });
      let submissionConfirmed = false;
      let initialUserQueries = 0;
      const markPendingSubmission = (): void => {
        if (sharedChromeTasks.switching) throw new Error(BACKUP.QUOTA);
        pendingRoomResponses.set(roomKey, { page, prompt: submittedPrompt, initialCount, initialResponseSnapshots, expectedSceneIds: _.clone(expectedSceneIds), completionMarker, artifactType, requestId, responseSelector, busySelector, url: page.url() });
        if (submission) {
          submission.attempted = true;
          submission.pending = pendingRoomResponses.get(roomKey);
          submission.onAttempt?.();
        }
      };
      {
        await throwIfGrokRateLimited(page, busySelector);
        try {
          await waitForRoomIdle(page, busySelector, responseSelector, signal);
        } catch (error) {
          await writeMusicDiagnostic(SOURCE_TEXT_CHAT_ROOM_IDLE_FAILED, { runId: diagnosticRunId, stage: artifactType, ...musicErrorDetails(error) });
          throw error;
        }
        initialResponseSnapshots = await getChatResponseSnapshots(page, responseSelector);
        initialCount = initialResponseSnapshots.length;
        if (isGemini && attachments.length) initialUserQueries = await page.locator(RT_SERVER.USER_QUERY).count();
        const isMetaAi = inputSelector === M.INPUT;
        const uploadPolicy = isGemini ? geminiUploadPolicy : isChatGpt ? chatGptUploadPolicy : undefined;
        const scopedComposer = isClaude || uploadPolicy ? await getClaudeComposerScope(input, uploadPolicy) : isDeepSeek ? await getDeepSeekComposerScope(input) : undefined;
        const removeSelector = isDeepSeek ? D.REMOVE : isMetaAi ? M.REMOVE : uploadPolicy?.remove;
        if (!_.isEmpty(attachments)) {
          throwIfPlanningCancelled(signal);
          await writeMusicDiagnostic(SOURCE_TEXT_CHAT_ATTACHMENT_STARTED, { runId: diagnosticRunId, stage: artifactType, attachmentCount: attachments.length });
          let releaseUpload: (() => void) | undefined;
          const uploadStartedAt = Date.now();
          let lastProgress = "";
          let lastProgressAt = 0;
          const publishUpload = (progress: import("../../types/musicDownloadProgress.js").MusicUploadProgress) => {
            const signature = stringifyJson(progress);
            if (signature === lastProgress && Date.now() - lastProgressAt < 15000) return;
            lastProgress = signature;
            lastProgressAt = Date.now();
            const detail = { ...progress, elapsedMs: Date.now() - uploadStartedAt };
            onUploadProgress?.(detail);
            void writeMusicDiagnostic(RT_SERVER.CHAT_UPLOAD_PROGRESS, {
              runId: diagnosticRunId,
              stage: artifactType,
              attachmentCount: attachments.length,
              status: detail.phase,
              uploadFileCount: detail.selected,
              uploadCompleted: detail.ready,
              uploadProcessing: detail.processing,
              uploadFileErrors: detail.failed,
              identityMatch: detail.namesMatch,
              uploadPending: detail.pending,
              elapsedMs: detail.elapsedMs,
            });
          };
          try {
            if (isGemini) {
              publishUpload({ phase: RT_SHARED.QUEUED, expected: attachments.length });
              const slots = geminiUploadSlots.get(page.context()) || new AsyncTaskLimiter(SUNO_AUTOMATION_CONFIG.EVALUATION_ROOM_CONCURRENCY);
              geminiUploadSlots.set(page.context(), slots);
              releaseUpload = await slots.acquire(signal);
            }
            if (isChatGpt) await assertChatGptUploadsAvailable(input);
            if (isGemini) {
              publishUpload({ phase: RT_SHARED.SELECTING, expected: attachments.length });
              const missing = await reconcileGeminiQueuedFiles(page, input, scopedComposer!, attachments as Array<ChatRoomAttachment & { path: string }>);
              if (missing.length) await attachRoomFiles(page, missing, artifactType, scopedComposer, removeSelector, signal);
              publishUpload({ phase: RT_SHARED.SELECTED, expected: attachments.length });
            } else await attachRoomFiles(page, attachments, artifactType, scopedComposer, removeSelector, signal);
            if (isDeepSeek) {
              await waitForDeepSeekUploads(input, attachments, CINEMATIC_CHAT_PLANNING_CONFIG.ATTACHMENT_READY_TIMEOUT_MS, signal, uploadObservation);
            } else if (isClaude) {
              await waitForClaudeUploads(input, attachments, CINEMATIC_CHAT_PLANNING_CONFIG.ATTACHMENT_READY_TIMEOUT_MS, signal, uploadObservation);
            } else if (uploadPolicy) {
              const waitForUploads = () =>
                waitForClaudeUploads(
                  input,
                  attachments,
                  CINEMATIC_CHAT_PLANNING_CONFIG.ATTACHMENT_READY_TIMEOUT_MS,
                  signal,
                  uploadObservation,
                  CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_UPLOAD_STABLE_MS,
                  false,
                  uploadPolicy,
                  isGemini ? (state) => publishUpload({ phase: RT_SHARED.UPLOADING, expected: attachments.length, selected: state.count, ready: state.readyCount, processing: state.busyCount, failed: state.failedCount, namesMatch: state.namesMatch, pending: state.pending }) : undefined,
                  waitForSession,
                );
              if (isGemini)
                await withGeminiUploadIdentityRecovery(
                  attachments,
                  waitForUploads,
                  async () => {
                    publishUpload({ phase: RT_SHARED.SELECTING, expected: attachments.length });
                    const missing = await reconcileGeminiQueuedFiles(page, input, scopedComposer!, attachments as Array<ChatRoomAttachment & { path: string }>);
                    if (!missing.length) throw new ChatUploadError(CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_UPLOAD_IDENTITY_ERROR, true);
                    await attachRoomFiles(page, missing, artifactType, scopedComposer, removeSelector, signal);
                    publishUpload({ phase: RT_SHARED.SELECTED, expected: attachments.length });
                  },
                  signal,
                );
              else await waitForUploads();
            } else if (artifactType === SOURCE_TEXT_MUSIC_MIXER_RANKING) {
              await waitForMusicMixerUploads(input, attachments, CINEMATIC_CHAT_PLANNING_CONFIG.ATTACHMENT_READY_TIMEOUT_MS, signal);
            } else await delayAsync(Math.min(CINEMATIC_CHAT_PLANNING_CONFIG.ATTACHMENT_SETTLE_MAX_MS, CINEMATIC_CHAT_PLANNING_CONFIG.ATTACHMENT_SETTLE_PER_FILE_MS * attachments.length));
            await writeMusicDiagnostic(SOURCE_TEXT_CHAT_ATTACHMENT_COMPLETED, { runId: diagnosticRunId, stage: artifactType, attachmentCount: attachments.length });
            if (isGemini) publishUpload({ phase: RT_SHARED.READY, expected: attachments.length, selected: attachments.length, ready: attachments.length, processing: 0, failed: 0, namesMatch: true, pending: 0 });
          } catch (error) {
            const network = uploadObservation?.state();
            const state = isGemini ? await readClaudeUploadState(input, geminiUploadPolicy).catch(() => undefined) : undefined;
            const uploadError = isGemini && !(error instanceof ChatUploadError) ? uploadFailure(error instanceof Error ? error.message : String(error), network) : error;
            await writeMusicDiagnostic(SOURCE_TEXT_CHAT_ATTACHMENT_FAILED, { runId: diagnosticRunId, stage: artifactType, attachmentCount: attachments.length, ...musicUploadDetails(network), uploadMessage: state?.errorMessage, ...musicErrorDetails(uploadError) });
            if (isGemini)
              publishUpload({ phase: RT_SHARED.FAILED, expected: attachments.length, selected: state?.count, ready: state?.readyCount, processing: state?.busyCount, failed: state?.failedCount, message: [uploadError instanceof Error ? uploadError.message : String(uploadError), uploadError instanceof ChatUploadError ? uploadError.uploadMessage : ""].filter(Boolean).join(RT_SHARED.SYMBOL_588DA4) });
            throw uploadError;
          } finally {
            releaseUpload?.();
          }
        } else if (scopedComposer) {
          await clearQueuedRoomAttachments(page, scopedComposer, removeSelector);
          if (isDeepSeek) await waitForDeepSeekUploads(input, [], CINEMATIC_CHAT_PLANNING_CONFIG.ATTACHMENT_READY_TIMEOUT_MS, signal, uploadObservation);
          else await waitForClaudeUploads(input, [], CINEMATIC_CHAT_PLANNING_CONFIG.ATTACHMENT_READY_TIMEOUT_MS, signal, uploadObservation, CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_UPLOAD_STABLE_MS, false, uploadPolicy);
        } else if (isMetaAi) {
          await clearQueuedRoomAttachments(page, input, M.REMOVE).catch(() => undefined);
        }
        markRoomTiming(page, CHAT_SPEED.MARK.UPLOADED);
        await delayAsync(CINEMATIC_CHAT_PLANNING_CONFIG.PROMPT_INPUT_SETTLE_MS);
        await withComposerGate(roomKey, signal, async () => {
          await waitHumanSendTurn(page, signal);
          markRoomTiming(page, CHAT_SPEED.MARK.COMPOSE);
          await writeComposer(page, input, submittedPrompt, responseDirective, requestId, signal);
          markRoomTiming(page, CHAT_SPEED.MARK.WRITTEN);
          await delayAsync(CINEMATIC_CHAT_PLANNING_CONFIG.HUMAN_ACTION_SETTLE_MS);
          await page.waitForTimeout(CINEMATIC_CHAT_PLANNING_CONFIG.PROMPT_SUBMIT_SETTLE_MS);
          const composerAssessment = assessChatComposerContent(submittedPrompt, responseDirective, requestId, await getComposerReadings(input, signal));
          if (!composerAssessment.valid) {
            await writeMusicDiagnostic(SOURCE_TEXT_CHAT_COMPOSER_MISMATCH, { runId: diagnosticRunId, stage: artifactType, expectedChars: submittedPrompt.length, actualChars: composerAssessment.actualChars, status: composerAssessment.reason });
            throw new Error(CINEMATIC_CHAT_PLANNING_CONFIG.COMPOSER_CONTENT_MISMATCH_ERROR);
          }
          {
            let userTurnsBefore = 0;
            const configuredSendButton = page.locator(sendSelector).filter({ visible: true }).last();
            const semanticSendButton = page.getByRole(SOURCE_TEXT_BUTTON, { name: CINEMATIC_CHAT_PLANNING_CONFIG.SEMANTIC_SEND_BUTTON_NAME_PATTERN }).filter({ visible: true }).last();
            let sendButton = await waitForSendButtonReady([configuredSendButton, semanticSendButton], _.isEmpty(attachments) ? CINEMATIC_CHAT_PLANNING_CONFIG.SEND_BUTTON_READY_TIMEOUT_MS : CINEMATIC_CHAT_PLANNING_CONFIG.ATTACHMENT_READY_TIMEOUT_MS, signal, page, busySelector);
            if (!sendButton && _.isEmpty(attachments) && (await composerStillHolds(input, submittedPrompt, responseDirective, requestId, signal))) {
              await writeMusicDiagnostic(CINEMATIC_CHAT_PLANNING_CONFIG.SEND_BUTTON_WAIT_DIAGNOSTIC, { runId: diagnosticRunId, stage: artifactType, waitMs: CINEMATIC_CHAT_PLANNING_CONFIG.SEND_BUTTON_RECOVERY_MS });
              sendButton = await waitForSendButtonReady([configuredSendButton, semanticSendButton], CINEMATIC_CHAT_PLANNING_CONFIG.SEND_BUTTON_RECOVERY_MS, signal, page, busySelector);
            }
            await writeMusicDiagnostic(SOURCE_TEXT_CHAT_SEND_BUTTON_CHECKED, { runId: diagnosticRunId, stage: artifactType, status: sendButton ? SOURCE_TEXT_READY : SOURCE_TEXT_UNAVAILABLE, attachmentCount: attachments.length });
            if (sendButton) {
              await delayAsync(CINEMATIC_CHAT_PLANNING_CONFIG.HUMAN_ACTION_SETTLE_MS);
              if (isClaude || isDeepSeek || uploadPolicy || (!_.isEmpty(attachments) && artifactType === SOURCE_TEXT_MUSIC_MIXER_RANKING)) {
                if (isDeepSeek) await waitForDeepSeekUploads(input, attachments, CINEMATIC_CHAT_PLANNING_CONFIG.ATTACHMENT_READY_TIMEOUT_MS, signal, uploadObservation, true);
                else if (isClaude) await waitForClaudeUploads(input, attachments, CINEMATIC_CHAT_PLANNING_CONFIG.ATTACHMENT_READY_TIMEOUT_MS, signal, uploadObservation, CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_UPLOAD_STABLE_MS, true);
                else if (uploadPolicy) await waitForClaudeUploads(input, attachments, CINEMATIC_CHAT_PLANNING_CONFIG.ATTACHMENT_READY_TIMEOUT_MS, signal, uploadObservation, CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_UPLOAD_STABLE_MS, true, uploadPolicy);
                else await waitForMusicMixerUploads(input, attachments, CINEMATIC_CHAT_PLANNING_CONFIG.ATTACHMENT_READY_TIMEOUT_MS, signal);
                if (!(await sendButton.isEnabled())) throw new Error(CINEMATIC_CHAT_PLANNING_CONFIG.ATTACHMENT_SUBMIT_BLOCKED_ERROR);
              }
              userTurnsBefore = isGemini
                ? await page
                    .locator(CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_USER_TURN_SELECTOR)
                    .count()
                    .catch(() => 0)
                : 0;
              markPendingSubmission();
              if (isGemini) {
                const start = normalizeChatComposerText(submittedPrompt).slice(0, CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_TURN_START_CHARS),
                  before = sentTurnStart.get(page);
                sentTurnStart.set(page, { start, previous: before?.start === start ? before.previous : before?.start });
              }
              await clickSendButton(page, sendButton, signal);
              markRoomTiming(page, CHAT_SPEED.MARK.SENT);
            } else throw new Error(_.isEmpty(attachments) ? CINEMATIC_CHAT_PLANNING_CONFIG.SEND_BUTTON_NOT_READY_ERROR : CINEMATIC_CHAT_PLANNING_CONFIG.ATTACHMENT_SUBMIT_BLOCKED_ERROR);
            submissionConfirmed = await waitForSubmissionConfirmation(input, page, responseSelector, initialResponseSnapshots, _.isEmpty(attachments) ? CINEMATIC_CHAT_PLANNING_CONFIG.SUBMISSION_VERIFY_TIMEOUT_MS : CINEMATIC_CHAT_PLANNING_CONFIG.ATTACHMENT_SUBMISSION_VERIFY_TIMEOUT_MS, signal);
            if (!submission && !submissionConfirmed && (await composerStillHolds(input, submittedPrompt, responseDirective, requestId, signal))) {
              appLog(CINEMATIC_CHAT_PLANNING_CONFIG.UI_CLICK_FALLBACK_LOG);
              await waitPageResponsive(page, signal);
              await Promise.race([humanClick(page, sendButton, CINEMATIC_CHAT_PLANNING_CONFIG.SEND_CLICK_WAIT_MS).catch(_.noop), delayAsync(CINEMATIC_CHAT_PLANNING_CONFIG.SEND_CLICK_WAIT_MS)]);
              submissionConfirmed = await waitForSubmissionConfirmation(input, page, responseSelector, initialResponseSnapshots, CINEMATIC_CHAT_PLANNING_CONFIG.SUBMISSION_VERIFY_TIMEOUT_MS, signal);
            }
            if (!submission && !submissionConfirmed && !isClaude && !isDeepSeek && (await composerStillHolds(input, submittedPrompt, responseDirective, requestId, signal))) {
              appLog(CHAT_UI_AUTOMATION_MESSAGES.SUBMIT_ENTER_FALLBACK);
              await input.focus().catch(() => undefined);
              await input.press(ST.SOURCE_TEXT_ENTER).catch(() => undefined);
              submissionConfirmed = await waitForSubmissionConfirmation(input, page, responseSelector, initialResponseSnapshots, CINEMATIC_CHAT_PLANNING_CONFIG.SUBMISSION_VERIFY_TIMEOUT_MS, signal);
            }
            if (isGemini && submissionConfirmed && !(await waitGeminiUserTurn(page, userTurnsBefore, signal, initialCount))) {
              appLog(CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_RESEND_LOG);
              await writeComposer(page, input, submittedPrompt, responseDirective, requestId, signal);
              await delayAsync(CINEMATIC_CHAT_PLANNING_CONFIG.HUMAN_ACTION_SETTLE_MS);
              await clickSendButton(page, page.locator(sendSelector).filter({ visible: true }).last(), signal);
              submissionConfirmed = (await waitForSubmissionConfirmation(input, page, responseSelector, initialResponseSnapshots, CINEMATIC_CHAT_PLANNING_CONFIG.SUBMISSION_VERIFY_TIMEOUT_MS, signal)) && (await waitGeminiUserTurn(page, userTurnsBefore, signal, initialCount));
            }
            await writeMusicDiagnostic(SOURCE_TEXT_CHAT_SUBMISSION_CHECKED, { runId: diagnosticRunId, stage: artifactType, status: submissionConfirmed ? SOURCE_TEXT_CONFIRMED : SOURCE_TEXT_UNCONFIRMED, attachmentCount: attachments.length });
            if (submission?.pending && new URL(submission.pending.url).origin === new URL(page.url()).origin) submission.pending.url = page.url();
          }
        });
      }
      if (isGemini && attachments.length && attachments.every((attachment) => attachment.mimeType.startsWith(RT_SERVER.AUDIO))) {
        try {
          await verifyGeminiSubmittedFiles(page, attachments, initialUserQueries, submittedPrompt, signal, undefined, waitForSession);
          submissionConfirmed = true;
          await writeMusicDiagnostic(RT_SERVER.CHAT_ATTACHMENT_SUBMISSION_VERIFIED, { runId: diagnosticRunId, stage: artifactType, attachmentCount: attachments.length, identityMatch: true });
        } catch (error) {
          onUploadProgress?.({ phase: RT_SHARED.FAILED, expected: attachments.length, message: error instanceof Error ? error.message : String(error) });
          throw error;
        }
      }
      if (!submissionConfirmed) {
        await writeMusicDiagnostic(SOURCE_TEXT_CHAT_SUBMISSION_UNCERTAIN_WAITING_RESPONSE, { runId: diagnosticRunId, stage: artifactType, attachmentCount: attachments.length });
      } else {
        appLog(CINEMATIC_CHAT_PLANNING_CONFIG.SUBMISSION_CONFIRMED_LOG.replace(SOURCE_TEXT_0_2, _.toString(normalizedPrompt.length)));
        if (isGemini && attachments.length) onUploadProgress?.({ phase: RT_SHARED.SUBMITTED, expected: attachments.length, selected: attachments.length, ready: attachments.length });
      }
      try {
        const responseSignal = submission && !submissionConfirmed && AIR.REPLAYABLE_ARTIFACT.test(artifactType || MR.MOTION_TEXT_EMPTY) ? AbortSignal.any(_.compact([signal, AbortSignal.timeout(AIR.UNCONFIRMED_RESPONSE_MS)])) : signal;
        const responseStarted = Date.now();
        const response = await waitForStableResponse(page, responseSelector, busySelector, initialCount, expectedSceneIds, initialResponseSnapshots, completionMarker, artifactType, requestId, responseSignal, submittedPrompt, waitForSession, false, thinkingStallTimeoutMs);
        await writeMusicDiagnostic(CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_DIAGNOSTIC, { runId: diagnosticRunId, stage: artifactType, promptChars: submittedPrompt.length, responseChars: response.length, elapsedMs: Date.now() - responseStarted, attachmentCount: attachments.length });
        pendingRoomResponses.delete(roomKey);
        if (submission) submission.completed = true;
        return response;
      } catch (error) {
        if (!isResponseTimeoutError(error)) pendingRoomResponses.delete(roomKey);
        throw error;
      }
    } catch (error) {
      await waitForSession?.();
      if (submission?.pending && new URL(submission.pending.url).origin === new URL(page.url()).origin) submission.pending.url = page.url();
      if (submission && isCompletedChatResponseError(error)) submission.completed = true;
      throw error;
    } finally {
      uploadObservation?.dispose();
    }
  };
  try {
    const result = generation ? await generation.run(perform()) : await perform();
    const chat = referenceKeys.length ? promptReferenceChat(page.url()) : undefined;
    if (chat) referenceDocsByChat.set(chat, new Set([...(referenceDocsByChat.get(chat) || []), ...referenceKeys]));
    return result;
  } catch (error) {
    if (isCompletedChatResponseError(error)) {
      pendingRoomResponses.delete(roomKey);
      if (submission) submission.completed = true;
    }
    throw error;
  } finally {
    generation?.dispose();
  }
};
const resumeChatPlanningResponseTask = async (request: ChatPlanningRequest): Promise<{ text: string; provider: AiPlanningFallbackProvider }> => {
  const submission = request.submission;
  const pending = submission?.pending;
  if (!submission || !pending) throw uncertainChatSubmission(request.provider);
  throwIfPlanningCancelled(request.signal);
  const rooms = getProviderRooms(request.provider);
  let page: Page | undefined = pending.page;
  if (!page || page.isClosed()) page = rooms && getLiveRoom(rooms, getPlanningRoomKey(request));
  const wasClosed = !page || page.isClosed();
  if (wasClosed) {
    const base = getProviderConversationSelectors(request.provider)?.url;
    const url = new URL(pending.url);
    if (!base || url.origin !== new URL(base).origin || !AIR.CONVERSATION_PATH.test(url.pathname)) throw uncertainChatSubmission(request.provider);
    await prepareChatPlanningRoom(request);
    page = getProviderRooms(request.provider)?.get(getPlanningRoomKey(request));
  }
  if (!page) throw uncertainChatSubmission(request.provider);
  const releaseActivity = request.provider === AiPlanningFallbackProvider.GeminiChat ? await acquireGeminiActivityUse(page.context(), request.signal) : _.noop;
  try {
    if (wasClosed) await page.goto(pending.url, { waitUntil: SOURCE_TEXT_DOMCONTENTLOADED, timeout: CINEMATIC_CHAT_PLANNING_CONFIG.NAVIGATION_TIMEOUT_MS });
    if (request.reloadPendingResponse && !wasClosed) {
      if (new URL(page.url()).origin !== new URL(pending.url).origin) await page.goto(pending.url, { waitUntil: SOURCE_TEXT_DOMCONTENTLOADED, timeout: CINEMATIC_CHAT_PLANNING_CONFIG.PAGE_READY_TIMEOUT_MS });
      else await page.reload({ waitUntil: SOURCE_TEXT_DOMCONTENTLOADED, timeout: CINEMATIC_CHAT_PLANNING_CONFIG.PAGE_READY_TIMEOUT_MS });
    }
    pending.page = page;
    if (new URL(pending.url).origin === new URL(page.url()).origin) pending.url = page.url();
    const text = await waitForStableResponse(page, pending.responseSelector, pending.busySelector, pending.initialCount, pending.expectedSceneIds, pending.initialResponseSnapshots, pending.completionMarker, pending.artifactType, pending.requestId, request.signal, pending.prompt, undefined, pending.regenerating, request.thinkingStallTimeoutMs);
    submission.completed = true;
    pendingRoomResponses.delete(getPlanningRoomKey(request));
    saveChatResponse({ projectId: request.projectId, workerId: request.workerId, requestId: request.requestId, artifactType: request.artifactType }, text);
    return { text, provider: request.provider };
  } catch (error) {
    if (isCompletedChatResponseError(error)) submission.completed = true;
    throw error;
  } finally {
    releaseActivity();
  }
};
const getChatModelOption = (page: Page, modelLabel: RegExp) =>
  page
    .getByRole(SOURCE_TEXT_MENUITEM, { name: modelLabel })
    .or(page.getByRole(SOURCE_TEXT_MENUITEMRADIO, { name: modelLabel }))
    .or(page.getByRole(SOURCE_TEXT_OPTION, { name: modelLabel }))
    .or(page.locator(SOURCE_TEXT_ROLE_LISTBOX_ROLE_OPTION_ROLE_MENU).filter({ hasText: modelLabel }))
    .filter({ visible: true })
    .first();
const clickChatModelOption = async (page: Page, modelLabel: RegExp): Promise<boolean> => {
  const option = getChatModelOption(page, modelLabel);
  const deadline = Date.now() + CINEMATIC_CHAT_PLANNING_CONFIG.MODEL_PICKER_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const count = await option.count().catch(() => 0);
    for (let index = 0; index < count; index += 1) {
      const candidate = option.nth(index);
      if (!(await candidate.isVisible().catch(() => false))) continue;
      if (!(await candidate.isEnabled().catch(() => false))) continue;
      if (_.isEqual(await candidate.getAttribute(SOURCE_TEXT_ARIA_DISABLED).catch(() => null), SOURCE_TEXT_TRUE)) continue;
      await clickPlanningControl(candidate);
      return true;
    }
    await page.waitForTimeout(100);
  }
  return false;
};
const waitForRoomIdle = async (page: Page, busySelector: string, responseSelector: string, signal?: AbortSignal): Promise<void> => {
  const deadline = Date.now() + CINEMATIC_CHAT_PLANNING_CONFIG.ROOM_IDLE_WAIT_TIMEOUT_MS;
  let previousResponse: string = MR.MOTION_TEXT_EMPTY;
  let stablePolls = 0;
  let stableSince = Date.now();
  while (Date.now() < deadline) {
    throwIfPlanningCancelled(signal);
    await throwIfGrokRateLimited(page, busySelector);
    const busy = await page
      .locator(busySelector)
      .filter({ visible: true })
      .count()
      .then((count) => count > 0);
    const snapshots = await getChatResponseSnapshots(page, responseSelector);
    const latestResponse = _.trim(_.last(snapshots)?.text || MR.MOTION_TEXT_EMPTY);
    if (busy || !_.isEqual(latestResponse, previousResponse)) stableSince = Date.now();
    stablePolls = !busy && _.isEqual(latestResponse, previousResponse) ? stablePolls + 1 : 0;
    previousResponse = latestResponse;
    if (!busy && snapshots.length === 0 && stablePolls >= 2) return;
    if (stablePolls >= CINEMATIC_CHAT_PLANNING_CONFIG.ROOM_IDLE_STABLE_POLLS || (stablePolls >= 2 && Date.now() - stableSince >= CINEMATIC_CHAT_PLANNING_CONFIG.ROOM_IDLE_STABLE_POLLS * CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_POLL_MS)) return;
    await delayAsync(CINEMATIC_CHAT_PLANNING_CONFIG.RESPONSE_POLL_MS);
  }
  throw new Error(SOURCE_TEXT_CHAT_ROOM_PREVIOUS_RESPONSE_STILL_RUNNING);
};
const waitForSelectedModelLabel = async (page: Page, buttonSelector: string, modelLabel: RegExp): Promise<boolean> => {
  const deadline = Date.now() + CINEMATIC_CHAT_PLANNING_CONFIG.MODEL_PICKER_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const button = buttonSelector === CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_MODEL_BUTTON_SELECTOR ? await getGeminiModelButton(page) : page.locator(buttonSelector).filter({ visible: true }).last();
    if (modelLabel.test(_.trim(await button.innerText().catch(() => MR.MOTION_TEXT_EMPTY)))) return true;
    await page.waitForTimeout(100);
  }
  return false;
};
const selectChatModel = async (page: Page, model: AiPlanningChatModel | undefined, buttonSelector: string): Promise<void> => {
  if (!model || _.isEqual(model, AiPlanningChatModel.ChatGptAuto)) return;
  const modelLabel = CINEMATIC_CHAT_MODEL_LABELS[model];
  const button = await getLastVisibleLocator(page, buttonSelector, CINEMATIC_CHAT_PLANNING_CONFIG.MODEL_PICKER_TIMEOUT_MS).catch(() => undefined);
  if (!button) {
    appWarn(CHAT_UI_AUTOMATION_MESSAGES.MODEL_PICKER_NOT_FOUND);
    throw new Error(CHAT_UI_AUTOMATION_MESSAGES.MODEL_PICKER_NOT_FOUND);
  }
  const currentModelLabel = _.trim(await button.innerText().catch(() => MR.MOTION_TEXT_EMPTY));
  if (modelLabel.test(currentModelLabel)) return;
  await clickPlanningControl(button);
  if ((await clickChatModelOption(page, modelLabel)) && (await waitForSelectedModelLabel(page, buttonSelector, modelLabel))) return;
  await page.keyboard.press(SOURCE_TEXT_ESCAPE).catch(() => undefined);
  appWarn(CHAT_UI_AUTOMATION_MESSAGES.SELECTED_MODEL_UNAVAILABLE);
  throw new Error(CHAT_UI_AUTOMATION_MESSAGES.SELECTED_MODEL_UNAVAILABLE);
};
const selectGeminiChatModel = async (page: Page, model: AiPlanningChatModel | undefined, allowDefaultModel = false, signal?: AbortSignal): Promise<void> => {
  if (!model) return;
  if (parseGeminiChatModel(model)?.model === AiPlanningChatModel.GeminiFlash) allowDefaultModel = false;
  if (parseGeminiChatModel(model)?.level) {
    await selectGeminiThinkingModel(page, model, signal);
    await writeMusicDiagnostic(SOURCE_TEXT_CHAT_MODEL_SELECTED, { provider: AiPlanningFallbackProvider.GeminiChat, model, status: SOURCE_TEXT_SELECTED_WITH_THINKING_LEVEL });
    return;
  }
  const requestedModelLabel = CINEMATIC_CHAT_MODEL_LABELS[model];
  if (requestedModelLabel && (await geminiModelStillSelected(page, model, requestedModelLabel))) return;
  await waitForGeminiModelUi(page, signal);
  const baseModelLabel = GEMINI_CHAT_BASE_MODEL_LABELS[model];
  if (!baseModelLabel) throw new Error(CHAT_UI_AUTOMATION_MESSAGES.GEMINI_MODEL_UNAVAILABLE);
  let modelButton = await getGeminiModelButton(page).catch(() => undefined);
  if (!modelButton) {
    appWarn(CHAT_UI_AUTOMATION_MESSAGES.GEMINI_MODEL_PICKER_NOT_FOUND);
    await writeMusicDiagnostic(SOURCE_TEXT_CHAT_MODEL_SELECTION_FAILED, { provider: AiPlanningFallbackProvider.GeminiChat, model, stage: SOURCE_TEXT_MODEL_PICKER, code: SOURCE_TEXT_PICKER_NOT_FOUND });
    if (allowDefaultModel) return;
    throw new Error(CHAT_UI_AUTOMATION_MESSAGES.GEMINI_MODEL_PICKER_NOT_FOUND);
  }
  const currentModelLabel = _.trim(await modelButton.innerText().catch(() => MR.MOTION_TEXT_EMPTY));
  if (requestedModelLabel.test(currentModelLabel)) {
    if (parseGeminiChatModel(model)?.model === AiPlanningChatModel.GeminiFlash) {
      await clickPlanningControl(modelButton, signal);
      try {
        await assertGeminiFlashQuota(page, model);
      } finally {
        await page.keyboard.press(SOURCE_TEXT_ESCAPE).catch(() => undefined);
      }
    }
    await writeMusicDiagnostic(SOURCE_TEXT_CHAT_MODEL_SELECTED, { provider: AiPlanningFallbackProvider.GeminiChat, model, status: SOURCE_TEXT_ALREADY_SELECTED });
    markGeminiModel(page, model);
    return;
  }
  await clickPlanningControl(modelButton, signal);
  await assertGeminiFlashQuota(page, model);
  if ((await clickChatModelOption(page, requestedModelLabel)) && (await waitForSelectedModelLabel(page, CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_MODEL_BUTTON_SELECTOR, requestedModelLabel))) {
    await writeMusicDiagnostic(SOURCE_TEXT_CHAT_MODEL_SELECTED, { provider: AiPlanningFallbackProvider.GeminiChat, model, status: SOURCE_TEXT_SELECTED });
    markGeminiModel(page, model);
    return;
  }
  const thinkingLevelLabel = GEMINI_CHAT_THINKING_LEVEL_LABELS[model];
  if (!thinkingLevelLabel) {
    await page.keyboard.press(SOURCE_TEXT_ESCAPE).catch(() => undefined);
    appWarn(CHAT_UI_AUTOMATION_MESSAGES.GEMINI_MODEL_UNAVAILABLE);
    await writeMusicDiagnostic(SOURCE_TEXT_CHAT_MODEL_SELECTION_FAILED, { provider: AiPlanningFallbackProvider.GeminiChat, model, code: SOURCE_TEXT_MODEL_UNAVAILABLE });
    if (allowDefaultModel) return;
    throw new Error(CHAT_UI_AUTOMATION_MESSAGES.GEMINI_MODEL_UNAVAILABLE);
  }
  await page.keyboard.press(SOURCE_TEXT_ESCAPE).catch(() => undefined);
  modelButton = await getGeminiModelButton(page);
  const fallbackCurrentModelLabel = _.trim(await modelButton.innerText().catch(() => MR.MOTION_TEXT_EMPTY));
  if (!baseModelLabel.test(fallbackCurrentModelLabel)) {
    await clickPlanningControl(modelButton, signal);
    if (!(await clickChatModelOption(page, baseModelLabel))) {
      await page.keyboard.press(SOURCE_TEXT_ESCAPE).catch(() => undefined);
      appWarn(CHAT_UI_AUTOMATION_MESSAGES.GEMINI_BASE_MODEL_UNAVAILABLE);
      await writeMusicDiagnostic(SOURCE_TEXT_CHAT_MODEL_SELECTION_FAILED, { provider: AiPlanningFallbackProvider.GeminiChat, model, code: SOURCE_TEXT_BASE_MODEL_UNAVAILABLE });
      if (allowDefaultModel) return;
      throw new Error(CHAT_UI_AUTOMATION_MESSAGES.GEMINI_BASE_MODEL_UNAVAILABLE);
    }
  }
  modelButton = await getGeminiModelButton(page);
  await clickPlanningControl(modelButton, signal);
  const thinkingLevelTrigger = page
    .getByRole(SOURCE_TEXT_MENUITEM, { name: CINEMATIC_CHAT_PLANNING_CONFIG.THINKING_LEVEL_NAME_PATTERN })
    .or(page.getByRole(SOURCE_TEXT_BUTTON, { name: CINEMATIC_CHAT_PLANNING_CONFIG.THINKING_LEVEL_NAME_PATTERN }))
    .filter({ visible: true })
    .first();
  if (await thinkingLevelTrigger.isVisible().catch(() => false)) await clickPlanningControl(thinkingLevelTrigger, signal);
  if (await clickChatModelOption(page, thinkingLevelLabel)) {
    await writeMusicDiagnostic(SOURCE_TEXT_CHAT_MODEL_SELECTED, { provider: AiPlanningFallbackProvider.GeminiChat, model, status: SOURCE_TEXT_SELECTED_WITH_THINKING_LEVEL });
    return;
  }
  await page.keyboard.press(SOURCE_TEXT_ESCAPE).catch(() => undefined);
  appWarn(CHAT_UI_AUTOMATION_MESSAGES.GEMINI_THINKING_UNAVAILABLE);
  await writeMusicDiagnostic(SOURCE_TEXT_CHAT_MODEL_SELECTION_FAILED, { provider: AiPlanningFallbackProvider.GeminiChat, model, code: SOURCE_TEXT_THINKING_LEVEL_UNAVAILABLE });
  if (allowDefaultModel) return;
  throw new Error(CHAT_UI_AUTOMATION_MESSAGES.GEMINI_THINKING_UNAVAILABLE);
};
const isGrokSecurityChallengeActive = async (page: Page, chatReady: boolean): Promise<boolean> => {
  const title = await page.title().catch(() => MR.MOTION_TEXT_EMPTY);
  const bodyText = await page
    .locator(SOURCE_TEXT_BODY)
    .innerText()
    .catch(() => MR.MOTION_TEXT_EMPTY);
  const hasChallengeFrame = await page
    .locator(CINEMATIC_CHAT_PLANNING_CONFIG.GROK_CHALLENGE_FRAME_SELECTOR)
    .filter({ visible: true })
    .count()
    .then((count) => count > 0)
    .catch(() => false);
  const challengeTitleVisible = CINEMATIC_CHAT_PLANNING_CONFIG.GROK_CHALLENGE_TEXT_PATTERN.test(title);
  const challengeBodyVisible = !chatReady && CINEMATIC_CHAT_PLANNING_CONFIG.GROK_CHALLENGE_TEXT_PATTERN.test(bodyText);
  return hasChallengeFrame || challengeTitleVisible || challengeBodyVisible;
};
const isGrokChatReady = async (page: Page): Promise<boolean> => {
  if (page.isClosed()) return false;
  let currentUrl: URL;
  try {
    currentUrl = new URL(page.url());
  } catch {
    return false;
  }
  if (!(currentUrl.hostname === SOURCE_TEXT_GROK_COM || currentUrl.hostname.endsWith(SOURCE_TEXT_GROK_COM_2))) return false;
  const input = page.locator(CINEMATIC_CHAT_PLANNING_CONFIG.GROK_INPUT_SELECTOR).filter({ visible: true }).last();
  const [visible, enabled, editable] = await Promise.all([input.isVisible().catch(() => false), input.isEnabled().catch(() => false), input.isEditable().catch(() => false)]);
  return visible && enabled && editable;
};
const ensureGrokReady = async (page: Page, request: ChatPlanningRequest): Promise<void> => {
  const context = page.context();
  const contextWasReady = grokReadyContexts.has(context);
  const startedAt = Date.now();
  let challengeWasVisible = false;
  let challengeActiveLastPoll = false;
  let stableReadyPolls = 0;
  let previousReadyUrl: string = MR.MOTION_TEXT_EMPTY;
  while (Date.now() - startedAt < CINEMATIC_CHAT_PLANNING_CONFIG.GROK_CHALLENGE_WAIT_TIMEOUT_MS) {
    throwIfPlanningCancelled(request.signal);
    if (page.isClosed()) throw new Error(SOURCE_TEXT_GROK_CHAT_PAGE_CLOSED_DURING_BOOTSTRAP);
    if (!challengeWasVisible && Date.now() - startedAt > CINEMATIC_CHAT_PLANNING_CONFIG.GROK_NOT_READY_TIMEOUT_MS && !(await isGrokChatReady(page))) break;
    const chatReady = await isGrokChatReady(page);
    const challengeActive = await isGrokSecurityChallengeActive(page, chatReady);
    if (challengeActive) {
      grokReadyContexts.delete(context);
      stableReadyPolls = 0;
      previousReadyUrl = MR.MOTION_TEXT_EMPTY;
      challengeWasVisible = true;
      if (!challengeActiveLastPoll) reportCaptchaAlert(CAPTCHA_ALERT.SOURCE.GROK);
      if (request.chromeHeadless !== false) throw new Error(CINEMATIC_CHAT_PLANNING_CONFIG.ERROR_GROK_SECURITY_HEADLESS);
      if (!challengeActiveLastPoll) {
        appWarn(CHAT_UI_AUTOMATION_MESSAGES.CLOUDFLARE_CHALLENGE_NOTICE);
        await page.bringToFront().catch(() => undefined);
      }
      challengeActiveLastPoll = true;
      await delayAsync(CINEMATIC_CHAT_PLANNING_CONFIG.GROK_CHALLENGE_POLL_MS);
      continue;
    }
    challengeActiveLastPoll = false;
    const currentUrl = page.url();
    stableReadyPolls = chatReady ? (_.isEqual(currentUrl, previousReadyUrl) ? _.add(stableReadyPolls, 1) : 1) : 0;
    previousReadyUrl = chatReady ? currentUrl : MR.MOTION_TEXT_EMPTY;
    const requiredStablePolls = challengeWasVisible ? CINEMATIC_CHAT_PLANNING_CONFIG.GROK_POST_CHALLENGE_READY_STABLE_POLLS : CINEMATIC_CHAT_PLANNING_CONFIG.GROK_READY_STABLE_POLLS;
    if (stableReadyPolls >= requiredStablePolls) {
      grokReadyContexts.add(context);
      appLog(challengeWasVisible ? CHAT_UI_AUTOMATION_MESSAGES.CLOUDFLARE_VERIFIED : contextWasReady ? CHAT_UI_AUTOMATION_MESSAGES.CLOUDFLARE_ROOM_READY : CHAT_UI_AUTOMATION_MESSAGES.CHAT_UI_READY);
      return;
    }
    await delayAsync(CINEMATIC_CHAT_PLANNING_CONFIG.GROK_CHALLENGE_POLL_MS);
  }
  if (challengeWasVisible) throw new Error(SOURCE_TEXT_GROK_SECURITY_VERIFICATION_TIMEOUT);
  const pageTitle = await page.title().catch(() => MR.MOTION_TEXT_EMPTY);
  throw new Error(CINEMATIC_CHAT_PLANNING_CONFIG.GROK_NOT_READY_DETAIL(SOURCE_TEXT_GROK_CHAT_NOT_READY_OR_LOGIN, page.url(), pageTitle));
};
const getGrokBootstrapMutex = (context: BrowserContext): SimpleMutex => {
  const existingMutex = grokBootstrapMutexes.get(context);
  if (existingMutex) return existingMutex;
  const mutex = new SimpleMutex();
  grokBootstrapMutexes.set(context, mutex);
  return mutex;
};
const ensureChatGptReady = async (page: Page, accountEmail: string): Promise<void> => {
  const input = page.locator(CINEMATIC_CHAT_PLANNING_CONFIG.CHATGPT_INPUT_SELECTOR).last();
  if (await input.isVisible().catch(() => false)) return;
  const cookieRejectControl = page.locator(CINEMATIC_CHAT_PLANNING_CONFIG.CHATGPT_COOKIE_REJECT_SELECTOR).first();
  const cookieFallbackControl = page.locator(CINEMATIC_CHAT_PLANNING_CONFIG.CHATGPT_COOKIE_ACTION_SELECTOR).last();
  if (await cookieRejectControl.isVisible().catch(() => false)) await cookieRejectControl.click();
  else if (await cookieFallbackControl.isVisible().catch(() => false)) await cookieFallbackControl.click();
  const loginControl = page.locator(CINEMATIC_CHAT_PLANNING_CONFIG.CHATGPT_LOGIN_SELECTOR).first();
  if (await loginControl.isVisible().catch(() => false)) {
    await humanClick(page, loginControl);
    await page.waitForLoadState(SOURCE_TEXT_DOMCONTENTLOADED).catch(() => {});
  }
  const googleLoginControl = page.locator(CINEMATIC_CHAT_PLANNING_CONFIG.CHATGPT_GOOGLE_LOGIN_SELECTOR).first();
  if (await googleLoginControl.isVisible().catch(() => false)) {
    const popupPromise = page
      .context()
      .waitForEvent(SOURCE_TEXT_PAGE, { timeout: 5000 })
      .catch(() => undefined);
    await humanClick(page, googleLoginControl);
    const authPage = (await popupPromise) || page;
    await authPage.waitForLoadState(SOURCE_TEXT_DOMCONTENTLOADED).catch(() => {});
    const accountControl = authPage.getByText(accountEmail, { exact: false }).first();
    if (await accountControl.isVisible().catch(() => false)) await accountControl.click();
    if (authPage !== page) await authPage.waitForEvent(SOURCE_TEXT_CLOSE_2, { timeout: CINEMATIC_CHAT_PLANNING_CONFIG.PAGE_READY_TIMEOUT_MS }).catch(() => {});
  }
  try {
    await input.waitFor({ state: SOURCE_TEXT_VISIBLE, timeout: CINEMATIC_CHAT_PLANNING_CONFIG.PAGE_READY_TIMEOUT_MS });
  } catch (error) {
    throw new Error(CHAT_UI_AUTOMATION_MESSAGES.CHATGPT_LOGIN_INCOMPLETE(page.url(), await page.title().catch(() => MR.MOTION_TEXT_EMPTY), _.toString(_.get(error, SOURCE_TEXT_MESSAGE, error))));
  }
};
const generateWithGeminiChat = async (request: ChatPlanningRequest): Promise<string> => {
  throwIfPlanningCancelled(request.signal);
  const started = Date.now();
  const phases: Record<string, number> = {};
  let room: Page | undefined;
  let ok = false;
  const browser = await getOrLaunchProviderBrowser(request.provider, request.chromeHeadless);
  const releaseActivity = await acquireGeminiActivityUse(browser.context, request.signal);
  try {
    const activeRoom = await createRoom(browser.context, EXTERNAL_URLS.GEMINI_CHAT, geminiRooms, getPlanningRoomKey(request), request.signal);
    room = activeRoom;
    phases.tab = Date.now();
    await withGeminiSession(
      activeRoom,
      async () => {
        await getLastVisibleLocator(activeRoom, CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_INPUT_SELECTOR, request.artifactType === SOURCE_TEXT_MUSIC_MIXER_RANKING ? 120000 : CINEMATIC_CHAT_PLANNING_CONFIG.PAGE_READY_TIMEOUT_MS);
        await delayAsync(CINEMATIC_CHAT_PLANNING_CONFIG.HUMAN_ACTION_SETTLE_MS);
        await selectGeminiChatModel(activeRoom, request.model, request.allowDefaultGeminiModel, request.signal);
      },
      { signal: request.signal, expected: request.attachments?.length, onProgress: request.onUploadProgress, retainBrowser: retainGlobalBrowser },
    );
    phases.model = Date.now();
    const response = await submitPrompt(
      activeRoom,
      getPlanningRoomKey(request),
      request.prompt,
      CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_INPUT_SELECTOR,
      CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_SEND_SELECTOR,
      CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_RESPONSE_SELECTOR,
      CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_BUSY_SELECTOR,
      request.expectedSceneIds || [],
      request.attachments || [],
      request.completionMarker,
      request.artifactType,
      request.requestId,
      request.signal,
      request.submission,
      request.promptMessageLimit,
      request.onUploadProgress,
      request.thinkingStallTimeoutMs,
    );
    scheduleChatBrowserCleanup();
    ok = true;
    return response;
  } finally {
    phases.done = Date.now();
    writeGeminiTiming(room, request, started, phases, ok);
    releaseActivity();
  }
};
const ensureDeepSeekReady = async (room: Page, request: ChatPlanningRequest): Promise<void> => {
  const input = room.locator(D.INPUT).filter({ visible: true }).last();
  const startedAt = Date.now();
  const readyDeadline = startedAt + CINEMATIC_CHAT_PLANNING_CONFIG.PAGE_READY_TIMEOUT_MS;
  const deadline = request.chromeHeadless === false ? readyDeadline + D.LOGIN_TIMEOUT_MS : readyDeadline;
  let loginLogged = false;
  while (Date.now() < deadline && !room.isClosed()) {
    throwIfPlanningCancelled(request.signal);
    await throwIfDeepSeekAccountUnavailable(room);
    if (await input.isVisible().catch(() => false)) return;
    if (!loginLogged && Date.now() >= readyDeadline) {
      appWarn(D.LOGIN_WAIT_LOG);
      loginLogged = true;
    }
    await delayAsync(CINEMATIC_CHAT_PLANNING_CONFIG.SUBMISSION_POLL_MS);
  }
  throwIfPlanningCancelled(request.signal);
  throw new Error(D.LOGIN_ERROR);
};
const generateWithDeepSeekChat = async (request: ChatPlanningRequest): Promise<string> => {
  throwIfPlanningCancelled(request.signal);
  const browser = await getOrLaunchProviderBrowser(request.provider, request.chromeHeadless);
  const room = await createRoom(browser.context, EXTERNAL_URLS.DEEPSEEK_CHAT, deepseekRooms, getPlanningRoomKey(request), request.signal);
  await ensureDeepSeekReady(room, request);
  await selectDeepSeekChatModel(room, request.model, request.signal);
  const response = await submitPrompt(room, getPlanningRoomKey(request), request.prompt, D.INPUT, D.SEND, D.RESPONSE, D.BUSY, request.expectedSceneIds || [], request.attachments || [], request.completionMarker, request.artifactType, request.requestId, request.signal, request.submission, request.promptMessageLimit);
  scheduleChatBrowserCleanup();
  return response;
};
const ensureClaudeReady = async (room: Page, request: ChatPlanningRequest): Promise<void> => {
  const input = room.locator(CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_INPUT_SELECTOR).filter({ visible: true }).last();
  const ready = await input
    .waitFor({ state: SOURCE_TEXT_VISIBLE, timeout: CINEMATIC_CHAT_PLANNING_CONFIG.PAGE_READY_TIMEOUT_MS })
    .then(() => true)
    .catch(() => false);
  throwIfPlanningCancelled(request.signal);
  if (ready) return;
  if (request.chromeHeadless !== false) throw new Error(CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_LOGIN_REQUIRED_ERROR);
  appWarn(CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_LOGIN_WAIT_LOG);
  const deadline = Date.now() + CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_LOGIN_TIMEOUT_MS;
  while (Date.now() < deadline) {
    throwIfPlanningCancelled(request.signal);
    if (room.isClosed()) throw new Error(CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_LOGIN_REQUIRED_ERROR);
    if (await input.isVisible().catch(() => false)) return;
    await delayAsync(CINEMATIC_CHAT_PLANNING_CONFIG.SUBMISSION_POLL_MS);
  }
  throw new Error(CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_LOGIN_REQUIRED_ERROR);
};
const generateWithClaudeChat = async (request: ChatPlanningRequest): Promise<string> => {
  throwIfPlanningCancelled(request.signal);
  const browser = await getOrLaunchProviderBrowser(request.provider, request.chromeHeadless);
  const room = await createRoom(browser.context, EXTERNAL_URLS.CLAUDE_CHAT, claudeRooms, getPlanningRoomKey(request), request.signal);
  await ensureClaudeReady(room, request);
  await selectClaudeChatModel(room, request.model, request.signal);
  const response = await submitPrompt(
    room,
    getPlanningRoomKey(request),
    request.prompt,
    CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_INPUT_SELECTOR,
    CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_SEND_SELECTOR,
    CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_RESPONSE_SELECTOR,
    CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_BUSY_SELECTOR,
    request.expectedSceneIds || [],
    request.attachments || [],
    request.completionMarker,
    request.artifactType,
    request.requestId,
    request.signal,
    request.submission,
    request.promptMessageLimit,
  );
  scheduleChatBrowserCleanup();
  return response;
};
const ensureMetaAiReady = async (room: Page, request: ChatPlanningRequest): Promise<void> => {
  const input = room.locator(M.INPUT).filter({ visible: true }).last();
  const loginBtn = room.locator(M.LOGIN_BUTTON).filter({ visible: true }).first();
  const ready = await input
    .waitFor({ state: SOURCE_TEXT_VISIBLE, timeout: CINEMATIC_CHAT_PLANNING_CONFIG.PAGE_READY_TIMEOUT_MS })
    .then(async () => !(await loginBtn.isVisible().catch(() => false)))
    .catch(() => false);
  throwIfPlanningCancelled(request.signal);
  if (ready) return;
  if (request.chromeHeadless !== false) throw new Error(M.LOGIN_ERROR);
  appWarn(M.LOGIN_WAIT_LOG);
  const deadline = Date.now() + CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_LOGIN_TIMEOUT_MS;
  while (Date.now() < deadline) {
    throwIfPlanningCancelled(request.signal);
    if (room.isClosed()) throw new Error(M.LOGIN_ERROR);
    const inputVisible = await input.isVisible().catch(() => false);
    const loginVisible = await loginBtn.isVisible().catch(() => false);
    if (inputVisible && !loginVisible) return;
    await delayAsync(CINEMATIC_CHAT_PLANNING_CONFIG.SUBMISSION_POLL_MS);
  }
  throw new Error(M.LOGIN_ERROR);
};
const generateWithMetaAiChat = async (request: ChatPlanningRequest): Promise<string> => {
  throwIfPlanningCancelled(request.signal);
  const browser = await getOrLaunchProviderBrowser(request.provider, request.chromeHeadless);
  const room = await createRoom(browser.context, EXTERNAL_URLS.META_AI_CHAT, metaAiRooms, getPlanningRoomKey(request), request.signal);
  await ensureMetaAiReady(room, request);
  await selectMetaAiChatModel(room, request.model);
  const response = await submitPrompt(room, getPlanningRoomKey(request), request.prompt, M.INPUT, M.SEND, M.RESPONSE, M.BUSY, request.expectedSceneIds || [], request.attachments || [], request.completionMarker, request.artifactType, request.requestId, request.signal, request.submission, request.promptMessageLimit);
  scheduleChatBrowserCleanup();
  return response;
};
export const getChatPlanningRoom = (request: ChatPlanningRoomIdentity): Page | undefined => getProviderRooms(request.provider)?.get(getPlanningRoomKey(request));
const prepareChatPlanningRoomTask = async (request: ChatPlanningRequest): Promise<void> => {
  await manualCleanupFlights.get(request.provider);
  throwIfPlanningCancelled(request.signal);
  if (_.isEqual(request.provider, AiPlanningFallbackProvider.MetaAi)) {
    const browser = await getOrLaunchProviderBrowser(request.provider, request.chromeHeadless);
    const room = await createRoom(browser.context, EXTERNAL_URLS.META_AI_CHAT, metaAiRooms, getPlanningRoomKey(request), request.signal);
    await ensureMetaAiReady(room, request);
    return;
  }
  if (_.isEqual(request.provider, AiPlanningFallbackProvider.DeepSeekChat)) {
    const browser = await getOrLaunchProviderBrowser(request.provider, request.chromeHeadless);
    const room = await createRoom(browser.context, EXTERNAL_URLS.DEEPSEEK_CHAT, deepseekRooms, getPlanningRoomKey(request), request.signal);
    await ensureDeepSeekReady(room, request);
    return;
  }
  if (_.isEqual(request.provider, AiPlanningFallbackProvider.ClaudeChat)) {
    const browser = await getOrLaunchProviderBrowser(request.provider, request.chromeHeadless);
    const room = await createRoom(browser.context, EXTERNAL_URLS.CLAUDE_CHAT, claudeRooms, getPlanningRoomKey(request), request.signal);
    await ensureClaudeReady(room, request);
    return;
  }
  if (_.isEqual(request.provider, AiPlanningFallbackProvider.GeminiChat)) {
    const browser = await getOrLaunchProviderBrowser(request.provider, request.chromeHeadless);
    const releaseActivity = await acquireGeminiActivityUse(browser.context, request.signal);
    try {
      const room = await createRoom(browser.context, EXTERNAL_URLS.GEMINI_CHAT, geminiRooms, getPlanningRoomKey(request), request.signal);
      await withGeminiSession(room, () => waitForGeminiModelUi(room, request.signal, AIR.READINESS_TIMEOUT_MS), { signal: request.signal, expected: request.attachments?.length, onProgress: request.onUploadProgress, retainBrowser: retainGlobalBrowser });
      return;
    } finally {
      releaseActivity();
    }
  }
  if (_.isEqual(request.provider, AiPlanningFallbackProvider.ChatGptUi)) {
    const browser = await getOrLaunchProviderBrowser(request.provider, request.chromeHeadless);
    const room = await createRoom(browser.context, EXTERNAL_URLS.CHATGPT, chatGptRooms, getPlanningRoomKey(request), request.signal);
    await ensureChatGptReady(room, browser.account.email);
    return;
  }
  if (_.isEqual(request.provider, AiPlanningFallbackProvider.GrokChat)) {
    const browser = await getOrLaunchGrokBrowser(request.chromeHeadless);
    const releaseBootstrap = await getGrokBootstrapMutex(browser.context).acquire();
    try {
      const room = await createRoom(browser.context, EXTERNAL_URLS.GROK_CHAT, grokRooms, getPlanningRoomKey(request), request.signal);
      await ensureGrokReady(room, request);
    } finally {
      releaseBootstrap();
    }
  }
};
const generateWithGrokChat = async (request: ChatPlanningRequest): Promise<string> => {
  throwIfPlanningCancelled(request.signal);
  const browser = await getOrLaunchGrokBrowser(request.chromeHeadless);
  const releaseBootstrap = await getGrokBootstrapMutex(browser.context).acquire();
  let room: Page;
  try {
    room = await createRoom(browser.context, EXTERNAL_URLS.GROK_CHAT, grokRooms, getPlanningRoomKey(request), request.signal);
    await ensureGrokReady(room, request);
  } finally {
    releaseBootstrap();
  }
  await selectChatModel(room, request.model, CINEMATIC_CHAT_PLANNING_CONFIG.GROK_MODEL_BUTTON_SELECTOR);
  const response = await submitPrompt(
    room,
    getPlanningRoomKey(request),
    request.prompt,
    CINEMATIC_CHAT_PLANNING_CONFIG.GROK_INPUT_SELECTOR,
    CINEMATIC_CHAT_PLANNING_CONFIG.GROK_SEND_SELECTOR,
    CINEMATIC_CHAT_PLANNING_CONFIG.GROK_RESPONSE_SELECTOR,
    CINEMATIC_CHAT_PLANNING_CONFIG.GROK_BUSY_SELECTOR,
    request.expectedSceneIds || [],
    request.attachments || [],
    request.completionMarker,
    request.artifactType,
    request.requestId,
    request.signal,
    request.submission,
    request.promptMessageLimit,
  );
  scheduleChatBrowserCleanup();
  return response;
};
const generateWithChatGptUi = async (request: ChatPlanningRequest): Promise<string> => {
  throwIfPlanningCancelled(request.signal);
  const browser = await getOrLaunchProviderBrowser(request.provider, request.chromeHeadless);
  const room = await createRoom(browser.context, EXTERNAL_URLS.CHATGPT, chatGptRooms, getPlanningRoomKey(request), request.signal);
  await ensureChatGptReady(room, browser.account.email);
  const response = await submitPrompt(
    room,
    getPlanningRoomKey(request),
    request.prompt,
    CINEMATIC_CHAT_PLANNING_CONFIG.CHATGPT_INPUT_SELECTOR,
    CINEMATIC_CHAT_PLANNING_CONFIG.CHATGPT_SEND_SELECTOR,
    CINEMATIC_CHAT_PLANNING_CONFIG.CHATGPT_RESPONSE_SELECTOR,
    CINEMATIC_CHAT_PLANNING_CONFIG.CHATGPT_BUSY_SELECTOR,
    request.expectedSceneIds || [],
    request.attachments || [],
    request.completionMarker,
    request.artifactType,
    request.requestId,
    request.signal,
    request.submission,
    request.promptMessageLimit,
  );
  scheduleChatBrowserCleanup();
  return response;
};
const providerNames: Record<AiPlanningFallbackProvider, string> = {
  [AiPlanningFallbackProvider.GeminiChat]: SOURCE_TEXT_GEMINI_CHAT,
  [AiPlanningFallbackProvider.GrokChat]: SOURCE_TEXT_GROK_CHAT,
  [AiPlanningFallbackProvider.ChatGptUi]: SOURCE_TEXT_CHATGPT,
  [AiPlanningFallbackProvider.ClaudeChat]: C.CLAUDE,
  [AiPlanningFallbackProvider.DeepSeekChat]: XRT.DEEPSEEK_NAME,
  [AiPlanningFallbackProvider.MetaAi]: M.NAME,
  [AiPlanningFallbackProvider.Disabled]: SOURCE_TEXT_DISABLED,
};
const providerGenerators: Partial<Record<AiPlanningFallbackProvider, (request: ChatPlanningRequest) => Promise<string>>> = {
  [AiPlanningFallbackProvider.GeminiChat]: generateWithGeminiChat,
  [AiPlanningFallbackProvider.GrokChat]: generateWithGrokChat,
  [AiPlanningFallbackProvider.ChatGptUi]: generateWithChatGptUi,
  [AiPlanningFallbackProvider.ClaudeChat]: generateWithClaudeChat,
  [AiPlanningFallbackProvider.DeepSeekChat]: generateWithDeepSeekChat,
  [AiPlanningFallbackProvider.MetaAi]: generateWithMetaAiChat,
};
const generatePlanningWithChatUiTask = async (request: ChatPlanningRequest): Promise<{ text: string; provider: AiPlanningFallbackProvider }> => {
  if (_.isEqual(request.provider, AiPlanningFallbackProvider.Disabled)) throw new Error(CHAT_UI_AUTOMATION_MESSAGES.FALLBACK_DISABLED);
  throwIfPlanningCancelled(request.signal);
  await manualCleanupFlights.get(request.provider);
  throwIfPlanningCancelled(request.signal);
  const roomKey = getPlanningRoomKey(request);
  const planningMutex = planningMutexes.get(roomKey) || new SimpleMutex();
  planningMutexes.set(roomKey, planningMutex);
  const mutexStartedAt = Date.now();
  const release = await planningMutex.acquire();
  let cancelledRoomCleanup: Promise<void> | undefined;
  const closeCancelledRoom = () => {
    if (request.submission?.attempted && (request.signal?.reason === AIR.TIMEOUT_REASON || request.signal?.reason === AIR.READINESS_TIMEOUT_REASON)) return;
    cancelledRoomCleanup ??= closeChatPlanningRoom(request)
      .then(() => closeChatBrowserIfIdle())
      .then(() => undefined)
      .catch(() => undefined);
  };
  request.signal?.addEventListener(SOURCE_TEXT_ABORT, closeCancelledRoom, { once: true });
  let responseCompleted = false;
  const diagnosticBase = { runId: request.requestId || request.projectId, workerId: request.workerId, provider: request.provider, model: request.model, stage: request.artifactType || SOURCE_TEXT_PLANNING, attachmentCount: request.attachments?.length || 0 };
  await writeMusicDiagnostic(SOURCE_TEXT_CHAT_REQUEST_STARTED, { ...diagnosticBase, elapsedMs: Date.now() - mutexStartedAt });
  const isMusicMixerRequest = request.artifactType === SOURCE_TEXT_MUSIC_MIXER_RANKING;
  if (isMusicMixerRequest) activeMusicMixerRequests++;
  try {
    throwIfPlanningCancelled(request.signal);
    appLog(CHAT_UI_AUTOMATION_MESSAGES.PLANNING_QUEUE_ACQUIRED(request.workerId || CINEMATIC_CHAT_PLANNING_CONFIG.DEFAULT_WORKER_ID, providerNames[request.provider], request.projectId, Date.now() - mutexStartedAt));
    const generator = providerGenerators[request.provider];
    if (!generator) throw new Error(CHAT_UI_AUTOMATION_MESSAGES.FALLBACK_UNSUPPORTED);
    let lastError: unknown;
    let roomRetryClicks = request.submission?.pending?.retryClicks || 0;
    const maxRecoveryAttempts = RECOVERY.SAME_ROOM_RETRIES + 1;
    for (let recoveryAttempt = request.submission?.pending?.recoveryAttempt || 0; recoveryAttempt <= maxRecoveryAttempts; recoveryAttempt++) {
      try {
        await writeMusicDiagnostic(SOURCE_TEXT_CHAT_ATTEMPT_STARTED, { ...diagnosticBase, attempt: recoveryAttempt + 1 });
        await delayAsync(CINEMATIC_CHAT_PLANNING_CONFIG.ROOM_REQUEST_COOLDOWN_MS);
        throwIfPlanningCancelled(request.signal);
        if (sharedChromeTasks.switching && !request.submission?.attempted) throw new Error(BACKUP.QUOTA);
        const text = request.submission?.attempted && !request.submission.completed ? (await resumeChatPlanningResponseTask({ ...request, reloadPendingResponse: false })).text : await generator(request);
        await writeMusicDiagnostic(SOURCE_TEXT_CHAT_RESPONSE_COMPLETED, { ...diagnosticBase, attempt: recoveryAttempt + 1, responseChars: text.length, elapsedMs: Date.now() - mutexStartedAt });
        providerErrorCounts.delete(roomKey);
        saveChatResponse({ projectId: request.projectId, workerId: request.workerId, requestId: request.requestId, artifactType: request.artifactType }, text);
        responseCompleted = true;
        return { text, provider: request.provider };
      } catch (error) {
        await writeMusicDiagnostic(SOURCE_TEXT_CHAT_ATTEMPT_FAILED, { ...diagnosticBase, attempt: recoveryAttempt + 1, ...musicErrorDetails(error) });
        lastError = error;
        if (request.submission?.pending) Object.assign(request.submission.pending, { retryClicks: roomRetryClicks, recoveryAttempt });
        throwIfPlanningCancelled(request.signal);
        if (request.chromeOnlyFailFast) throw error;
        if ((await aiOutage(error, request.provider)) || (error as Record<string, unknown>)?.[BACKUP.ERROR_FLAG]) throw error;
        if (request.provider === AiPlanningFallbackProvider.GeminiChat) {
          const interruptedRoom = geminiRooms.get(roomKey);
          if (interruptedRoom) await waitForGeminiSession(interruptedRoom, { signal: request.signal, expected: request.attachments?.length, onProgress: request.onUploadProgress, retainBrowser: retainGlobalBrowser });
        }
        if (request.oneGeneration && request.artifactType?.startsWith(RT_MAINTENANCE.MOTION_HTML) && (request.submission?.attempted || isFinalChatResponseError(error))) {
          const completedFailure = isCompletedChatResponseError(error);
          if (request.submission && completedFailure) request.submission.completed = true;
          if (!(canRegenerateChatResponse(error, request.artifactType) && (completedFailure || request.submission?.completed))) {
            const failure = request.submission?.attempted && !request.submission.completed ? uncertainChatSubmission(request.provider) : error instanceof Error ? error : new Error(String(error));
            throw Object.assign(failure, { [RECOVERY.COMPLETE]: true, ...(failure !== error ? { cause: error } : {}) });
          }
        }
        const errorMessage = _.toString(_.get(error, SOURCE_TEXT_MESSAGE, error));
        const retryable = AIR.TRANSPORT.test(errorMessage) || RECOVERY.RETRY_PATTERN.test(errorMessage) || isRecoverableChatRefusal(error, request.artifactType) || isResponseTimeoutError(error) || errorMessage === D.RETRY_EXHAUSTED || errorMessage === CHAT_UI_AUTOMATION_MESSAGES.INPUT_AREA_NOT_FOUND || (error instanceof ChatUploadError && error.retryable);
        if (!retryable) throw error;
        if (errorMessage === D.RETRY_EXHAUSTED && request.submission) request.submission.completed = true;
        const page = getProviderRooms(request.provider)?.get(roomKey);
        const pending = request.submission?.pending;
        if (request.provider !== AiPlanningFallbackProvider.DeepSeekChat && pending && page && !page.isClosed()) {
          for (let retryClick = 0; roomRetryClicks < RECOVERY.REGENERATE_LIMIT; retryClick++) {
            if (await page.locator(pending.busySelector).filter({ visible: true }).count()) {
              request.submission!.completed = false;
              throw Object.assign(uncertainChatSubmission(request.provider), { [RECOVERY.COMPLETE]: true, cause: lastError });
            }
            const snapshots = await getChatResponseSnapshots(page, pending.responseSelector, request.artifactType).catch(() => []);
            const currentResponse = snapshots.length > pending.initialCount || snapshots.some((snapshot) => !pending.initialResponseSnapshots.some((initial) => initial.identity === snapshot.identity && initial.text === snapshot.text));
            if (retryClick === 0 && !currentResponse) break;
            if (CINEMATIC_CHAT_PLANNING_CONFIG.ROOM_REQUEST_COOLDOWN_MS > 0) await delayAsync(RECOVERY.RETRY_CLICK_COOLDOWN_MS * (roomRetryClicks + 1));
            throwIfPlanningCancelled(request.signal);
            if (!(await clickCurrentChatRetry(page, request.signal).catch(() => false))) {
              request.onRecovery?.(RECOVERY.CLICK_UNAVAILABLE);
              break;
            }
            pending.retryClicks = ++roomRetryClicks;
            request.submission!.completed = false;
            pending.initialCount = snapshots.length;
            pending.initialResponseSnapshots = snapshots;
            pending.regenerating = true;
            request.onRecovery?.(RECOVERY.CLICK_LOG);
            appLog(RECOVERY.CLICK_LOG);
            try {
              const result = await resumeChatPlanningResponseTask({ ...request, reloadPendingResponse: false });
              providerErrorCounts.delete(roomKey);
              await writeMusicDiagnostic(SOURCE_TEXT_CHAT_RESPONSE_COMPLETED, { ...diagnosticBase, attempt: recoveryAttempt + 1, responseChars: result.text.length, elapsedMs: Date.now() - mutexStartedAt });
              responseCompleted = true;
              return result;
            } catch (retryError) {
              throwIfPlanningCancelled(request.signal);
              if ((await aiOutage(retryError, request.provider)) || (retryError as Record<string, unknown>)?.[BACKUP.ERROR_FLAG]) throw retryError;
              request.submission!.completed = isCompletedChatResponseError(retryError);
              if (!request.submission!.completed) throw Object.assign(uncertainChatSubmission(request.provider), { [RECOVERY.COMPLETE]: true, cause: retryError });
              if ((retryError as Error).message === CINEMATIC_CHAT_PLANNING_CONFIG.REFUSAL_RESPONSE_ERROR && !isRecoverableChatRefusal(retryError, request.artifactType)) throw retryError;
              lastError = retryError;
            }
          }
        }
        if (recoveryAttempt >= maxRecoveryAttempts) throw Object.assign(lastError instanceof Error ? lastError : new Error(errorMessage), { [RECOVERY.COMPLETE]: true });
        const hungPage = RECOVERY.HUNG_PAGE.test(errorMessage);
        if (hungPage) {
          const hungLog = RECOVERY.BLOCKED_ACTION.test(errorMessage) ? RECOVERY.BLOCKED_LOG : RECOVERY.HUNG_LOG;
          request.onRecovery?.(hungLog);
          appLog(hungLog);
          await closeChatPlanningRoom(request, true);
          roomRetryClicks = 0;
          if (request.restoreContext) request.prompt = request.restoreContext();
          if (request.submission) Object.assign(request.submission, { attempted: false, completed: false, abandoned: false, pending: undefined });
          continue;
        }
        if (request.submission?.attempted && !request.submission.completed && (await geminiChatVanished(request))) {
          request.onRecovery?.(CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_VANISHED_LOG);
          appLog(CINEMATIC_CHAT_PLANNING_CONFIG.GEMINI_VANISHED_LOG);
          pendingRoomResponses.delete(roomKey);
          if (request.restoreContext) request.prompt = request.restoreContext();
          Object.assign(request.submission, { attempted: false, completed: false, abandoned: false, pending: undefined });
          continue;
        }
        if (request.submission?.attempted && !request.submission.completed) {
          if (recoveryAttempt >= RECOVERY.SAME_ROOM_RETRIES) throw Object.assign(uncertainChatSubmission(request.provider), { [RECOVERY.COMPLETE]: true, cause: lastError });
          request.onRecovery?.(RECOVERY.RETRY_LOG(recoveryAttempt + 1));
          continue;
        }
        if (recoveryAttempt < RECOVERY.SAME_ROOM_RETRIES) {
          const retryLog = page && !page.isClosed() ? RECOVERY.RETRY_LOG(recoveryAttempt + 1) : RECOVERY.RECONNECT_LOG(recoveryAttempt + 1);
          request.onRecovery?.(retryLog);
          appLog(retryLog);
          try {
            if (page && !page.isClosed()) await reloadChatPlanningRoom(request);
          } catch (reloadError) {
            request.onRecovery?.(RECOVERY.RELOAD_FAILED(String((reloadError as Error).message)));
          }
        } else {
          request.onRecovery?.(RECOVERY.REPLACE_LOG);
          appLog(RECOVERY.REPLACE_LOG);
          await closeChatPlanningRoom(request, true);
          roomRetryClicks = 0;
        }
        if (request.restoreContext) request.prompt = request.restoreContext();
        if (request.submission) Object.assign(request.submission, { attempted: false, completed: false, abandoned: false, pending: undefined });
      }
    }
    throw lastError;
  } catch (error) {
    const room = getProviderRooms(request.provider)?.get(roomKey);
    if (error instanceof Error && room && !_.get(error, MOTION_TEXT_ROOMPAGE)) Object.defineProperty(error, MOTION_TEXT_ROOMPAGE, { value: room, enumerable: false });
    await writeMusicDiagnostic(SOURCE_TEXT_CHAT_REQUEST_FAILED, { ...diagnosticBase, elapsedMs: Date.now() - mutexStartedAt, ...musicErrorDetails(error) });
    if (!_.isEqual(_.toString(_.get(error, SOURCE_TEXT_MESSAGE, error)), CINEMATIC_CHAT_PLANNING_CONFIG.CANCELLED_ERROR)) {
      appWarn(CHAT_UI_AUTOMATION_MESSAGES.PLANNING_PROVIDER_INCOMPLETE(providerNames[request.provider], _.toString(_.get(error, SOURCE_TEXT_MESSAGE, error))));
    }
    throw error;
  } finally {
    request.signal?.removeEventListener(SOURCE_TEXT_ABORT, closeCancelledRoom);
    try {
      if (request.signal?.aborted) {
        closeCancelledRoom();
        await cancelledRoomCleanup;
      } else if (responseCompleted && (request.closeRoomOnComplete ?? CINEMATIC_CHAT_PLANNING_CONFIG.CLOSE_ROOM_ON_COMPLETE)) {
        await closeChatPlanningRoom(request);
      }
    } finally {
      release();
      if (isMusicMixerRequest) {
        activeMusicMixerRequests--;
        scheduleChatBrowserCleanup();
      }
    }
  }
};
const probeBusySelectors: Partial<Record<AiPlanningFallbackProvider, string>> = {
  [AiPlanningFallbackProvider.ChatGptUi]: CINEMATIC_CHAT_PLANNING_CONFIG.CHATGPT_BUSY_SELECTOR,
  [AiPlanningFallbackProvider.DeepSeekChat]: D.BUSY,
  [AiPlanningFallbackProvider.ClaudeChat]: CINEMATIC_CHAT_PLANNING_CONFIG.CLAUDE_BUSY_SELECTOR,
  [AiPlanningFallbackProvider.GrokChat]: CINEMATIC_CHAT_PLANNING_CONFIG.GROK_BUSY_SELECTOR,
  [AiPlanningFallbackProvider.MetaAi]: M.BUSY,
};
export const probeChatPlanningRoomReady = async (request: ChatPlanningRequest): Promise<void> => {
  if (isChatBridgeEnabled()) return;
  await prepareChatPlanningRoomTask(request);
  const page = getChatPlanningRoom(request);
  const busySelector = probeBusySelectors[request.provider];
  if (page && !page.isClosed() && busySelector) await throwIfGrokRateLimited(page, busySelector);
};
export const prepareChatPlanningRoom = (request: ChatPlanningRequest): Promise<void> =>
  isChatBridgeEnabled()
    ? Promise.resolve()
    : withChromeBackupRecovery(
        async () => {
          for (let attempt = 0; ; attempt++) {
            try {
              return await prepareChatPlanningRoomTask(request);
            } catch (error) {
              throwIfPlanningCancelled(request.signal);
              const message = String((error as Error).message);
              if ((await aiOutage(error, request.provider)) || (error as Record<string, unknown>)?.[BACKUP.ERROR_FLAG] || !(AIR.TRANSPORT.test(message) || RECOVERY.RETRY_PATTERN.test(message))) throw error;
              if (attempt >= RECOVERY.SAME_ROOM_RETRIES + 1) throw Object.assign(error as Error, { [RECOVERY.COMPLETE]: true });
              const page = getChatPlanningRoom(request);
              const line = attempt >= RECOVERY.SAME_ROOM_RETRIES ? RECOVERY.REPLACE_LOG : page && !page.isClosed() ? RECOVERY.RETRY_LOG(attempt + 1) : RECOVERY.RECONNECT_LOG(attempt + 1);
              request.onRecovery?.(line);
              appLog(line);
              if (attempt >= RECOVERY.SAME_ROOM_RETRIES) await closeChatPlanningRoom(request, true);
              else if (page && !page.isClosed()) await reloadChatPlanningRoom(request).catch((reloadError) => request.onRecovery?.(RECOVERY.RELOAD_FAILED(String(reloadError))));
            }
          }
        },
        request.signal,
        request.onRecovery,
        request.provider,
        request.fallbackChain,
      );
const trackChatResponse = async <T>(request: ChatPlanningRequest, work: () => Promise<T>): Promise<T> => {
  try {
    return await work();
  } finally {
    sharedChromeTasks.trackResponse(getPlanningRoomKey(request), !!request.submission?.attempted && !request.submission.completed && !request.signal?.aborted);
  }
};
export const resumeChatPlanningResponse = (request: ChatPlanningRequest): Promise<{ text: string; provider: AiPlanningFallbackProvider }> => (isChatBridgeEnabled() ? askChatBridge(request) : sharedChromeTasks.run(() => trackChatResponse(request, () => resumeChatPlanningResponseTask(request)), request.signal));
const blockedFallbackProviders = new Map<string, number>();
const aiOutage = async (error: unknown, provider: string): Promise<boolean> => {
  const found = await classifyAiError(error, provider);
  if (found) tagAiAvailability(error, found);
  return !!found;
};
const providerBlockedUntil = (provider: string): number => Math.max(blockedFallbackProviders.get(provider) || 0, isAutoChromeSwitchEnabled() ? earliestProviderReset(provider) : aiUnavailableUntil(activeChromeId(), provider));
const stopsFallback = (error: unknown, request: ChatPlanningRequest): boolean => !!request.signal?.aborted || !!_.get(error, BACKUP.ERROR_FLAG) || !!_.get(error, AIR.UNCERTAIN_FLAG) || _.get(error, SOURCE_TEXT_MESSAGE) === CINEMATIC_CHAT_PLANNING_CONFIG.CANCELLED_ERROR || _.get(error, SOURCE_TEXT_MESSAGE) === CINEMATIC_CHAT_PLANNING_CONFIG.REFUSAL_RESPONSE_ERROR;
export const generatePlanningWithChatUi = async (request: ChatPlanningRequest): Promise<{ text: string; provider: AiPlanningFallbackProvider }> => {
  if (request.loadHeld) return generatePlanningWithChatUiWait(request);
  const release = await acquireAiLoadSlot(aiLoadPriority(request.artifactType), request.signal);
  try {
    return await generatePlanningWithChatUiWait(request);
  } finally {
    release();
  }
};
const generatePlanningWithChatUiWait = async (request: ChatPlanningRequest): Promise<{ text: string; provider: AiPlanningFallbackProvider }> => {
  for (;;) {
    try {
      return await generatePlanningWithChatUiRoutes(request);
    } catch (error) {
      const found = aiAvailabilityOf(error);
      if (!found || !isAiExhausted(error) || request.signal?.aborted || request.waitOnExhausted === false || chromeWaitPolicy() !== AI_AVAILABILITY.WAIT_POLICY.WAIT) throw error;
      const until = Math.max(Date.now() + AI_AVAILABILITY.MIN_MS, found.until);
      const line = AI_AVAILABILITY.LOG.WAIT(found.provider, formatAiUntil(until));
      request.onRecovery?.(line);
      appLog(line);
      await waitAiReset(until, request.signal);
      const resume = AI_AVAILABILITY.LOG.RESUME(found.provider);
      request.onRecovery?.(resume);
      appLog(resume);
    }
  }
};
const generatePlanningWithChatUiRoutes = async (request: ChatPlanningRequest): Promise<{ text: string; provider: AiPlanningFallbackProvider }> => {
  if (!(request.allowFallback ?? requestContext.getStore()?.aiAllowFallback) || isChatBridgeEnabled()) return generatePlanningWithChatUiOnce(request);
  const routes = [{ provider: request.provider, model: request.model }, ...aiFallbackChain().filter((route) => route.provider !== request.provider)];
  let failure: unknown;
  for (const [index, route] of routes.entries()) {
    const blockedUntil = providerBlockedUntil(route.provider);
    const outage = aiUnavailableUntil(providerChromeId(route.provider), route.provider);
    if (blockedUntil > Date.now() && (index > 0 || outage)) {
      if (outage) {
        const line = AI_AVAILABILITY.LOG.SKIP(String(route.provider), formatAiUntil(blockedUntil));
        request.onRecovery?.(line);
        appLog(line);
      }
      continue;
    }
    try {
      return await generatePlanningWithChatUiOnce({ ...request, provider: route.provider as AiPlanningFallbackProvider, model: route.model as AiPlanningChatModel, submission: index === 0 ? request.submission : undefined, fallbackChain: routes.map((item) => String(item.provider)) });
    } catch (error) {
      if (stopsFallback(error, request)) throw error;
      if (!failure || (isAiExhausted(error) && (!isAiExhausted(failure) || (aiAvailabilityOf(error)?.until || 0) < (aiAvailabilityOf(failure)?.until || 0)))) failure = error;
      if (!aiAvailabilityOf(error)) blockedFallbackProviders.set(route.provider, Date.now() + CHAT_EXECUTION_POLICY.PROVIDER_BLOCK_MS);
      const next = routes.slice(index + 1).find((candidate) => providerBlockedUntil(candidate.provider) <= Date.now());
      if (next) {
        const line = MOTION_AI_FALLBACK.LOG_SWITCH(String(route.provider), String(next.provider), _.truncate(_.toString(_.get(error, SOURCE_TEXT_MESSAGE)), { length: MOTION_AI_FALLBACK.REASON_MAX }));
        request.onRecovery?.(line);
        appLog(line);
      }
    }
  }
  if (!failure) return generatePlanningWithChatUiOnce(request);
  throw failure;
};
const generatePlanningWithChatUiOnce = (request: ChatPlanningRequest): Promise<{ text: string; provider: AiPlanningFallbackProvider }> => {
  if (request.chromeOnlyFailFast) {
    const execution = { ...request, submission: request.submission ?? { attempted: false, completed: false } };
    return sharedChromeTasks.run(() => trackChatResponse(execution, () => generatePlanningWithChatUiTask(execution)), request.signal);
  }
  if (isChatBridgeEnabled()) return askChatBridge({ ...request, submission: request.submission || { attempted: false, completed: false } });
  if (sharedChromeTasks.switching) request.onRecovery?.(BACKUP.WAIT);
  const execution = { ...request, submission: request.submission || { attempted: false, completed: false } };
  let generation = sharedChromeTasks.generation;
  let route = providerRouteGeneration(request.provider);
  return withChromeBackupRecovery(
    () => {
      const room = getChatPlanningRoom(request);
      if (generation !== sharedChromeTasks.generation || route !== providerRouteGeneration(request.provider)) {
        generation = sharedChromeTasks.generation;
        route = providerRouteGeneration(request.provider);
        execution.prompt = request.restoreContext?.() || request.prompt;
        Object.assign(execution.submission, { attempted: false, completed: false, abandoned: false, pending: undefined });
        pendingRoomResponses.delete(getPlanningRoomKey(request));
        request.onRecovery?.(BACKUP.SWITCHED);
      } else if (!execution.submission.attempted && (!room || room.isClosed()) && request.restoreContext) execution.prompt = request.restoreContext();
      return trackChatResponse(execution, () => generatePlanningWithChatUiTask(execution));
    },
    request.signal,
    request.onRecovery,
    request.provider,
    request.fallbackChain,
  );
};
