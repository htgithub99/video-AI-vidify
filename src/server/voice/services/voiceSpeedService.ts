import _ from "lodash";
import { MOTION_VOICE_SPEED as V } from "../../../constants/voiceLibrary.js";
import { readMotionVoiceLibraryJson, readVoiceLibrary, motionVoiceLibraryFile } from "./voiceLibraryService.js";
import { type MotionVoiceSpeedSettings, type MotionVoiceSpeedTarget } from "../../../types/studio.js";
import { AsyncLocalStorage } from "node:async_hooks";
import { writeMotionJsonAtomic } from "../../utils/jsonFile.js";
import { motionTextLanguage, motionSpeechUnits as speechUnits } from "../../../lib/speechLanguage.js";
import { fetchLinkSource } from "../../services/linkSourceFetchService.js";
import { createHash, randomUUID } from "crypto";
import { transcribeVieneuAudio } from "../../services/vieneuTtsService.js";
import { runMotionAudioProcess } from "../../utils/audioProcess.js";
import { measureVoicePaceFile } from "./voicePace.js";
import fs from "fs";
import * as MR from "../../../constants/runtime/textValues.js";
import os from "os";
import path from "path";

const voiceSpeedScope = new AsyncLocalStorage<{ settings: MotionVoiceSpeedSettings; manual: ReturnType<typeof readVoiceLibrary> }>();


const storedVoiceSpeedSettings = (): MotionVoiceSpeedSettings => {
  const data = readMotionVoiceLibraryJson<Partial<MotionVoiceSpeedSettings>>(V.FILE, {});
  return { ...(data.target ? { target: data.target } : {}), correction: _.clamp(Number(data.correction) || 1, V.CORRECTION_RANGE[0], V.CORRECTION_RANGE[1]), rates: data.rates && _.isObjectLike(data.rates) ? data.rates : {}, acousticRates: data.acousticRates && _.isObjectLike(data.acousticRates) ? data.acousticRates : {} };
};

export const readVoiceSpeedSettings = (): MotionVoiceSpeedSettings => voiceSpeedScope.getStore()?.settings || storedVoiceSpeedSettings();

const writeVoiceSpeedSettings = (settings: MotionVoiceSpeedSettings): MotionVoiceSpeedSettings => {
  writeMotionJsonAtomic(motionVoiceLibraryFile(V.FILE), settings);
  return settings;
};

const measureTranscriptRate = (raw: string, focus?: number): { rate: number; window?: number; pauses?: MotionVoiceSpeedTarget["pauses"] } => {
  const segments = _.compact(
    raw.split(/\r?\n/).map((line) => {
      const m = V.STAMP_RE.exec(line.trim());
      return m ? { t: (Number(m[1]) || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]), units: speechUnits(m[4]) } : null;
    }),
  );
  if (segments.length < 3) throw new Error(V.ERRORS.NO_TRANSCRIPT);
  const span = (list: typeof segments) => {
    if (list.length < 2) return undefined;
    const seconds = list[list.length - 1].t - list[0].t;
    return seconds >= V.MIN_SPAN_SECONDS ? _.sumBy(_.initial(list), (s) => s.units) / seconds : undefined;
  };
  const rate = span(segments);
  if (!rate) throw new Error(V.ERRORS.TOO_SHORT);
  const near = focus == null ? [] : _.filter(segments, (s) => Math.abs(s.t - focus) <= V.WINDOW_SECONDS);
  const window = span(near);
  const pauses = measurePauses(segments);
  return { rate: _.round(rate, 3), ...(window ? { window: _.round(window, 3) } : {}), ...(pauses ? { pauses } : {}) };
};

const quantile = (list: number[], q: number): number => {
  const sorted = _.sortBy(list);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))];
};

const measurePauses = (segments: { t: number; units: number }[]): MotionVoiceSpeedTarget["pauses"] | undefined => {
  const steps = _.compact(
    _.map(_.initial(segments), (s, i) => {
      const dt = segments[i + 1].t - s.t;
      return dt > 0 && dt <= V.PAUSE_MAX_STEP && s.units >= V.MIN_UNITS ? { dt, units: s.units } : null;
    }),
  );
  if (steps.length < V.PAUSE_MIN_STEPS) return undefined;
  const articulation = quantile(
    _.map(steps, (x) => x.units / x.dt),
    V.PAUSE_ARTICULATION_Q,
  );
  const gaps = _.filter(
    _.map(steps, (x) => x.dt - x.units / articulation),
    (g) => g >= V.PAUSE_MIN,
  );
  if (gaps.length < V.PAUSE_MIN_STEPS / 2) return undefined;
  const at = (q: number) => _.round(_.clamp(quantile(gaps, q), V.PAUSE_RANGE[0], V.PAUSE_RANGE[1]), 2);
  return { sentence: at(V.PAUSE_Q[0]), suspense: at(V.PAUSE_Q[1]), beat: at(V.PAUSE_Q[2]), articulation: _.round(articulation, 2) };
};

