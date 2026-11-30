import { RUNTIME_TEXT as RT_SHARED } from "../../../../constants/runtime/shared.js";
import { RUNTIME_TEXT as RT_SERVER } from "../../../../constants/runtime/server.js";
import { watchHungPage } from "../../../../server/services/pageWatchdog.js";
import { PAGE_WATCHDOG } from "../../../../constants/pageWatchdog.js";
import {
  SOURCE_BROWSER_TEXT_CHANGE,
  SOURCE_TEMPLATE_API_CLIP,
  SOURCE_TEMPLATE_API_PLAYLIST_UPDATE_CLIPS,
  SOURCE_TEMPLATE_HTML,
  SOURCE_TEMPLATE_HTTP,
  SOURCE_TEMPLATE_ME_PLAYLISTS,
  SOURCE_TEMPLATE_PLAYLIST,
  SOURCE_TEMPLATE_PROFILE_DIRECTORY,
  SOURCE_TEMPLATE_REMOTE_DEBUGGING_PORT,
  SOURCE_TEMPLATE_SOURCE_WAV_TMP,
  SOURCE_TEMPLATE_SUNO_CREATE,
  SOURCE_TEMPLATE_SYMBOL_15,
  SOURCE_TEMPLATE_SYMBOL_16,
  SOURCE_TEMPLATE_SYMBOL_31,
  SOURCE_TEMPLATE_SYMBOL_36,
  SOURCE_TEMPLATE_SYMBOL_6,
  SOURCE_TEMPLATE_SYMBOL_66,
  SOURCE_TEMPLATE_USER_DATA_DIR,
  SOURCE_TEXT_256K,
  SOURCE_TEXT_ADD_TO_PLAYLIST,
  SOURCE_TEXT_ARIA_VALUEMAX,
  SOURCE_TEXT_ARIA_VALUEMIN,
  SOURCE_TEXT_ARIA_VALUENOW,
  SOURCE_TEXT_ARROWLEFT,
  SOURCE_TEXT_ARROWRIGHT,
  SOURCE_TEXT_AUDIO_INFLUENCE,
  SOURCE_TEXT_AUDIO_TRACK_ATTEMPT_FAILED,
  SOURCE_TEXT_AUDIO_TRACK_COMPLETED,
  SOURCE_TEXT_AUDIO_TRACK_EXPORTED_FROM_CACHE,
  SOURCE_TEXT_AUDIO_TRACK_FAILED,
  SOURCE_TEXT_AUDIO_TRACK_RESUMED,
  SOURCE_TEXT_AUDIO_TRACK_STARTED,
  SOURCE_TEXT_CLIPS,
  SOURCE_TEXT_CONFIGURE_GENERATION,
  SOURCE_TEXT_CONNECT_CHROME,
  SOURCE_TEXT_CREATE_PLAYLIST,
  SOURCE_TEXT_CREATE_PLAYLIST_BUTTON,
  SOURCE_TEXT_DATA_SELECTED,
  SOURCE_TEXT_DURATION_2,
  SOURCE_TEXT_BASE64,
  SOURCE_TEXT_END,
  SOURCE_TEXT_ERROR,
  SOURCE_TEXT_EXCLUDE_STYLES,
  SOURCE_TEXT_FAILED,
  SOURCE_TEXT_GENERATE_SONG,
  SOURCE_TEXT_HREF,
  SOURCE_TEXT_ID,
  SOURCE_TEXT_IGNORE,
  SOURCE_TEXT_INPUT,
  SOURCE_TEXT_LIBMP3LAME,
  SOURCE_TEXT_LINK,
  SOURCE_TEXT_MAX,
  SOURCE_TEXT_MAX_MODE,
  SOURCE_TEXT_MESSAGE,
  SOURCE_TEXT_MIN,
  SOURCE_TEXT_MP3,
  SOURCE_TEXT_OK,
  SOURCE_TEXT_OPEN_CREATE_PAGE,
  SOURCE_TEXT_PERSONALIZE_2,
  SOURCE_TEXT_SLIDER,
  SOURCE_TEXT_STATUS,
  SOURCE_TEXT_STYLE_INFLUENCE,
  SOURCE_TEXT_SUNO_DOWNLOAD_HTTP_502,
  SOURCE_TEXT_SUNO_PLAYLIST_COMPLETED,
  SOURCE_TEXT_SUNO_PLAYLIST_CREATE_RESPONSE,
  SOURCE_TEXT_SUNO_PLAYLIST_FAILED,
  SOURCE_TEXT_SUNO_SONG_ATTEMPT_FAILED,
  SOURCE_TEXT_SUNO_SONG_COMPLETED,
  SOURCE_TEXT_SUNO_SONG_STARTED,
  SOURCE_TEXT_SUNO_STAGE_FAILED,
  SOURCE_TEXT_SUNO_STAGE_STARTED,
  SOURCE_TEXT_SYMBOL_10,
  SOURCE_TEXT_UTF8,
  SOURCE_TEXT_VALUE,
  SOURCE_TEXT_VARIETY_2,
  SOURCE_TEXT_VERIFY_ACCOUNT,
  SOURCE_TEXT_VISIBLE,
  SOURCE_TEXT_VOCAL_GENDER,
  SOURCE_TEXT_WEIRDNESS_2,
  SOURCE_TEXT_XPATH,
  SOURCE_TEXT_XPATH_ANCESTOR_OR_SELF_BUTTON_1,
  SOURCE_TEXT_XPATH_ANCESTOR_ROLE_DIALOG_1,
} from "../../../../constants/sourceText";
import { delayAsync } from "../../../../lib/asyncUtils";
import _ from "lodash";
import type { Locator, Page } from "playwright";
import { readSunoPlaylistCheckpoint, writeSunoPlaylistCheckpoint } from "./sunoPlaylistCheckpointService.js";
import { addSunoClipsThroughBulkUi, openSunoBulkPlaylistDialog } from "./sunoBulkPlaylistService.js";
import { settleSunoBrowserClose } from "./sunoBrowserCleanup.js";
import { creationProgress, creationSongIds, openSunoCreationCheckpoint, runSunoCreationCheckpoint, saveSunoCreationCheckpoint, type SunoCreationCheckpoint } from "./sunoCreationCheckpointService.js";
import type { SunoCreationProgress } from "../../../../types/sunoCreationProgress.js";
import { chromium } from "playwright-extra";
import path from "path";
import fs from "fs";
import { spawn } from "child_process";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import ffmpeg from "fluent-ffmpeg";
import { getDataDirectory, getLogsDirectory } from "../../../../server/utils/paths.js";
import { REFACTOR_CONSTANTS } from "../../../../constants/refactor.js";
import { logger } from "../../../../lib/logger.js";
import { musicErrorDetails, writeMusicDiagnostic } from "../../../../server/services/musicDiagnosticService.js";
import { SUNO_AUTOMATION_CONFIG, SUNO_AUTOMATION_PATTERNS, SUNO_AUTOMATION_SELECTORS, SUNO_AUTOMATION_TEXTS, formatSunoPlaylistName, normalizeSunoPlaylistName } from "../../../../constants/sunoAutomation.js";
import { isBackupChromeActive, chromeProfilePath } from "../../../../server/services/chromeBackupService.js";
interface SunoSongInput {
  songId: string;
  title: string;
  lyrics: string;
}
interface SunoCreationResult {
  playlistUrl: string;
  createdSongIds: string[];
}
interface SunoAdvancedSettings {
  excludeStyles: string;
  vocalGender: "male" | "female" | "auto";
  duration: "auto";
  maxMode: boolean;
  weirdness: number;
  styleInfluence: number;
  audioInfluence?: number;
  variety: number;
  personalize: boolean;
}
interface ActiveSunoGeneration {
  title: string;
  songIds: string[];
}
interface SunoDownloadTrack {
  songId: string;
  title: string;
}
type SunoDownloadFormat = "mp3" | "wav";
const getSunoProfileDir = (): string => (isBackupChromeActive() ? chromeProfilePath() : path.join(getDataDirectory(), SUNO_AUTOMATION_CONFIG.SUNO_PROFILE_DIR_NAME));
const SUNO_CDP_URL = SUNO_AUTOMATION_CONFIG.SUNO_CDP_URL;
let activeSunoPage: Page | null = null;
let sunoCreationRunning = false;
let sunoCancellationRequested = false;
const convertSunoAudioToMp3 = (sourcePath: string, destinationPath: string): Promise<void> =>
  new Promise<void>((resolve, reject) => {
    ffmpeg(sourcePath)
      .noVideo()
      .audioCodec(SOURCE_TEXT_LIBMP3LAME)
      .audioBitrate(SOURCE_TEXT_256K)
      .format(SOURCE_TEXT_MP3)
      .on(SOURCE_TEXT_END, () => resolve())
      .on(SOURCE_TEXT_ERROR, reject)
      .save(destinationPath);
  });