export const measureVoiceSpeedReference = async (url: string, signal?: AbortSignal): Promise<MotionVoiceSpeedSettings> => {
  const fetched = await fetchLinkSource(url, signal);
  if (!fetched.ok) throw new Error(fetched.note || V.ERRORS.NO_TRANSCRIPT);
  const focus = Number(V.TIME_PARAM_RE.exec(url)?.[1]);
  const measured = measureTranscriptRate(fetched.raw, Number.isFinite(focus) ? focus : undefined);
  const target: MotionVoiceSpeedTarget = { rateBasis: V.BASIS.TEXT, rate: measured.rate, url, title: fetched.title, ...(motionTextLanguage(fetched.raw) ? { language: motionTextLanguage(fetched.raw) } : {}), ...(measured.window ? { window: measured.window } : {}), ...(measured.pauses ? { pauses: measured.pauses } : {}), at: Date.now() };
  return writeVoiceSpeedSettings({ ...readVoiceSpeedSettings(), target, correction: 1, rates: {}, acousticRates: {} });
};

export const measureVoiceSpeedAudio = async (name: string, base64: string, signal?: AbortSignal): Promise<MotionVoiceSpeedSettings> => {
  const ext = _.toLower(path.extname(name));
  if (!_.includes(V.AUDIO.EXTS as readonly string[], ext)) throw new Error(V.ERRORS.AUDIO_FORMAT);
  const buf = Buffer.from(base64.replace(V.AUDIO.DATA_URL_RE, V.EMPTY), V.BASE64);
  if (buf.length < V.MIN_AUDIO_BYTES) throw new Error(V.ERRORS.AUDIO_EMPTY);
  const file = path.join(os.tmpdir(), V.AUDIO.TMP_PREFIX + randomUUID() + ext);
  const transcriptFile = file + MR.MOTION_TEXT_WAV;
  try {
    await fs.promises.writeFile(file, buf);
    const r = await measureVoicePaceFile(file, signal);
    let units = 0,
      transcriptText = "";
    try {
      await runMotionAudioProcess([MR.MOTION_TEXT_I, file, MR.MOTION_TEXT_AC, MR.MOTION_TEXT_1, MR.MOTION_TEXT_AR, String(V.AUDIO.SAMPLE_RATE), MR.MOTION_TEXT_C_A, MR.MOTION_TEXT_PCM_S16LE, transcriptFile], signal);
      const transcript = await transcribeVieneuAudio(transcriptFile, MR.MOTION_TEXT_EMPTY, signal);
      transcriptText = transcript.text;
      const count = speechUnits(transcript.text);
      if (count / r.seconds >= V.RATE_RANGE[0] && count / r.seconds <= V.RATE_RANGE[1]) units = count;
    } catch (error) {
      if (signal?.aborted) throw error;
    }
    const rate = units >= V.MIN_UNITS ? units / r.seconds : r.rate;
    const target: MotionVoiceSpeedTarget = {
      rateBasis: units >= V.MIN_UNITS ? V.BASIS.TEXT : V.BASIS.ACOUSTIC,
      rate: _.round(rate, 3),
      url: V.EMPTY,
      title: path.basename(name),
      fingerprint: createHash(MR.MOTION_TEXT_SHA256).update(buf).digest(MR.MOTION_TEXT_HEX),
      source: V.SOURCE_AUDIO,
      ...(transcriptText && motionTextLanguage(transcriptText) ? { language: motionTextLanguage(transcriptText) } : {}),
      pauses: { ...r.pauses, articulation: _.round(rate / r.speechRatio, 2) },
      phrase: r.phrase,
      speechRatio: r.speechRatio,
      at: Date.now(),
    };
    return writeVoiceSpeedSettings({ ...readVoiceSpeedSettings(), target, correction: 1, rates: {}, acousticRates: {} });
  } finally {
    await fs.promises.rm(file, { force: true }).catch(_.noop);
    await fs.promises.rm(transcriptFile, { force: true }).catch(_.noop);
  }
};

export const clearVoiceSpeedReference = (): MotionVoiceSpeedSettings => writeVoiceSpeedSettings(_.omit({ ...readVoiceSpeedSettings(), correction: 1 }, V.TARGET_FIELD) as MotionVoiceSpeedSettings);