const createSafeAudioFileName = (title: string, index: number, format: SunoDownloadFormat): string => {
  const safeTitle =
    _.filter(_.trim(title).replace(SUNO_AUTOMATION_PATTERNS.LEADING_INDEX, "").split(""), (character) => character.charCodeAt(0) >= 32)
      .join("")
      .replace(SUNO_AUTOMATION_PATTERNS.INVALID_FILE_CHARS, RT_SHARED.SYMBOL_36A9E7)
      .replace(SUNO_AUTOMATION_PATTERNS.WHITESPACES, RT_SHARED.SYMBOL_36A9E7)
      .replace(SUNO_AUTOMATION_PATTERNS.TRAILING_DOTS_SPACES, "")
      .slice(0, 140) || `${SUNO_AUTOMATION_TEXTS.DEFAULT_TRACK_PREFIX}${RT_SHARED.SYMBOL_36A9E7}${index + 1}`;
  return SOURCE_TEMPLATE_SYMBOL_15(`${safeTitle}`, `${format}`);
};
const resolveAvailableFilePath = (folderPath: string, fileName: string): string => {
  const extension = path.extname(fileName);
  const baseName = path.basename(fileName, extension);
  let candidate = path.join(folderPath, fileName);
  const variationWords = SUNO_AUTOMATION_PATTERNS.VIETNAMESE_TITLE.test(baseName.normalize("NFD")) ? SUNO_AUTOMATION_CONFIG.DUPLICATE_TITLE_WORDS_VI : SUNO_AUTOMATION_CONFIG.DUPLICATE_TITLE_WORDS_EN;
  for (const word of variationWords) {
    if (!fs.existsSync(candidate)) break;
    if (!_.isEmpty(_.intersection(_.split(_.toLower(baseName), " "), _.split(_.toLower(word), " ")))) continue;
    candidate = path.join(folderPath, `${baseName} ${word}${extension}`);
  }
  for (let suffix = 2; fs.existsSync(candidate); suffix += 1) candidate = path.join(folderPath, SOURCE_TEMPLATE_SYMBOL_66(`${baseName}`, `${suffix}`, `${extension}`));
  return candidate;
};
const connectSunoBrowser = async (): Promise<any> => {
  let browser: any;
  try {
    browser = await chromium.connectOverCDP(SUNO_CDP_URL);
  } catch {
    await launchSunoLoginBrowser();
    for (let attempt = 0; attempt < 30 && !browser; attempt += 1) {
      await delayAsync(500);
      browser = await chromium.connectOverCDP(SUNO_CDP_URL).catch(() => null);
    }
  }
  if (!browser) throw new Error(SUNO_AUTOMATION_TEXTS.CONNECT_CDP_ERR);
  return browser;
};
const installSunoAudioCapture = (): void => {
  const target = window as any;
  target.__sunoAudioChunks = [];
  target.__sunoAudioBytes = 0;
  const subtle = window.crypto?.subtle;
  if (!subtle) return;
  const decrypt = subtle.decrypt;
  subtle.decrypt = async function (this: SubtleCrypto, ...args: Parameters<SubtleCrypto["decrypt"]>) {
    const result = await decrypt.apply(this, args);
    const algorithm = args[0] as any;
    if (algorithm?.name === "AES-CTR" && result?.byteLength) {
      target.__sunoAudioChunks.push(new Uint8Array(result));
      target.__sunoAudioBytes += result.byteLength;
    }
    return result;
  } as SubtleCrypto["decrypt"];
};
const readSunoCaptureStatus = (): { bytes: number; buffered: number; duration: number } => {
  const audio = document.querySelector("audio");
  let buffered = 0;
  if (audio?.buffered?.length) buffered = audio.buffered.end(audio.buffered.length - 1);
  if (audio?.paused) audio.play().catch(() => undefined);
  return { bytes: (window as any).__sunoAudioBytes || 0, buffered, duration: audio && Number.isFinite(audio.duration) ? audio.duration : 0 };
};
const readSunoCaptureBase64 = (): string => {
  const chunks: Uint8Array[] = (window as any).__sunoAudioChunks || [];
  const total = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  let binary = "";
  for (let index = 0; index < combined.byteLength; index += 32768) binary += String.fromCharCode(...combined.subarray(index, index + 32768));
  return btoa(binary);
};
const fetchSunoClipDuration = async (songId: string): Promise<number> => {
  const response = await fetch(SUNO_AUTOMATION_CONFIG.formatClipApiUrl(songId), { signal: AbortSignal.timeout(SUNO_AUTOMATION_CONFIG.CAPTURE_METADATA_TIMEOUT_MS) }).catch(() => null);
  const data = response?.ok ? await response.json().catch(() => null) : null;
  return Number(data?.metadata?.duration || data?.duration || 0);
};
const convertCapturedAudioToWav = (sourcePath: string, wavPath: string, duration: number): Promise<void> =>
  new Promise<void>((resolve, reject) => {
    const command = ffmpeg(sourcePath).noVideo().audioCodec(SUNO_AUTOMATION_CONFIG.CAPTURE_WAV_CODEC).audioFrequency(SUNO_AUTOMATION_CONFIG.CAPTURE_WAV_RATE).audioChannels(SUNO_AUTOMATION_CONFIG.CAPTURE_WAV_CHANNELS).format(SUNO_AUTOMATION_CONFIG.FORMAT_WAV);
    if (duration > 0) command.duration(duration);
    command
      .on(SOURCE_TEXT_END, () => resolve())
      .on(SOURCE_TEXT_ERROR, reject)
      .save(wavPath);
  });
const probeAudioSeconds = (filePath: string): Promise<number> => new Promise<number>((resolve) => ffmpeg.ffprobe(filePath, (error, data) => resolve(error ? 0 : Number(data?.format?.duration || 0))));
const captureSunoAudioOnce = async (songId: string, wavPath: string, signal?: AbortSignal): Promise<void> => {
  const expected = await fetchSunoClipDuration(songId);
  const browser = await connectSunoBrowser();
  const context = browser.contexts()[0];
  if (!context) throw new Error(SUNO_AUTOMATION_TEXTS.CONNECT_CDP_ERR);
  const page: Page = await context.newPage();
  const rawPath = `${wavPath}${SUNO_AUTOMATION_CONFIG.CAPTURE_RAW_SUFFIX}`;
  try {
    await page.addInitScript(installSunoAudioCapture);
    await page.goto(SUNO_AUTOMATION_CONFIG.formatSongPageUrl(songId), { waitUntil: SUNO_AUTOMATION_SELECTORS.WAIT_DOM_LOADED, timeout: SUNO_AUTOMATION_CONFIG.GOTO_PAGE_TIMEOUT_MS });
    await page.waitForTimeout(SUNO_AUTOMATION_CONFIG.CAPTURE_SETTLE_MS);
    await dismissCookieConsent(page).catch(() => undefined);
    const playButton = page.locator(SUNO_AUTOMATION_SELECTORS.CAPTURE_PLAY_BUTTONS.join(", ")).first();
    await playButton.click({ timeout: SUNO_AUTOMATION_CONFIG.CAPTURE_PLAY_TIMEOUT_MS, force: true }).catch(() => undefined);
    let lastBytes = 0;
    let stablePolls = 0;
    for (let poll = 0; poll < SUNO_AUTOMATION_CONFIG.CAPTURE_MAX_POLLS; poll += 1) {
      signal?.throwIfAborted();
      await page.waitForTimeout(SUNO_AUTOMATION_CONFIG.CAPTURE_POLL_MS);
      const status = await page.evaluate(readSunoCaptureStatus);
      if (!status.bytes && poll % SUNO_AUTOMATION_CONFIG.CAPTURE_REPLAY_EVERY === SUNO_AUTOMATION_CONFIG.CAPTURE_REPLAY_EVERY - 1) await playButton.click({ timeout: SUNO_AUTOMATION_CONFIG.CAPTURE_PLAY_TIMEOUT_MS, force: true }).catch(() => undefined);
      const fullyBuffered = status.duration > 0 && status.buffered >= status.duration - 1;
      stablePolls = status.bytes > 0 && status.bytes === lastBytes ? stablePolls + 1 : 0;
      if ((fullyBuffered && stablePolls >= SUNO_AUTOMATION_CONFIG.CAPTURE_STABLE_BUFFERED) || stablePolls >= SUNO_AUTOMATION_CONFIG.CAPTURE_STABLE_POLLS) break;
      lastBytes = status.bytes;
    }
    const base64 = await page.evaluate(readSunoCaptureBase64);
    const buffer = Buffer.from(base64, SOURCE_TEXT_BASE64);
    if (buffer.length < SUNO_AUTOMATION_CONFIG.CAPTURE_MIN_BYTES) throw new Error(SUNO_AUTOMATION_TEXTS.formatCaptureTooSmallError(buffer.length));
    await fs.promises.writeFile(rawPath, buffer);
    await convertCapturedAudioToWav(rawPath, wavPath, expected);
    const actual = await probeAudioSeconds(wavPath);
    if (!actual || (expected > 0 && actual < expected - Math.max(SUNO_AUTOMATION_CONFIG.CAPTURE_SHORT_SECONDS, expected * SUNO_AUTOMATION_CONFIG.CAPTURE_SHORT_SHARE))) throw new Error(SUNO_AUTOMATION_TEXTS.formatCaptureShortError(actual, expected));
  } catch (error) {
    await fs.promises.rm(wavPath, { force: true }).catch(() => undefined);
    throw error;
  } finally {
    await fs.promises.rm(rawPath, { force: true }).catch(() => undefined);
    await page.close().catch(() => undefined);
    await browser.close().catch(() => undefined);
  }
};
let sunoCaptureQueue: Promise<unknown> = Promise.resolve();
export const captureSunoAudioWav = (songId: string, wavPath: string, signal?: AbortSignal): Promise<void> => {
  const run = sunoCaptureQueue.then(() => captureSunoAudioOnce(songId, wavPath, signal));
  sunoCaptureQueue = run.catch(() => undefined);
  return run;
};
export const downloadSunoTracksToFolder = async (tracks: SunoDownloadTrack[], folderPath: string, format: SunoDownloadFormat, signal?: AbortSignal, runId?: string, resume?: { existingPaths?: Record<string, string>; sourceWavPaths?: Record<string, string>; onTrackDownloaded?: (songId: string, filePath: string) => Promise<void> }): Promise<string[]> => {
  signal?.throwIfAborted();
  const requestedFolder = _.trim(folderPath);
  if (_.isEmpty(requestedFolder) || !path.isAbsolute(requestedFolder)) throw new Error(SUNO_AUTOMATION_TEXTS.DOWNLOAD_FOLDER_INVALID_ERR);
  const resolvedFolder = path.resolve(requestedFolder);
  const folderStat = await fs.promises.stat(resolvedFolder).catch(() => null);
  if (!folderStat?.isDirectory()) throw new Error(SUNO_AUTOMATION_TEXTS.DOWNLOAD_FOLDER_INVALID_ERR);
  const validTracks = _.filter(tracks, (track) => !_.isEmpty(_.trim(track.songId)));
  if (_.isEmpty(validTracks)) throw new Error(SUNO_AUTOMATION_TEXTS.DOWNLOAD_TRACKS_REQUIRED_ERR);
  if (!_.includes([SUNO_AUTOMATION_CONFIG.FORMAT_MP3, SUNO_AUTOMATION_CONFIG.FORMAT_WAV], format)) throw new Error(SUNO_AUTOMATION_TEXTS.DOWNLOAD_TRACK_FAILED_ERR);
  const downloadedPaths: string[] = [];
  for (const [index, track] of validTracks.entries()) {
    signal?.throwIfAborted();
    const existingPath = resume?.existingPaths?.[track.songId];
    if (existingPath && path.dirname(path.resolve(existingPath)) === resolvedFolder && path.extname(existingPath).toLowerCase() === SOURCE_TEMPLATE_SYMBOL_36(`${format}`)) {
      const existingStat = await fs.promises.stat(existingPath).catch(() => null);
      if (existingStat?.isFile() && existingStat.size > 0) {
        downloadedPaths.push(existingPath);
        await writeMusicDiagnostic(SOURCE_TEXT_AUDIO_TRACK_RESUMED, { runId, songId: track.songId, songIndex: index + 1, format, bytes: existingStat.size });
        continue;
      }
    }
    await writeMusicDiagnostic(SOURCE_TEXT_AUDIO_TRACK_STARTED, { runId, songId: track.songId, songIndex: index + 1, trackCount: validTracks.length, format });
    const filePath = resolveAvailableFilePath(resolvedFolder, createSafeAudioFileName(track.title, index, format));
    const sourceWavPath = resume?.sourceWavPaths?.[track.songId];
    if (sourceWavPath) {
      signal?.throwIfAborted();
      try {
        if (format === SUNO_AUTOMATION_CONFIG.FORMAT_WAV) await fs.promises.copyFile(sourceWavPath, filePath);
        else await convertSunoAudioToMp3(sourceWavPath, filePath);
      } catch (error) {
        await fs.promises.rm(filePath, { force: true }).catch(() => undefined);
        throw error;
      }
      await resume?.onTrackDownloaded?.(track.songId, filePath);
      downloadedPaths.push(filePath);
      await writeMusicDiagnostic(SOURCE_TEXT_AUDIO_TRACK_EXPORTED_FROM_CACHE, { runId, songId: track.songId, songIndex: index + 1, format });
      continue;
    }
    const downloadOrigin = _.trim(process.env.DOWNLOADER_STREAM_ORIGIN || SUNO_AUTOMATION_CONFIG.SUNO_DOWNLOAD_ORIGIN).replace(SUNO_AUTOMATION_PATTERNS.TRAILING_SLASH, "");
    const temporaryWavPath = format === SUNO_AUTOMATION_CONFIG.FORMAT_MP3 ? SOURCE_TEMPLATE_SOURCE_WAV_TMP(`${filePath}`) : filePath;
    let downloaded = false;
    let lastError: unknown;
    for (let attempt = 0; attempt < SUNO_AUTOMATION_CONFIG.EVALUATION_AUDIO_DOWNLOAD_ATTEMPTS && !downloaded; attempt += 1) {
      signal?.throwIfAborted();
      try {
        try {
          await captureSunoAudioWav(track.songId, temporaryWavPath, signal);
        } catch (captureError) {
          await writeMusicDiagnostic(SUNO_AUTOMATION_CONFIG.EVENT_CAPTURE_FAILED, { runId, songId: track.songId, ...musicErrorDetails(captureError) });
          const timeoutSignal = AbortSignal.timeout(SUNO_AUTOMATION_CONFIG.AUDIO_DOWNLOAD_WAV_TIMEOUT_MS);
          const response = await fetch(SUNO_AUTOMATION_CONFIG.formatAudioDownloadUrl(downloadOrigin, track.songId, SUNO_AUTOMATION_CONFIG.FORMAT_WAV), { headers: { Accept: SUNO_AUTOMATION_TEXTS.formatAudioHeaderAccept(SUNO_AUTOMATION_CONFIG.FORMAT_WAV) }, signal: signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal });
          if (!response.ok || !response.body) throw new Error(SUNO_AUTOMATION_TEXTS.formatDownloadHttpError(response.status));
          await pipeline(Readable.fromWeb(response.body as any), fs.createWriteStream(temporaryWavPath));
        }
        if (format === SUNO_AUTOMATION_CONFIG.FORMAT_MP3) {
          await convertSunoAudioToMp3(temporaryWavPath, filePath);
          await fs.promises.rm(temporaryWavPath, { force: true });
        }
        await resume?.onTrackDownloaded?.(track.songId, filePath);
        downloadedPaths.push(filePath);
        downloaded = true;
        await writeMusicDiagnostic(SOURCE_TEXT_AUDIO_TRACK_COMPLETED, { runId, songId: track.songId, songIndex: index + 1, attempt: attempt + 1, format });
      } catch (error) {
        lastError = error;
        await writeMusicDiagnostic(SOURCE_TEXT_AUDIO_TRACK_ATTEMPT_FAILED, { runId, songId: track.songId, songIndex: index + 1, attempt: attempt + 1, format, ...musicErrorDetails(error) });
        await fs.promises.rm(filePath, { force: true }).catch(() => undefined);
        if (temporaryWavPath !== filePath) await fs.promises.rm(temporaryWavPath, { force: true }).catch(() => undefined);
        signal?.throwIfAborted();
        if (_.includes(_.toString(_.get(error, SOURCE_TEXT_MESSAGE, error)), SOURCE_TEXT_SUNO_DOWNLOAD_HTTP_502)) break;
        if (attempt < SUNO_AUTOMATION_CONFIG.EVALUATION_AUDIO_DOWNLOAD_ATTEMPTS - 1) {
          await delayAsync(SUNO_AUTOMATION_CONFIG.getAudioRetryDelayMs(attempt));
        }
      }
    }
    if (!downloaded) {
      await writeMusicDiagnostic(SOURCE_TEXT_AUDIO_TRACK_FAILED, { runId, songId: track.songId, songIndex: index + 1, format, ...musicErrorDetails(lastError) });
      if (_.includes(_.toString(_.get(lastError, SOURCE_TEXT_MESSAGE, lastError)), SOURCE_TEXT_SUNO_DOWNLOAD_HTTP_502)) throw new Error(SUNO_AUTOMATION_TEXTS.WAV_SOURCE_UNAVAILABLE_ERR);
      throw new Error(SUNO_AUTOMATION_TEXTS.formatDownloadTrackWithCauseErr(track.title, lastError));
    }
  }
  return downloadedPaths;
};
const ensureSunoNotCancelled = (): void => {
  if (sunoCancellationRequested) throw new Error(SUNO_AUTOMATION_TEXTS.CANCELLED_ERR);
};
const waitWithCancellation = async (page: Page, durationMs: number): Promise<void> => {
  const deadline = Date.now() + durationMs;
  while (Date.now() < deadline) {
    ensureSunoNotCancelled();
    await page.waitForTimeout(Math.min(500, deadline - Date.now()));
  }
};
const closeSunoChrome = async (page: Page | null): Promise<void> =>
  settleSunoBrowserClose(async () => {
    if (!page || page.isClosed()) return;
    const session = await page
      .context()
      .newCDPSession(page)
      .catch(() => null);
    if (!session) {
      await page.close().catch(() => undefined);
      return;
    }
    await session.send(SUNO_AUTOMATION_SELECTORS.BROWSER_CLOSE_CMD).catch(() => undefined);
    await session.detach().catch(() => undefined);
  });
export const cancelActiveSunoCreation = async (): Promise<void> => {
  sunoCancellationRequested = true;
  await closeSunoChrome(activeSunoPage);
};
export const launchSunoLoginBrowser = async (): Promise<{ message: string; profilePath: string; cdpPort: number }> => {
  fs.mkdirSync(getSunoProfileDir(), { recursive: true });
  try {
    const browser = await chromium.connectOverCDP(SUNO_CDP_URL);
    const page = browser.contexts()[0]?.pages()[0] || (await browser.contexts()[0]!.newPage());
    await page.goto(SUNO_AUTOMATION_CONFIG.SUNO_CREATE_URL, { waitUntil: SUNO_AUTOMATION_SELECTORS.WAIT_DOM_LOADED, timeout: SUNO_AUTOMATION_CONFIG.GOTO_PAGE_TIMEOUT_MS }).catch(() => undefined);
    return { message: SUNO_AUTOMATION_TEXTS.CHROME_OPENED, profilePath: getSunoProfileDir(), cdpPort: SUNO_AUTOMATION_CONFIG.SUNO_CDP_PORT };
  } catch {}
  if (!fs.existsSync(REFACTOR_CONSTANTS.WINDOWS_CHROME_PATH)) throw new Error(SUNO_AUTOMATION_TEXTS.CHROME_NOT_FOUND_ERR);
  spawn(
    REFACTOR_CONSTANTS.WINDOWS_CHROME_PATH,
    [
      SOURCE_TEMPLATE_REMOTE_DEBUGGING_PORT(`${SUNO_AUTOMATION_CONFIG.SUNO_CDP_PORT}`),
      SUNO_AUTOMATION_CONFIG.CHROME_ARG_REMOTE_ORIGINS,
      SOURCE_TEMPLATE_USER_DATA_DIR(`${getSunoProfileDir()}`),
      SOURCE_TEMPLATE_PROFILE_DIRECTORY(`${SUNO_AUTOMATION_CONFIG.CHROME_DEFAULT_PROFILE}`),
      SUNO_AUTOMATION_CONFIG.CHROME_ARG_NO_FIRST_RUN,
      SUNO_AUTOMATION_CONFIG.CHROME_ARG_NO_DEFAULT_CHECK,
      SUNO_AUTOMATION_CONFIG.SUNO_CREATE_URL,
    ],
    { windowsHide: false, detached: true, stdio: SOURCE_TEXT_IGNORE },
  ).unref();
  return { message: SUNO_AUTOMATION_TEXTS.formatChromeLaunchedMsg(SUNO_AUTOMATION_CONFIG.EXPECTED_ACCOUNT_EMAIL), profilePath: getSunoProfileDir(), cdpPort: SUNO_AUTOMATION_CONFIG.SUNO_CDP_PORT };
};
const visibleFirst = (locator: Locator): Locator => locator.locator(SUNO_AUTOMATION_SELECTORS.VISIBLE_FILTER).first();
const firstVisible = async (page: Page, selectors: readonly string[] | string[], timeoutMs = 0): Promise<Locator | null> => {
  const deadline = Date.now() + timeoutMs;
  do {
    for (const selector of selectors) {
      const candidates = page.locator(selector);
      const count = await candidates.count().catch(() => 0);
      for (let index = 0; index < count; index += 1) {
        const candidate = candidates.nth(index);
        if (await candidate.isVisible().catch(() => false)) return candidate;
      }
    }
    if (Date.now() < deadline) await page.waitForTimeout(Math.min(250, deadline - Date.now()));
  } while (Date.now() < deadline);
  return null;
};
export const findSunoStyleInput = async (page: Page): Promise<Locator | null> => {
  const wrapperInput = await firstVisible(page, [SUNO_AUTOMATION_SELECTORS.STYLE_WRAPPER_INPUT]);
  if (wrapperInput) return wrapperInput;
  const styleHeadings = page.getByText(SUNO_AUTOMATION_PATTERNS.STYLE_HEADING, { exact: true });
  for (let index = 0; index < (await styleHeadings.count().catch(() => 0)); index += 1) {
    const heading = styleHeadings.nth(index);
    if (!(await heading.isVisible().catch(() => false))) continue;
    const sectionInput = visibleFirst(heading.locator(SUNO_AUTOMATION_SELECTORS.STYLE_INPUT_CONTAINER_XPATH).locator(SUNO_AUTOMATION_SELECTORS.STYLE_TEXTAREA_FILTER));
    if (await sectionInput.isVisible().catch(() => false)) return sectionInput;
  }
  return firstVisible(page, SUNO_AUTOMATION_SELECTORS.STYLE_INPUT);
};
const dismissCookieConsent = async (page: Page): Promise<void> => {
  const consentDialog = page.locator(SUNO_AUTOMATION_SELECTORS.DIALOG_ROLE).filter({ hasText: SUNO_AUTOMATION_PATTERNS.PRIVACY_CENTER });
  if (
    !(await consentDialog
      .first()
      .isVisible()
      .catch(() => false))
  )
    return;
  const dismissButton = await firstVisible(page, SUNO_AUTOMATION_SELECTORS.COOKIE_CONSENT_BUTTON);
  if (!dismissButton) return;
  await dismissButton.click();
  await consentDialog.first().waitFor({ state: SUNO_AUTOMATION_SELECTORS.STATE_HIDDEN, timeout: SUNO_AUTOMATION_CONFIG.CREATE_FORM_TIMEOUT_MS });
};
const ensureSunoCreatePage = async (page: Page): Promise<void> => {
  for (let attempt = 0; attempt < SUNO_AUTOMATION_CONFIG.CREATE_PAGE_NAVIGATION_ATTEMPTS; attempt += 1) {
    await page.goto(SUNO_AUTOMATION_CONFIG.SUNO_CREATE_URL, { waitUntil: SUNO_AUTOMATION_SELECTORS.WAIT_DOM_LOADED, timeout: SUNO_AUTOMATION_CONFIG.GOTO_PAGE_TIMEOUT_MS }).catch(() => undefined);
    await dismissCookieConsent(page);
    let isCreateRoute = SUNO_AUTOMATION_PATTERNS.CREATE_PATH.test(new URL(page.url()).pathname);
    if (!isCreateRoute) {
      const createNavigation = await firstVisible(page, SUNO_AUTOMATION_SELECTORS.CREATE_NAVIGATION, SUNO_AUTOMATION_CONFIG.CREATE_FORM_TIMEOUT_MS);
      if (createNavigation) {
        await createNavigation.click().catch(() => undefined);
        await page.waitForURL((url) => SUNO_AUTOMATION_PATTERNS.CREATE_PATH.test(url.pathname), { timeout: SUNO_AUTOMATION_CONFIG.CREATE_FORM_TIMEOUT_MS }).catch(() => undefined);
        isCreateRoute = SUNO_AUTOMATION_PATTERNS.CREATE_PATH.test(new URL(page.url()).pathname);
      }
    }
    const createForm = isCreateRoute ? await firstVisible(page, SUNO_AUTOMATION_SELECTORS.ADVANCED, SUNO_AUTOMATION_CONFIG.CREATE_FORM_TIMEOUT_MS) : null;
    if (isCreateRoute && createForm) return;
  }
  throw new Error(SUNO_AUTOMATION_TEXTS.CREATE_PAGE_NOT_READY_ERR);
};
const revealSunoWindow = async (page: Page): Promise<void> => {
  await page.bringToFront();
  const session = await page
    .context()
    .newCDPSession(page)
    .catch(() => null);
  if (!session) return;
  try {
    const { windowId } = await session.send(SUNO_AUTOMATION_SELECTORS.BROWSER_GET_WINDOW_CMD);
    await session.send(SUNO_AUTOMATION_SELECTORS.BROWSER_SET_BOUNDS_CMD, { windowId, bounds: { windowState: SUNO_AUTOMATION_SELECTORS.WINDOW_STATE_NORMAL } });
  } finally {
    await session.detach().catch(() => undefined);
  }
};
const fillEditable = async (locator: Locator, value: string): Promise<void> => {
  await locator.fill(value).catch(async () => {
    await locator.click({ force: true });
    await locator.press(SUNO_AUTOMATION_SELECTORS.CONTROL_A);
    await locator.pressSequentially(value, { delay: 1 });
  });
};
const readEditable = async (locator: Locator): Promise<string> => {
  const value = await locator.inputValue().catch(() => "");
  if (!_.isEmpty(_.trim(value))) return _.trim(value);
  return _.trim((await locator.textContent().catch(() => "")) || "");
};
const ensureSunoStyle = async (page: Page, style: string): Promise<void> => {
  const expectedStyle = _.trim(style);
  const styleInput = await findSunoStyleInput(page);
  if (!styleInput) throw new Error(SUNO_AUTOMATION_TEXTS.STYLE_INPUT_NOT_FOUND_ERR);
  if (!_.isEqual(await readEditable(styleInput), expectedStyle)) await fillEditable(styleInput, expectedStyle);
  if (!_.isEqual(await readEditable(styleInput), expectedStyle)) throw new Error(SUNO_AUTOMATION_TEXTS.STYLE_INPUT_NOT_APPLIED_ERR);
};
const formatNumberedSongTitle = (title: string, index: number): string => SOURCE_TEMPLATE_SYMBOL_6(`${index + 1}`, `${_.trim(title).replace(SUNO_AUTOMATION_PATTERNS.LEADING_INDEX, "")}`);
const collectSongIds = async (page: Page): Promise<string[]> => {
  const hrefs = await page
    .locator(SUNO_AUTOMATION_SELECTORS.SONG_ANCHOR)
    .evaluateAll((anchors) => anchors.map((anchor) => (anchor as HTMLAnchorElement).href))
    .catch(() => []);
  return _.uniq(_.compact(_.map(hrefs, (href) => href.match(SUNO_AUTOMATION_PATTERNS.SONG_URL)?.[1])));
};
export const verifySunoAccount = async (page: Page): Promise<void> => {
  let advancedControl = await firstVisible(page, SUNO_AUTOMATION_SELECTORS.ADVANCED);
  if (!advancedControl) {
    await page
      .locator(SUNO_AUTOMATION_SELECTORS.ADVANCED.join(SOURCE_TEXT_SYMBOL_10))
      .first()
      .waitFor({ state: SUNO_AUTOMATION_SELECTORS.STATE_VISIBLE, timeout: SUNO_AUTOMATION_CONFIG.CREATE_FORM_TIMEOUT_MS })
      .catch(() => undefined);
    advancedControl = await firstVisible(page, SUNO_AUTOMATION_SELECTORS.ADVANCED);
  }
  const bodyText = await page
    .locator(SUNO_AUTOMATION_SELECTORS.BODY)
    .innerText()
    .catch(() => "");
  const hasExpectedWorkspace = SUNO_AUTOMATION_PATTERNS.EXPECTED_SUNO_PROFILE.test(bodyText);
  const hasCreateWorkspace = SUNO_AUTOMATION_PATTERNS.BODY_CREATE.test(bodyText) && SUNO_AUTOMATION_PATTERNS.BODY_LIBRARY_STUDIO.test(bodyText);
  const hasSignedInWorkspace = hasExpectedWorkspace && hasCreateWorkspace && Boolean(advancedControl);
  if (hasSignedInWorkspace) return;
  const diagnostic = bodyText.replace(SUNO_AUTOMATION_PATTERNS.WHITESPACES, RT_SHARED.SYMBOL_36A9E7).trim().slice(0, 240);
  throw new Error(`${SUNO_AUTOMATION_TEXTS.formatProfileNotSignedInErr(SUNO_AUTOMATION_CONFIG.EXPECTED_ACCOUNT_EMAIL)}${RT_SHARED.SYMBOL_36A9E7}${SUNO_AUTOMATION_TEXTS.formatDiagnosticDisplay(diagnostic || SUNO_AUTOMATION_TEXTS.EMPTY_DIAGNOSTIC)}`);
};
const setRangeByLabel = async (page: Page, label: RegExp, value: number): Promise<void> => {
  let range = visibleFirst(page.getByRole(SOURCE_TEXT_SLIDER, { name: label }));
  if (!(await range.isVisible().catch(() => false))) {
    const labelLocator = visibleFirst(page.getByText(label, { exact: true }));
    if (!(await labelLocator.isVisible().catch(() => false))) throw new Error(SUNO_AUTOMATION_TEXTS.formatSettingControlNotFoundErr(label.source));
    range = labelLocator.locator(SUNO_AUTOMATION_SELECTORS.RANGE_CONTAINER_XPATH).locator(SUNO_AUTOMATION_SELECTORS.RANGE_CONTROL).first();
  }
  if (!(await range.isVisible().catch(() => false))) throw new Error(SUNO_AUTOMATION_TEXTS.formatSettingControlNotFoundErr(label.source));
  const container = range.locator(SOURCE_TEXT_XPATH);
  const tagName = await range.evaluate((element) => element.tagName.toLowerCase());
  const minimum = _.toNumber((await range.getAttribute(SOURCE_TEXT_ARIA_VALUEMIN)) ?? (await range.getAttribute(SOURCE_TEXT_MIN)) ?? 0);
  const maximum = _.toNumber((await range.getAttribute(SOURCE_TEXT_ARIA_VALUEMAX)) ?? (await range.getAttribute(SOURCE_TEXT_MAX)) ?? 100);
  const controlValue = minimum + ((maximum - minimum) * value) / 100;
  const targetControlValue = tagName === SOURCE_TEXT_INPUT ? controlValue : Math.round(controlValue);
  if (tagName === SOURCE_TEXT_INPUT) {
    await range.evaluate(
      (element: HTMLInputElement, browserPayload) => {
        const { SOURCE_TEXT_VALUE, SOURCE_TEXT_INPUT, SOURCE_BROWSER_TEXT_CHANGE } = browserPayload.texts;
        const nextValue = browserPayload.payload;
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, SOURCE_TEXT_VALUE)?.set;
        setter?.call(element, String(nextValue));
        element.dispatchEvent(new Event(SOURCE_TEXT_INPUT, { bubbles: true }));
        element.dispatchEvent(new Event(SOURCE_BROWSER_TEXT_CHANGE, { bubbles: true }));
      },
      { payload: targetControlValue, texts: { SOURCE_TEXT_VALUE, SOURCE_TEXT_INPUT, SOURCE_BROWSER_TEXT_CHANGE } },
    );
  } else {
    const currentValue = _.toNumber(await range.getAttribute(SOURCE_TEXT_ARIA_VALUENOW));
    if (!_.isFinite(currentValue)) throw new Error(SUNO_AUTOMATION_TEXTS.formatSettingNotAppliedErr(label.source));
    const difference = targetControlValue - currentValue;
    await range.focus();
    const key = difference >= 0 ? SOURCE_TEXT_ARROWRIGHT : SOURCE_TEXT_ARROWLEFT;
    for (let step = 0; step < Math.abs(difference); step += 1) await range.press(key);
  }
  await page.waitForTimeout(250);
  const rawValue = tagName === SOURCE_TEXT_INPUT ? await range.inputValue().catch(() => "") : await range.getAttribute(SOURCE_TEXT_ARIA_VALUENOW);
  const actualValue = _.toNumber(rawValue);
  const containerText = await container.innerText().catch(() => "");
  const applied = (_.isFinite(actualValue) && Math.abs(actualValue - targetControlValue) <= SUNO_AUTOMATION_CONFIG.RANGE_VALUE_TOLERANCE) || containerText.includes(SOURCE_TEMPLATE_SYMBOL_31(`${value}`));
  if (!applied) throw new Error(SUNO_AUTOMATION_TEXTS.formatSettingNotAppliedErr(label.source));
};
const selectOptionBySection = async (page: Page, sectionLabel: RegExp, optionText: string): Promise<void> => {
  const label = visibleFirst(page.getByText(sectionLabel, { exact: true }));
  if (!(await label.isVisible().catch(() => false))) throw new Error(SUNO_AUTOMATION_TEXTS.formatSettingControlNotFoundErr(sectionLabel.source));
  const container = label.locator(SUNO_AUTOMATION_SELECTORS.formatOptionSectionXpath(optionText));
  const option = container.getByText(optionText, { exact: true }).first();
  if (!(await option.isVisible().catch(() => false))) throw new Error(SUNO_AUTOMATION_TEXTS.formatSettingControlNotFoundErr(SOURCE_TEMPLATE_SYMBOL_16(`${sectionLabel.source}`, `${optionText}`)));
  await option.click();
  await page.waitForTimeout(150);
  const button = option.locator(SOURCE_TEXT_XPATH_ANCESTOR_OR_SELF_BUTTON_1);
  if (await button.count()) {
    const selected = await button.getAttribute(SOURCE_TEXT_DATA_SELECTED);
    if (selected !== null && selected !== SUNO_AUTOMATION_SELECTORS.VAL_TRUE) {
      throw new Error(SUNO_AUTOMATION_TEXTS.formatSettingNotAppliedErr(SOURCE_TEMPLATE_SYMBOL_16(`${sectionLabel.source}`, `${optionText}`)));
    }
  }
};
export const ensureAdvancedMode = async (page: Page): Promise<void> => {
  const songsTab = await firstVisible(page, [SUNO_AUTOMATION_SELECTORS.SONGS_TAB]);
  if (songsTab && (await songsTab.getAttribute(SUNO_AUTOMATION_SELECTORS.ARIA_SELECTED)) !== SUNO_AUTOMATION_SELECTORS.VAL_TRUE) await songsTab.click();
  const advanced = await firstVisible(page, SUNO_AUTOMATION_SELECTORS.ADVANCED, SUNO_AUTOMATION_CONFIG.CREATE_FORM_TIMEOUT_MS);
  if (!advanced) throw new Error(SUNO_AUTOMATION_TEXTS.ADVANCED_MODE_NOT_FOUND_ERR);
  if ((await advanced.getAttribute(SUNO_AUTOMATION_SELECTORS.ARIA_SELECTED)) !== SUNO_AUTOMATION_SELECTORS.VAL_TRUE) await advanced.click();
  for (const selector of [SUNO_AUTOMATION_SELECTORS.LYRICS_SECTION, SUNO_AUTOMATION_SELECTORS.STYLES_SECTION]) {
    const section = await firstVisible(page, [selector], SUNO_AUTOMATION_CONFIG.CREATE_FORM_TIMEOUT_MS);
    if (section && (await section.getAttribute(SUNO_AUTOMATION_SELECTORS.ARIA_EXPANDED)) === SUNO_AUTOMATION_SELECTORS.VAL_FALSE) await section.click();
  }
  if (!(await firstVisible(page, SUNO_AUTOMATION_SELECTORS.LYRICS_INPUT, SUNO_AUTOMATION_CONFIG.CREATE_FORM_TIMEOUT_MS))) throw new Error(SUNO_AUTOMATION_TEXTS.ADVANCED_MODE_NOT_FOUND_ERR);
  if (!(await findSunoStyleInput(page))) throw new Error(SUNO_AUTOMATION_TEXTS.STYLE_INPUT_NOT_FOUND_ERR);
};
const ensureMoreOptionsOpen = async (page: Page): Promise<void> => {
  const optionsButton = await firstVisible(page, SUNO_AUTOMATION_SELECTORS.OPTIONS_BUTTON);
  if (!optionsButton) throw new Error(SUNO_AUTOMATION_TEXTS.MORE_OPTIONS_NOT_FOUND_ERR);
  if ((await optionsButton.getAttribute(SUNO_AUTOMATION_SELECTORS.ARIA_EXPANDED)) === SUNO_AUTOMATION_SELECTORS.VAL_TRUE) return;
  await optionsButton.click();
  const deadline = Date.now() + SUNO_AUTOMATION_CONFIG.CREATE_FORM_TIMEOUT_MS;
  while ((await optionsButton.getAttribute(SUNO_AUTOMATION_SELECTORS.ARIA_EXPANDED)) !== SUNO_AUTOMATION_SELECTORS.VAL_TRUE) {
    ensureSunoNotCancelled();
    if (Date.now() >= deadline) throw new Error(SUNO_AUTOMATION_TEXTS.MORE_OPTIONS_NOT_FOUND_ERR);
    await page.waitForTimeout(250);
  }
};
const applySunoSetting = async (page: Page, label: string, action: () => Promise<void>): Promise<void> => {
  let lastError: unknown;
  for (let attempt = 0; attempt < SUNO_AUTOMATION_CONFIG.SUNO_SETTINGS_APPLY_ATTEMPTS; attempt += 1) {
    try {
      await ensureMoreOptionsOpen(page);
      await action();
      logger.info(SUNO_AUTOMATION_TEXTS.formatSettingAppliedLog(label));
      return;
    } catch (error) {
      lastError = error;
      if (attempt < SUNO_AUTOMATION_CONFIG.SUNO_SETTINGS_APPLY_ATTEMPTS - 1) {
        logger.warn(SUNO_AUTOMATION_TEXTS.formatSettingRetryLog(label, attempt + 2, _.toString(_.get(error, SOURCE_TEXT_MESSAGE, error))));
        await page.waitForTimeout(500);
      }
    }
  }
  throw lastError;
};
export const configureAdvancedOnce = async (page: Page, style: string, aiSettings?: SunoAdvancedSettings, hasInspo = false): Promise<void> => {
  if (!aiSettings || !_.every([aiSettings.weirdness, aiSettings.styleInfluence, aiSettings.variety], (value) => _.isInteger(value) && _.inRange(value, 0, 101))) {
    throw new Error(SUNO_AUTOMATION_TEXTS.SUNO_SETTINGS_REQUIRED_ERR);
  }
  await ensureSunoStyle(page, style);
  await applySunoSetting(page, SOURCE_TEXT_WEIRDNESS_2, () => setRangeByLabel(page, SUNO_AUTOMATION_PATTERNS.WEIRDNESS_LABEL, aiSettings.weirdness));
  await applySunoSetting(page, SOURCE_TEXT_STYLE_INFLUENCE, () => setRangeByLabel(page, SUNO_AUTOMATION_PATTERNS.STYLE_INFLUENCE_LABEL, aiSettings.styleInfluence));
  const audioInfluenceControl = visibleFirst(page.getByRole(SOURCE_TEXT_SLIDER, { name: SUNO_AUTOMATION_PATTERNS.AUDIO_INFLUENCE_LABEL }));
  if (hasInspo) {
    await audioInfluenceControl.waitFor({ state: SUNO_AUTOMATION_SELECTORS.STATE_VISIBLE, timeout: SUNO_AUTOMATION_CONFIG.CREATE_FORM_TIMEOUT_MS }).catch(() => {
      throw new Error(SUNO_AUTOMATION_TEXTS.formatSettingControlNotFoundErr(SOURCE_TEXT_AUDIO_INFLUENCE));
    });
  }
  if (await audioInfluenceControl.isVisible().catch(() => false)) {
    if (!_.isInteger(aiSettings.audioInfluence) || !_.inRange(aiSettings.audioInfluence!, 0, 101)) throw new Error(SUNO_AUTOMATION_TEXTS.SUNO_SETTINGS_REQUIRED_ERR);
    await applySunoSetting(page, SOURCE_TEXT_AUDIO_INFLUENCE, () => setRangeByLabel(page, SUNO_AUTOMATION_PATTERNS.AUDIO_INFLUENCE_LABEL, aiSettings.audioInfluence));
  } else {
    logger.info(SUNO_AUTOMATION_TEXTS.formatConditionalSettingUnavailableLog(SOURCE_TEXT_AUDIO_INFLUENCE));
  }
  await applySunoSetting(page, SOURCE_TEXT_VARIETY_2, () => setRangeByLabel(page, SUNO_AUTOMATION_PATTERNS.VARIETY_LABEL, aiSettings.variety));
  await applySunoSetting(page, SOURCE_TEXT_EXCLUDE_STYLES, async () => {
    const excludeInput = await firstVisible(page, SUNO_AUTOMATION_SELECTORS.EXCLUDE_STYLES_INPUT);
    if (!excludeInput) throw new Error(SUNO_AUTOMATION_TEXTS.formatSettingControlNotFoundErr(SOURCE_TEXT_EXCLUDE_STYLES));
    await fillEditable(excludeInput, _.trim(aiSettings.excludeStyles));
    if (!_.isEqual(_.trim(await excludeInput.inputValue()), _.trim(aiSettings.excludeStyles))) {
      throw new Error(SUNO_AUTOMATION_TEXTS.formatSettingNotAppliedErr(SOURCE_TEXT_EXCLUDE_STYLES));
    }
  });
  await applySunoSetting(page, SOURCE_TEXT_DURATION_2, () => selectOptionBySection(page, SUNO_AUTOMATION_PATTERNS.SECTION_DURATION, SUNO_AUTOMATION_CONFIG.OPTION_AUTO));
  await applySunoSetting(page, SOURCE_TEXT_MAX_MODE, () => selectOptionBySection(page, SUNO_AUTOMATION_PATTERNS.SECTION_MAX_MODE, SUNO_AUTOMATION_CONFIG.OPTION_OFF));
  await applySunoSetting(page, SOURCE_TEXT_PERSONALIZE_2, () => selectOptionBySection(page, SUNO_AUTOMATION_PATTERNS.SECTION_PERSONALIZE, aiSettings.personalize ? SUNO_AUTOMATION_CONFIG.OPTION_ON : SUNO_AUTOMATION_CONFIG.OPTION_OFF));
  await applySunoSetting(page, SOURCE_TEXT_VOCAL_GENDER, async () => {
    const male = visibleFirst(page.getByRole(RT_SHARED.BUTTON, { name: RT_SERVER.MALE, exact: true }).or(page.getByRole(RT_SERVER.RADIO, { name: RT_SERVER.MALE, exact: true })));
    const female = visibleFirst(page.getByRole(RT_SHARED.BUTTON, { name: RT_SERVER.FEMALE, exact: true }).or(page.getByRole(RT_SERVER.RADIO, { name: RT_SERVER.FEMALE, exact: true })));
    if (!(await male.isVisible()) || !(await female.isVisible())) throw new Error(SUNO_AUTOMATION_TEXTS.formatSettingControlNotFoundErr(SOURCE_TEXT_VOCAL_GENDER));
    const desired = aiSettings.vocalGender === SUNO_AUTOMATION_CONFIG.VOCAL_GENDER_FEMALE ? female : aiSettings.vocalGender === SUNO_AUTOMATION_CONFIG.VOCAL_GENDER_MALE ? male : null;
    for (const button of [male, female]) {
      const shouldSelect = button === desired;
      const selected = (await button.getAttribute(SOURCE_TEXT_DATA_SELECTED)) === SUNO_AUTOMATION_SELECTORS.VAL_TRUE;
      if (selected !== shouldSelect) {
        await button.click();
        await page.waitForFunction(
          (__runtimePayload) => {
            const { RT_SERVER } = __runtimePayload.texts;
            const { element, value } = __runtimePayload.value;
            return element?.getAttribute(RT_SERVER.DATA_SELECTED) === String(value);
          },
          { value: { element: await button.elementHandle(), value: shouldSelect }, texts: { RT_SERVER: { DATA_SELECTED: RT_SERVER.DATA_SELECTED } } },
          { timeout: SUNO_AUTOMATION_CONFIG.SUNO_SETTING_STATE_TIMEOUT_MS },
        );
      }
    }
  });
};
const dumpSunoPageControls = async (page: Page, reason: string): Promise<void> => {
  try {
    const snapshot = await page.evaluate(() => {
      const visible = (element: Element) => element.getClientRects().length > 0;
      const describe = (element: Element) => ({ tag: element.tagName.toLowerCase(), ariaLabel: element.getAttribute("aria-label"), title: element.getAttribute("title"), role: element.getAttribute("role"), placeholder: element.getAttribute("placeholder"), testId: element.getAttribute("data-testid"), text: (element.textContent || "").trim().slice(0, 80), visible: visible(element) });
      return { url: location.href, controls: Array.from(document.querySelectorAll("button, [role=button], input, textarea, [contenteditable=true], [role=dialog], [role=tab], [role=menuitem]")).map(describe) };
    });
    const folder = path.join(getLogsDirectory(), SUNO_AUTOMATION_CONFIG.DOM_SNAPSHOT_FOLDER);
    await fs.promises.mkdir(folder, { recursive: true });
    const stamp = `${Date.now()}-${reason}`;
    await fs.promises.writeFile(path.join(folder, `${stamp}.json`), JSON.stringify(snapshot, null, 2));
    await fs.promises.writeFile(path.join(folder, `${stamp}.html`), await page.content());
  } catch {
    return;
  }
};
export const selectInspoPlaylist = async (page: Page, inspo: string): Promise<void> => {
  const targetName = _.trim(inspo);
  if (_.isEmpty(targetName)) return;
  const inspoButton = await firstVisible(page, SUNO_AUTOMATION_SELECTORS.INSPO_BUTTON, SUNO_AUTOMATION_CONFIG.CREATE_FORM_TIMEOUT_MS);
  if (!inspoButton) {
    await dumpSunoPageControls(page, SUNO_AUTOMATION_CONFIG.DOM_SNAPSHOT_INSPO_BUTTON);
    throw new Error(SUNO_AUTOMATION_TEXTS.INSPO_BUTTON_NOT_FOUND_ERR);
  }
  await inspoButton.click();
  const searchInput = await firstVisible(page, SUNO_AUTOMATION_SELECTORS.INSPO_SEARCH_INPUT, SUNO_AUTOMATION_CONFIG.CREATE_FORM_TIMEOUT_MS);
  if (!searchInput) {
    await dumpSunoPageControls(page, SUNO_AUTOMATION_CONFIG.DOM_SNAPSHOT_INSPO_SEARCH);
    throw new Error(SUNO_AUTOMATION_TEXTS.INSPO_SEARCH_NOT_FOUND_ERR);
  }
  await fillEditable(searchInput, targetName);
  const inspoDialog = searchInput.locator(SOURCE_TEXT_XPATH_ANCESTOR_ROLE_DIALOG_1);
  const exactResult = inspoDialog.getByText(targetName, { exact: true }).first();
  await exactResult.waitFor({ state: SOURCE_TEXT_VISIBLE, timeout: SUNO_AUTOMATION_CONFIG.INSPO_RESULT_TIMEOUT_MS }).catch(() => {
    throw new Error(SUNO_AUTOMATION_TEXTS.INSPO_NOT_APPLIED_ERR(targetName));
  });
  const playlistRow = exactResult.locator(SUNO_AUTOMATION_CONFIG.XPATH_CURSOR_POINTER_DIV);
  if (await playlistRow.count().catch(() => 0)) await playlistRow.click();
  else await exactResult.click();
  await page
    .waitForFunction(
      ({ conditionSelector, trackSelector }) => {
        const condition = document.querySelector(conditionSelector);
        return !!condition && condition.getClientRects().length > 0 && Array.from(document.querySelectorAll(trackSelector)).some((track) => track.getClientRects().length > 0);
      },
      { conditionSelector: SUNO_AUTOMATION_SELECTORS.INSPO_APPLIED_CONDITION, trackSelector: SUNO_AUTOMATION_SELECTORS.INSPO_APPLIED_TRACK },
      { timeout: SUNO_AUTOMATION_CONFIG.INSPO_RESULT_TIMEOUT_MS },
    )
    .catch(() => {
      throw new Error(SUNO_AUTOMATION_TEXTS.INSPO_NOT_APPLIED_ERR(targetName));
    });
};
const createOneSong = async (page: Page, song: SunoSongInput, beginSubmission: () => Promise<void>, persistIds: (ids: string[]) => Promise<void>): Promise<string[]> => {
  ensureSunoNotCancelled();
  const lyricsInput = await firstVisible(page, SUNO_AUTOMATION_SELECTORS.LYRICS_INPUT);
  const titleInput = await firstVisible(page, SUNO_AUTOMATION_SELECTORS.TITLE_INPUT);
  if (!lyricsInput || !titleInput) {
    await dumpSunoPageControls(page, SUNO_AUTOMATION_CONFIG.DOM_SNAPSHOT_SONG_INPUTS);
    throw new Error(SUNO_AUTOMATION_TEXTS.formatInputsNotFoundErr(song.title));
  }
  await fillEditable(lyricsInput, song.lyrics);
  await fillEditable(titleInput, song.title);
  const beforeIds = await collectSongIds(page);
  const createButton = await firstVisible(page, SUNO_AUTOMATION_SELECTORS.CREATE_BUTTON);
  if (!createButton || (await createButton.isDisabled().catch(() => true))) throw new Error(SUNO_AUTOMATION_TEXTS.formatCreateButtonNotReadyErr(song.title));
  await beginSubmission();
  const generationResponse = page.waitForResponse((response) => response.request().method() === SUNO_AUTOMATION_CONFIG.HTTP_METHOD_POST && SUNO_AUTOMATION_PATTERNS.GENERATE_API.test(response.url()), { timeout: SUNO_AUTOMATION_CONFIG.GENERATE_RESPONSE_TIMEOUT_MS }).catch(() => null);
  await createButton.click();
  const response = await generationResponse;
  if (response?.ok()) {
    const payload = await response.json().catch(() => null);
    const responseIds = _.uniq(_.compact(_.map(_.castArray(_.get(payload, SOURCE_TEXT_CLIPS, [])), (clip) => _.trim(_.toString(_.get(clip, SOURCE_TEXT_ID))))));
    if (!_.isEmpty(responseIds)) {
      await persistIds(responseIds);
      return responseIds;
    }
  }
  const deadline = Date.now() + SUNO_AUTOMATION_CONFIG.CREATE_SONG_DEADLINE_MS;
  while (Date.now() < deadline) {
    ensureSunoNotCancelled();
    await page.waitForTimeout(SUNO_AUTOMATION_CONFIG.POLL_INTERVAL_MS);
    const nextIds = _.difference(await collectSongIds(page), beforeIds);
    if (!_.isEmpty(nextIds)) {
      await persistIds(nextIds);
      return nextIds;
    }
  }
  throw new Error(SUNO_AUTOMATION_TEXTS.formatSongIdTimeoutErr(song.title));
};
const getSunoClipStatus = async (page: Page, songId: string): Promise<string> => {
  const response = await page.request.get(SOURCE_TEMPLATE_API_CLIP(`${SUNO_AUTOMATION_CONFIG.SUNO_STUDIO_API_URL}`, `${songId}`)).catch(() => null);
  if (!response?.ok()) return SUNO_AUTOMATION_CONFIG.STATUS_PENDING;
  const payload = await response.json().catch(() => null);
  return _.toLower(_.trim(_.toString(_.get(payload, SOURCE_TEXT_STATUS, SUNO_AUTOMATION_CONFIG.STATUS_PENDING))));
};
const removeCompletedGenerations = async (page: Page, active: ActiveSunoGeneration[], onComplete?: (songIds: string[]) => Promise<void>): Promise<void> => {
  const terminalFailures = new Set<string>(SUNO_AUTOMATION_CONFIG.STATUS_TERMINAL_FAILURES);
  const statusesByGeneration = await Promise.all(_.map(active, async (generation) => ({ generation, statuses: await Promise.all(_.map(generation.songIds, (songId) => getSunoClipStatus(page, songId))) })));
  const failed = _.find(statusesByGeneration, ({ statuses }) => _.some(statuses, (status) => terminalFailures.has(status)));
  if (failed) throw new Error(`${SUNO_AUTOMATION_TEXTS.GENERATION_FAILED_ERR}${RT_SHARED.SYMBOL_36A9E7}${failed.generation.title}`);
  for (const { generation, statuses } of statusesByGeneration) {
    if (statuses.length && statuses.every((status) => status === SUNO_AUTOMATION_CONFIG.STATUS_COMPLETE)) await onComplete?.(generation.songIds);
  }
  _.remove(active, (generation) => {
    const current = _.find(statusesByGeneration, (entry) => entry.generation === generation);
    return Boolean(current && current.statuses.length > 0 && _.every(current.statuses, (status) => status === SUNO_AUTOMATION_CONFIG.STATUS_COMPLETE));
  });
};
const waitForGenerationCapacity = async (page: Page, active: ActiveSunoGeneration[], targetActiveCount: number, onComplete?: (songIds: string[]) => Promise<void>): Promise<void> => {
  const deadline = Date.now() + SUNO_AUTOMATION_CONFIG.CREATE_SONG_DEADLINE_MS;
  while (active.length > targetActiveCount) {
    ensureSunoNotCancelled();
    await removeCompletedGenerations(page, active, onComplete);
    if (active.length <= targetActiveCount) return;
    if (Date.now() >= deadline) throw new Error(SUNO_AUTOMATION_TEXTS.GENERATION_QUEUE_TIMEOUT_ERR);
    await waitWithCancellation(page, SUNO_AUTOMATION_CONFIG.GENERATION_SLOT_POLL_MS);
  }
};
const addSongIdsByPlaylistId = async (page: Page, requestHeaders: Record<string, string>, playlistId: string, songIds: string[]): Promise<void> => {
  const uniqueSongIds = _.uniq(_.compact(songIds));
  if (_.isEmpty(uniqueSongIds)) return;
  let lastStatus = 0;
  let lastBody = "";
  for (let attempt = 0; attempt < SUNO_AUTOMATION_CONFIG.PLAYLIST_ADD_ATTEMPTS; attempt += 1) {
    const response = await page.request.post(SOURCE_TEMPLATE_API_PLAYLIST_UPDATE_CLIPS(`${SUNO_AUTOMATION_CONFIG.SUNO_STUDIO_API_URL}`), {
      headers: Object.fromEntries(
        Object.entries({ authorization: requestHeaders.authorization, [SUNO_AUTOMATION_CONFIG.HEADER_BROWSER_TOKEN]: requestHeaders[SUNO_AUTOMATION_CONFIG.HEADER_BROWSER_TOKEN], [SUNO_AUTOMATION_CONFIG.HEADER_DEVICE_ID]: requestHeaders[SUNO_AUTOMATION_CONFIG.HEADER_DEVICE_ID], [SUNO_AUTOMATION_CONFIG.HEADER_CONTENT_TYPE]: SUNO_AUTOMATION_CONFIG.MIME_APPLICATION_JSON }).filter(
          ([, value]) => typeof value === "string",
        ),
      ),
      data: { playlist_id: playlistId, update_type: SUNO_AUTOMATION_SELECTORS.UPDATE_TYPE_ADD, metadata: { clip_ids: uniqueSongIds }, recommendation_metadata: {} },
    });
    lastStatus = response.status();
    lastBody = await response.text().catch(() => "");
    if (response.ok()) return;
    if (!_.includes(SUNO_AUTOMATION_CONFIG.PLAYLIST_ADD_RETRY_STATUS_CODES, lastStatus as 429 | 500 | 502 | 503 | 504)) break;
    await page.waitForTimeout(500 * (attempt + 1));
  }
  await writeMusicDiagnostic(SUNO_AUTOMATION_CONFIG.EVENT_PLAYLIST_ADD_RESPONSE, { playlistId, songCount: uniqueSongIds.length, code: String(lastStatus), body: _.truncate(lastBody, { length: 500 }) });
  throw Object.assign(new Error(SUNO_AUTOMATION_TEXTS.formatPlaylistBatchAddFailedErr(lastStatus)), { httpStatus: lastStatus });
};
export const playlistClipIds = (payload: any): string[] => _.uniq(_.compact(_.map([..._.castArray(payload?.playlist_clips || []), ..._.castArray(payload?.playlist?.playlist_clips || []), ..._.castArray(payload?.playlist?.clips || []), ..._.castArray(payload?.clips || [])], (item) => item?.clip_id || item?.clipId || item?.clip?.id || item?.clip?.clip_id || item?.id)));
export const ensureSunoPlaylistMembers = async (page: Page, headers: Record<string, string>, playlistId: string, songIds: string[], addThroughUi?: (missingIds: string[]) => Promise<void>): Promise<void> => {
  let missingIds = _.uniq(songIds);
  for (let attempt = 0; attempt <= SUNO_AUTOMATION_CONFIG.PLAYLIST_ADD_ATTEMPTS; attempt++) {
    ensureSunoNotCancelled();
    const response = await page.request.get(SUNO_AUTOMATION_CONFIG.formatPlaylistApiUrl(playlistId), { headers });
    if (!response.ok()) throw new Error(SOURCE_TEMPLATE_HTTP(`${SUNO_AUTOMATION_TEXTS.PLAYLIST_URL_NOT_FOUND_ERR}`, `${response.status()}`));
    const payload = await response.json();
    const members = new Set(playlistClipIds(payload));
    const total = Number(payload?.num_total_results || payload?.total_count || members.size);
    for (let pageIndex = 1; members.size < total && pageIndex <= Math.ceil(total / 50); pageIndex++) {
      const next = await page.request.get(`${SUNO_AUTOMATION_CONFIG.formatPlaylistApiUrl(playlistId)}${RT_SERVER.PAGE}${pageIndex}`, { headers });
      if (!next.ok()) throw new Error(`${RT_SERVER.SUNO_PLAYLIST_VERIFICATION_HTTP}${next.status()}`);
      const previousSize = members.size;
      playlistClipIds(await next.json()).forEach((id) => members.add(id));
      if (members.size === previousSize) break;
    }
    missingIds = _.difference(songIds, [...members]);
    await writeMusicDiagnostic(RT_SERVER.SUNO_PLAYLIST_MEMBERS_CHECKED, { playlistId, songCount: songIds.length, trackCount: songIds.length - missingIds.length, attempt: attempt + 1 });
    if (!missingIds.length) return;
    if (attempt === SUNO_AUTOMATION_CONFIG.PLAYLIST_ADD_ATTEMPTS) break;
    if (addThroughUi) await addThroughUi(missingIds);
    else await addSongIdsByPlaylistId(page, headers, playlistId, missingIds);
    await page.waitForTimeout(500 * (attempt + 1));
  }
  throw new Error(SUNO_AUTOMATION_TEXTS.formatPlaylistMissingTracksErr(missingIds.length, songIds.length));
};
export const openSunoPlaylistDialog = async (page: Page, runId: string): Promise<Locator> => {
  await page.getByRole(RT_SHARED.BUTTON, { name: RT_SERVER.PROFILE_MENU_BUTTON, exact: true }).filter({ visible: true }).first().waitFor({ state: RT_SERVER.VISIBLE, timeout: SUNO_AUTOMATION_CONFIG.SONG_PAGE_READY_TIMEOUT_MS });
  const nameInput = page
    .getByRole(RT_SERVER.DIALOG, { name: /^Add to Playlist$/i })
    .getByPlaceholder(SUNO_AUTOMATION_SELECTORS.PLAYLIST_NAME_PLACEHOLDER)
    .filter({ visible: true })
    .first();
  for (let attempt = 0; attempt < SUNO_AUTOMATION_CONFIG.PLAYLIST_OPEN_ATTEMPTS; attempt++) {
    ensureSunoNotCancelled();
    if (await nameInput.isVisible()) return nameInput;
    const addButton = await firstVisible(page, SUNO_AUTOMATION_SELECTORS.SONG_ADD_TO_PLAYLIST_BUTTON, SUNO_AUTOMATION_CONFIG.SONG_PAGE_READY_TIMEOUT_MS);
    if (!addButton) throw new Error(SUNO_AUTOMATION_TEXTS.PLAYLIST_MENU_NOT_FOUND_ERR);
    await writeMusicDiagnostic(SUNO_AUTOMATION_CONFIG.EVENT_PLAYLIST_MENU_CLICK, { runId, stage: SOURCE_TEXT_ADD_TO_PLAYLIST, attempt: attempt + 1 });
    await addButton.click();
    if (
      await nameInput
        .waitFor({ state: RT_SERVER.VISIBLE, timeout: SUNO_AUTOMATION_CONFIG.PLAYLIST_OPEN_TIMEOUT_MS })
        .then(() => true)
        .catch(() => false)
    )
      return nameInput;
  }
  throw new Error(SUNO_AUTOMATION_TEXTS.PLAYLIST_MENU_NOT_FOUND_ERR);
};
export const addSongsToPlaylist = async (page: Page, songIds: string[], playlistName: string, runId: string, onSelected?: (count: number) => void): Promise<string> => {
  ensureSunoNotCancelled();
  const uniqueSongIds = _.uniq(_.compact(songIds));
  if (!uniqueSongIds.length) throw new Error(SUNO_AUTOMATION_TEXTS.MISSING_SONGS_OR_STYLE_ERR);
  const checkpoint = await readSunoPlaylistCheckpoint(uniqueSongIds, playlistName);
  let playlistId = checkpoint?.playlistId || "";
  let requestHeaders: Record<string, string> = {};
  const rememberHeaders = (request: import("playwright").Request) => {
    if (!request.url().startsWith(SUNO_AUTOMATION_CONFIG.SUNO_STUDIO_API_URL + RT_SHARED.SYMBOL_8A5EDA)) return;
    const headers = request.headers();
    for (const key of [RT_SERVER.AUTHORIZATION, SUNO_AUTOMATION_CONFIG.HEADER_BROWSER_TOKEN, SUNO_AUTOMATION_CONFIG.HEADER_DEVICE_ID] as string[]) {
      if (headers[key]) requestHeaders[key] = headers[key];
    }
  };
  page.on(RT_SERVER.REQUEST, rememberHeaders);
  try {
    if (!playlistId && checkpoint?.creationStarted) {
      await page.goto(SOURCE_TEMPLATE_ME_PLAYLISTS(SUNO_AUTOMATION_CONFIG.SUNO_BASE_URL), { waitUntil: SUNO_AUTOMATION_SELECTORS.WAIT_DOM_LOADED });
      const existing = page.getByRole(RT_SERVER.LINK, { name: playlistName, exact: true }).first();
      await existing.waitFor({ state: RT_SERVER.VISIBLE, timeout: SUNO_AUTOMATION_CONFIG.SONG_PAGE_READY_TIMEOUT_MS });
      playlistId = (await existing.getAttribute(RT_SERVER.HREF))?.match(SUNO_AUTOMATION_PATTERNS.PLAYLIST_ID_IN_HREF)?.[1] || "";
      if (!playlistId) throw new Error(SUNO_AUTOMATION_TEXTS.PLAYLIST_URL_NOT_FOUND_ERR);
      await writeSunoPlaylistCheckpoint({ playlistName, songIds: uniqueSongIds, playlistId });
    }
    if (!playlistId) {
      const { nameInput, selectedIds } = await openSunoBulkPlaylistDialog(page, uniqueSongIds, runId, ensureSunoNotCancelled);
      onSelected?.(selectedIds.length);
      await fillEditable(nameInput, playlistName);
      const dialog = nameInput.locator(RT_SERVER.XPATH_ANCESTOR_ROLE_DIALOG_OR_ROLE_ALERTDIALOG_1);
      const create = ((await dialog.count()) ? dialog : page)
        .getByRole(RT_SHARED.BUTTON, { name: /^Create playlist$/i })
        .filter({ visible: true })
        .last();
      await create.waitFor({ state: RT_SERVER.VISIBLE, timeout: SUNO_AUTOMATION_CONFIG.SONG_PAGE_READY_TIMEOUT_MS });
      const playlistMutation = page.waitForResponse((response) => SUNO_AUTOMATION_PATTERNS.PLAYLIST_CREATE_API.test(response.url()) && response.request().method() === SUNO_AUTOMATION_CONFIG.HTTP_METHOD_POST, { timeout: SUNO_AUTOMATION_CONFIG.PLAYLIST_OPTION_TIMEOUT_MS }).catch(() => undefined);
      await writeSunoPlaylistCheckpoint({ playlistName, songIds: uniqueSongIds, creationStarted: true });
      await writeMusicDiagnostic(SUNO_AUTOMATION_CONFIG.EVENT_PLAYLIST_MENU_CLICK, { runId, stage: SOURCE_TEXT_CREATE_PLAYLIST_BUTTON });
      await create.click();
      const mutationResponse = await playlistMutation;
      if (mutationResponse && mutationResponse.status() >= 400 && mutationResponse.status() < 500 && mutationResponse.status() !== 408) await writeSunoPlaylistCheckpoint({ playlistName, songIds: uniqueSongIds, creationStarted: false });
      const mutationPayload = mutationResponse?.ok() ? await mutationResponse.json().catch(() => null) : null;
      await writeMusicDiagnostic(SOURCE_TEXT_SUNO_PLAYLIST_CREATE_RESPONSE, { runId, stage: SOURCE_TEXT_CREATE_PLAYLIST, code: String(mutationResponse?.status() || 0), status: mutationResponse?.ok() ? SOURCE_TEXT_OK : SOURCE_TEXT_FAILED, parsed: Boolean(mutationPayload) });
      const responsePlaylistId = _.trim(_.toString(mutationPayload?.id || mutationPayload?.playlist?.id || mutationPayload?.playlist_id || mutationPayload?.playlistId || mutationPayload?.data?.id || ""));
      playlistId = responsePlaylistId;
      if (playlistId) await writeSunoPlaylistCheckpoint({ playlistName, songIds: uniqueSongIds, playlistId });
      let playlistHref = playlistId ? SOURCE_TEMPLATE_PLAYLIST(`${encodeURIComponent(playlistId)}`) : "";
      if (!playlistId) {
        await page.waitForTimeout(SUNO_AUTOMATION_CONFIG.PLAYLIST_WAIT_MS);
        await page.goto(SOURCE_TEMPLATE_ME_PLAYLISTS(`${SUNO_AUTOMATION_CONFIG.SUNO_BASE_URL}`), { waitUntil: SUNO_AUTOMATION_SELECTORS.WAIT_COMMIT, timeout: SUNO_AUTOMATION_CONFIG.GOTO_PAGE_TIMEOUT_MS });
        const playlistLink = page.getByRole(SOURCE_TEXT_LINK, { name: playlistName, exact: true }).first();
        if (
          await playlistLink
            .waitFor({ state: SUNO_AUTOMATION_SELECTORS.STATE_VISIBLE, timeout: SUNO_AUTOMATION_CONFIG.SONG_PAGE_READY_TIMEOUT_MS })
            .then(() => true)
            .catch(() => false)
        ) {
          playlistHref = (await playlistLink.getAttribute(SOURCE_TEXT_HREF)) || "";
          playlistId = playlistHref.match(SUNO_AUTOMATION_PATTERNS.PLAYLIST_ID_IN_HREF)?.[1] || "";
        }
      }
      if (!playlistId) throw new Error(SOURCE_TEMPLATE_HTTP(`${SUNO_AUTOMATION_TEXTS.PLAYLIST_URL_NOT_FOUND_ERR}`, `${mutationResponse?.status() || 0}`));
      await writeSunoPlaylistCheckpoint({ playlistName, songIds: uniqueSongIds, playlistId });
      if (mutationResponse) rememberHeaders(mutationResponse.request());
    }
    const playlistUrl = new URL(SOURCE_TEMPLATE_PLAYLIST(encodeURIComponent(playlistId)), SUNO_AUTOMATION_CONFIG.SUNO_BASE_URL).toString();
    await ensureSunoPlaylistMembers(page, requestHeaders, playlistId, uniqueSongIds, (missingIds) => addSunoClipsThroughBulkUi(page, missingIds, playlistName, runId, ensureSunoNotCancelled, onSelected));
    await page.goto(playlistUrl, { waitUntil: SUNO_AUTOMATION_SELECTORS.WAIT_COMMIT, timeout: SUNO_AUTOMATION_CONFIG.GOTO_PAGE_TIMEOUT_MS });
    return playlistUrl;
  } finally {
    page.off(RT_SERVER.REQUEST, rememberHeaders);
  }
};
export const createSunoPlaylist = async (songs: SunoSongInput[], style: string, inspo: string = "", aiSettings?: SunoAdvancedSettings, initialSongIds: string[] = [], requestedPlaylistName: string = "", runId = SOURCE_TEMPLATE_SUNO_CREATE(`${Date.now()}`), options?: { testOnly?: boolean; onProgress?: (progress: SunoCreationProgress) => void }): Promise<SunoCreationResult> => {
  if (_.isEmpty(songs) && _.isEmpty(initialSongIds)) throw new Error(SUNO_AUTOMATION_TEXTS.MISSING_SONGS_OR_STYLE_ERR);
  if (sunoCreationRunning || activeSunoPage) throw new Error(SUNO_AUTOMATION_TEXTS.ALREADY_RUNNING_ERR);
  sunoCreationRunning = true;
  let checkpoint: SunoCreationCheckpoint | undefined;
  try {
    const playlistName = normalizeSunoPlaylistName(requestedPlaylistName) || formatSunoPlaylistName(_.trim(songs[0]?.title || SUNO_AUTOMATION_CONFIG.DEFAULT_COLLECTION_TITLE));
    checkpoint = await openSunoCreationCheckpoint({ songs, style, inspo, settings: aiSettings, initialSongIds: _.uniq(_.compact(_.map(initialSongIds, (id) => _.trim(_.toString(id))))), testOnly: options?.testOnly === true }, playlistName);
    options?.onProgress?.(creationProgress(checkpoint, RT_SERVER.RECOVERED));
    if (checkpoint.playlistUrl) {
      return await runSunoCreationCheckpoint(checkpoint, { submit: async () => [], wait: async () => {}, playlist: async () => checkpoint!.playlistUrl!, progress: options?.onProgress });
    }
    return await continueSunoCreation(checkpoint, runId, options?.onProgress);
  } catch (error) {
    if (error instanceof Error && checkpoint) Object.assign(error, { createdSongIds: creationSongIds(checkpoint), generationCheckpoint: true, playlistName: checkpoint.playlistName });
    throw error;
  } finally {
    sunoCreationRunning = false;
  }
};
const continueSunoCreation = async (checkpoint: SunoCreationCheckpoint, runId: string, onProgress?: (progress: SunoCreationProgress) => void): Promise<SunoCreationResult> => {
  const { songs, style, inspo, settings } = checkpoint.input;
  const aiSettings = settings as SunoAdvancedSettings | undefined;
  sunoCancellationRequested = false;
  let stage: string = SOURCE_TEXT_CONNECT_CHROME;
  let browser: any;
  let cleanupPage: Page | undefined;
  await writeMusicDiagnostic(SOURCE_TEXT_SUNO_STAGE_STARTED, { runId, stage });
  try {
    browser = await chromium.connectOverCDP(SUNO_CDP_URL).catch(() => null);
    if (!browser) {
      await launchSunoLoginBrowser();
      for (let attempt = 0; attempt < 30 && !browser; attempt += 1) {
        await delayAsync(500);
        browser = await chromium.connectOverCDP(SUNO_CDP_URL).catch(() => null);
      }
    }
    if (!browser) throw new Error(SUNO_AUTOMATION_TEXTS.CONNECT_CDP_ERR);
    const context = browser.contexts()[0];
    if (!context) throw new Error(SUNO_AUTOMATION_TEXTS.CONNECT_CDP_ERR);
    const page: Page = watchHungPage(context.pages()[0] || (await context.newPage()), PAGE_WATCHDOG.LABEL.SUNO);
    cleanupPage = page;
    activeSunoPage = page;
    stage = SOURCE_TEXT_OPEN_CREATE_PAGE;
    await writeMusicDiagnostic(SOURCE_TEXT_SUNO_STAGE_STARTED, { runId, stage });
    await revealSunoWindow(page);
    await ensureSunoCreatePage(page);
    await page.waitForTimeout(SUNO_AUTOMATION_CONFIG.VERIFY_ACCOUNT_WAIT_MS);
    stage = SOURCE_TEXT_VERIFY_ACCOUNT;
    await writeMusicDiagnostic(SOURCE_TEXT_SUNO_STAGE_STARTED, { runId, stage });
    await verifySunoAccount(page);
    const activeGenerations: ActiveSunoGeneration[] = checkpoint.songs.flatMap((song, index) => (song.songIds.length ? [{ title: formatNumberedSongTitle(songs[index].title, index), songIds: song.songIds }] : []));
    if (checkpoint.initialSongIds.length) activeGenerations.push({ title: checkpoint.playlistName, songIds: checkpoint.initialSongIds });
    const markAudioComplete = async (ids: string[]) => {
      const song = checkpoint.songs.find((entry) => entry.songIds.length && entry.songIds.every((id) => ids.includes(id)));
      if (song && song.state !== RT_SERVER.COMPLETE) {
        song.state = RT_SERVER.COMPLETE;
        await saveSunoCreationCheckpoint(checkpoint);
        onProgress?.(creationProgress(checkpoint, RT_SHARED.WAITING));
      }
    };
    if (checkpoint.songs.some((song) => song.state === RT_SERVER.PENDING)) {
      stage = SOURCE_TEXT_CONFIGURE_GENERATION;
      await writeMusicDiagnostic(SOURCE_TEXT_SUNO_STAGE_STARTED, { runId, stage });
      await ensureAdvancedMode(page);
      const hasInspo = !_.isEmpty(_.trim(inspo));
      if (hasInspo) await selectInspoPlaylist(page, inspo);
      await configureAdvancedOnce(page, style, aiSettings, hasInspo);
    }
    return await runSunoCreationCheckpoint(checkpoint, {
      progress: (progress) => {
        onProgress?.(progress);
        void writeMusicDiagnostic(`${RT_SERVER.SUNO_CREATION}${progress.phase}`, { runId, stage, songIndex: progress.songIndex, songCount: progress.songCount, createdCount: progress.createdSongIds.length, checkpoint: checkpoint.key });
      },
      submit: async (song, index, persistIds, beginSubmission) => {
        stage = SOURCE_TEXT_GENERATE_SONG;
        await writeMusicDiagnostic(SOURCE_TEXT_SUNO_SONG_STARTED, { runId, stage, songIndex: index + 1, songCount: songs.length });
        ensureSunoNotCancelled();
        await waitForGenerationCapacity(page, activeGenerations, SUNO_AUTOMATION_CONFIG.MAX_CONCURRENT_PROMPTS - 1, markAudioComplete);
        const numberedSong = { ...song, title: formatNumberedSongTitle(song.title, index) };
        const baseline = await collectSongIds(page);
        let ids: string[];
        try {
          ids = await createOneSong(page, numberedSong, beginSubmission, persistIds);
        } catch (error) {
          const observed = _.difference(await collectSongIds(page), baseline);
          if (observed.length) await persistIds(observed);
          await writeMusicDiagnostic(SOURCE_TEXT_SUNO_SONG_ATTEMPT_FAILED, { runId, stage, songIndex: index + 1, ...musicErrorDetails(error) });
          throw error;
        }
        activeGenerations.push({ title: numberedSong.title, songIds: ids });
        await writeMusicDiagnostic(SOURCE_TEXT_SUNO_SONG_COMPLETED, { runId, stage, songIndex: index + 1, createdCount: ids.length });
        if (index < songs.length - 1) await waitWithCancellation(page, SUNO_AUTOMATION_CONFIG.BETWEEN_SONG_PROMPTS_DELAY_MS);
        return ids;
      },
      wait: async () => {
        await waitForGenerationCapacity(page, activeGenerations, 0, markAudioComplete);
      },
      playlist: async (ids, name) => {
        stage = SOURCE_TEXT_CREATE_PLAYLIST;
        await writeMusicDiagnostic(SOURCE_TEXT_SUNO_STAGE_STARTED, { runId, stage, createdCount: ids.length });
        try {
          const url = await addSongsToPlaylist(page, ids, name, runId, (selectedTracks) => onProgress?.({ ...creationProgress(checkpoint, RT_SERVER.PLAYLIST), selectedTracks }));
          await writeMusicDiagnostic(SOURCE_TEXT_SUNO_PLAYLIST_COMPLETED, { runId, stage, createdCount: ids.length });
          return url;
        } catch (error) {
          await fs.promises.writeFile(path.join(getLogsDirectory(), SOURCE_TEMPLATE_HTML(`${SUNO_AUTOMATION_CONFIG.PLAYLIST_FAILURE_HTML_PREFIX}`, `${runId}`)), await page.content().catch(() => ""), SOURCE_TEXT_UTF8).catch(() => undefined);
          await writeMusicDiagnostic(SOURCE_TEXT_SUNO_PLAYLIST_FAILED, { runId, stage, createdCount: ids.length, ...musicErrorDetails(error) });
          throw error;
        }
      },
    });
  } catch (error) {
    await writeMusicDiagnostic(SOURCE_TEXT_SUNO_STAGE_FAILED, { runId, stage, createdCount: creationSongIds(checkpoint).length, ...musicErrorDetails(error) });
    if (sunoCancellationRequested) throw new Error(SUNO_AUTOMATION_TEXTS.CANCELLED_ERR);
    throw error;
  } finally {
    if (cleanupPage) await closeSunoChrome(cleanupPage).catch(() => undefined);
    activeSunoPage = null;
    await settleSunoBrowserClose(async () => {
      await browser?.close();
    }, 2000);
  }
};
const playlistClipTitles = (payload: any): Record<string, string> => {
  const titles: Record<string, string> = {};
  for (const item of [..._.castArray(payload?.playlist_clips || []), ..._.castArray(payload?.playlist?.playlist_clips || []), ..._.castArray(payload?.playlist?.clips || []), ..._.castArray(payload?.clips || [])]) {
    const id = item?.clip_id || item?.clipId || item?.clip?.id || item?.clip?.clip_id || item?.id;
    const title = _.trim(_.toString(item?.clip?.title || item?.title));
    if (id && title && !titles[id]) titles[id] = title;
  }
  return titles;
};
export const getSunoPlaylistTracks = async (playlistUrl: string): Promise<{ songId: string; title: string }[]> => {
  const normalizedUrl = _.trim(playlistUrl);
  if (!SUNO_AUTOMATION_PATTERNS.VALID_PLAYLIST_URL.test(normalizedUrl)) {
    throw new Error(SUNO_AUTOMATION_TEXTS.PLAYLIST_URL_NOT_FOUND_ERR);
  }
  const playlistId = normalizedUrl.match(SUNO_AUTOMATION_PATTERNS.PLAYLIST_ID_IN_HREF)?.[1];
  if (!_.isEmpty(playlistId)) {
    const response = await fetch(SUNO_AUTOMATION_CONFIG.formatPlaylistApiUrl(playlistId)).catch(() => null);
    if (response?.ok) {
      const payload = await response.json().catch(() => null);
      const songIds = playlistClipIds(payload);
      const titles = playlistClipTitles(payload);
      await writeMusicDiagnostic(SUNO_AUTOMATION_CONFIG.EVENT_PLAYLIST_API_RESPONSE, { playlistId, status: response.status, trackCount: songIds.length });
      if (!_.isEmpty(songIds)) return _.map(songIds, (songId) => ({ songId, title: titles[songId] || "" }));
    }
  }
  const browser = await connectSunoBrowser();
  const context = browser.contexts()[0];
  if (!context) throw new Error(SUNO_AUTOMATION_TEXTS.CONNECT_CDP_ERR);
  const page = context.pages()[0] || (await context.newPage());
  try {
    await revealSunoWindow(page);
    await page.goto(normalizedUrl, { waitUntil: SUNO_AUTOMATION_SELECTORS.WAIT_DOM_LOADED, timeout: SUNO_AUTOMATION_CONFIG.GOTO_PAGE_TIMEOUT_MS });
    await page.waitForTimeout(SUNO_AUTOMATION_CONFIG.PLAYLIST_VERIFY_WAIT_MS);
    const songIds = _.uniq(await collectSongIds(page));
    if (_.isEmpty(songIds)) throw new Error(SUNO_AUTOMATION_TEXTS.PLAYLIST_URL_NOT_FOUND_ERR);
    return _.map(songIds, (songId) => ({ songId, title: "" }));
  } finally {
    await closeSunoChrome(page);
    await settleSunoBrowserClose(async () => {
      await browser.close();
    }, 2000);
  }
};
