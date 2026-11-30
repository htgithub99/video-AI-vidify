import { isAi33Voice } from "../../../lib/voice.js";
import * as MR from "../../../constants/runtime/textValues.js";
import { MOTION_TEXT_MESSAGE } from "../../../constants/runtime/textValues.js";
import _ from "lodash";
import { type Response, type Request } from "express";
import { updateVoiceMeta, applyVoiceLibrary, saveVoiceChannel, deleteVoiceChannel, removeCustomVoice, readVoiceChannels } from "../services/voiceLibraryService.js";
import { MOTION_VOICE_LIBRARY, MOTION_VOICE_PATTERNS, MOTION_VOICE } from "../../../constants/voiceLibrary.js";
import { listMotionVoices as listMotionVoiceSources, removeAi33Voice, synthesizeMotionSpeech, ai33VoiceSample, addAi33Voice } from "../services/voiceSourceService.js";
import { trainVieneuVoice, listTrainedVoices, deleteTrainedVoice } from "../services/voiceTrainService.js";
import { MotionStoryJobKind } from "../../../types/studio.js";
import { startStoryJob } from "../services/voiceJobService.js";
import { MOTION_VOICE_TRAIN } from "../../../constants/voiceTrain.js";
import { registerVieneuVoice, vieneuRoot } from "../../services/vieneuTtsService.js";
import { prepareMotionVoiceReference } from "../services/voiceReferenceService.js";
import { probeMediaDuration } from "../../utils/mediaProbe.js";
import { randomUUID, createHash } from "crypto";
import fs from "fs";
import path from "path";
import { stringifyJson } from "../../../lib/jsonStringify.js";
import { measureVoiceSpeedAudio, clearVoiceSpeedReference, measureVoiceSpeedReference, readVoiceSpeedSettings } from "../services/voiceSpeedService.js";

const fail = (res: Response, status: number, error: unknown) => res.status(status).json({ success: false, error: _.toString(_.get(error, MOTION_TEXT_MESSAGE, error)) });

export const listMotionVoices = async (_req: Request, res: Response): Promise<void> => {
  try {
    res.json({ success: true, voices: applyVoiceLibrary(await listMotionVoiceSources()) });
  } catch (error) {
    fail(res, 503, error);
  }
};

export const previewMotionVoice = async (req: Request, res: Response): Promise<void> => {
  try {
    const voice = String(req.body?.voice || MOTION_VOICE.DEFAULT).slice(0, 100),
      text = String(req.body?.text || MOTION_VOICE.PREVIEW_TEXT)
        .trim()
        .slice(0, 400);
    const folder = path.join(vieneuRoot(), MOTION_VOICE.PREVIEW_DIR);
    const previewFile = (key: string): string =>
      path.join(
        folder,
        createHash(MR.MOTION_TEXT_SHA256)
          .update(stringifyJson([voice, key]))
          .digest(MR.MOTION_TEXT_HEX)
          .slice(0, 24) + MR.MOTION_TEXT_WAV,
      );
    fs.mkdirSync(folder, { recursive: true });
    const file = previewFile(text),
      sampleFile = previewFile(MOTION_VOICE_LIBRARY.SAMPLE_KEY);
    if (_.includes([MOTION_VOICE.PREVIEW_TEXT, MOTION_VOICE.PREVIEW_TEXT_EN], text) && isAi33Voice(voice) && (fs.existsSync(sampleFile) || (await ai33VoiceSample(voice, sampleFile).catch(() => false)))) return void res.json({ success: true, seconds: 0, sample: true, base64: (await fs.promises.readFile(sampleFile)).toString(MR.MOTION_TEXT_BASE64) });
    const result = fs.existsSync(file) ? { seconds: 0 } : await synthesizeMotionSpeech(text, voice, file);
    res.json({ success: true, seconds: result.seconds, base64: (await fs.promises.readFile(file)).toString(MR.MOTION_TEXT_BASE64) });
  } catch (error) {
    fail(res, 400, error);
  }
};

export const getMotionVoiceSpeed = (_req: Request, res: Response): void => {
  res.json({ success: true, settings: readVoiceSpeedSettings() });
};

export const measureMotionVoiceSpeed = async (req: Request, res: Response): Promise<void> => {
  try {
    const url = _.toString(req.body?.url).trim();
    res.json({ success: true, settings: url ? await measureVoiceSpeedReference(url) : clearVoiceSpeedReference() });
  } catch (error) {
    fail(res, 400, error);
  }
};

export const measureMotionVoiceSpeedAudio = async (req: Request, res: Response): Promise<void> => {
  try {
    res.json({ success: true, settings: await measureVoiceSpeedAudio(_.toString(req.body?.name), _.toString(req.body?.base64)) });
  } catch (error) {
    fail(res, 400, error);
  }
};

export const trainMotionVoice = (req: Request, res: Response): void => {
  try {
    const input = { name: _.toString(req.body?.name), gender: _.toString(req.body?.gender), description: _.toString(req.body?.description), consent: req.body?.consent === true, files: _.map(_.castArray(req.body?.files || []), (f: any) => ({ name: _.toString(f?.name), base64: _.toString(f?.base64) })) };
    if (!input.consent) throw new Error(MOTION_VOICE_TRAIN.ERR.CONSENT);
    const job = startStoryJob(false, MotionStoryJobKind.TRAIN_VOICE, (ctx) => trainVieneuVoice(input, ctx));
    res.json({ success: true, job });
  } catch (error) {
    fail(res, 400, error);
  }
};

export const listMotionTrainedVoices = (_req: Request, res: Response): void => {
  res.json({ success: true, voices: listTrainedVoices() });
};

export const deleteMotionTrainedVoice = async (req: Request, res: Response): Promise<void> => {
  try {
    res.json({ success: true, voices: await deleteTrainedVoice(_.toString(req.body?.id)) });
  } catch (error) {
    fail(res, 400, error);
  }
};

export const updateMotionVoiceMeta = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = String(req.body?.id || MR.MOTION_TEXT_EMPTY);
    if (!applyVoiceLibrary(await listMotionVoiceSources()).some((voice) => voice.id === id)) throw new Error(MOTION_VOICE_LIBRARY.VOICE_NOT_FOUND);
    res.json({ success: true, meta: updateVoiceMeta(id, { name: req.body?.name, gender: req.body?.gender, age: req.body?.age, speed: req.body?.speed }) });
  } catch (error) {
    fail(res, 400, error);
  }
};

export const removeMotionVoice = (req: Request, res: Response): void => {
  try {
    const id = String(req.body?.id || MR.MOTION_TEXT_EMPTY);
    removeCustomVoice(id);
    removeAi33Voice(id);
    res.json({ success: true });
  } catch (error) {
    fail(res, 400, error);
  }
};

export const addMotionAi33Voice = (req: Request, res: Response): void => {
  try {
    res.json({ success: true, voice: addAi33Voice(req.body?.voice) });
  } catch (error) {
    fail(res, 400, error);
  }
};

export const listMotionVoiceChannels = (_req: Request, res: Response): void => {
  try {
    res.json({ success: true, ...readVoiceChannels() });
  } catch (error) {
    fail(res, 500, error);
  }
};

export const saveMotionVoiceChannel = async (req: Request, res: Response): Promise<void> => {
  try {
    res.json({ success: true, ...saveVoiceChannel(req.body?.channel, applyVoiceLibrary(await listMotionVoiceSources()), req.body?.makeDefault === true) });
  } catch (error) {
    fail(res, 400, error);
  }
};

export const removeMotionVoiceChannel = (req: Request, res: Response): void => {
  try {
    res.json({ success: true, ...deleteVoiceChannel(String(req.body?.id || MR.MOTION_TEXT_EMPTY)) });
  } catch (error) {
    fail(res, 400, error);
  }
};

export const registerMotionVoice = async (req: Request, res: Response): Promise<void> => {
  const name = String(req.body?.name || MOTION_VOICE.NARRATOR).slice(0, 100),
    data = Buffer.from(String(req.body?.base64 || MR.MOTION_TEXT_EMPTY).replace(MOTION_VOICE_PATTERNS.OPTIONAL_DATA_URL, MR.MOTION_TEXT_EMPTY), MR.MOTION_TEXT_BASE64);
  let source: string = MR.MOTION_TEXT_EMPTY;
  try {
    if (!data.length || data.length > MOTION_VOICE.MAX_REFERENCE_BYTES) throw new Error(MOTION_VOICE.REFERENCE_INVALID);
    const root = path.join(vieneuRoot(), MR.MOTION_TEXT_REFERENCES);
    fs.mkdirSync(root, { recursive: true });
    const id = MR.MOTION_TEXT_CUSTOM + createHash(MR.MOTION_TEXT_SHA256).update(String(MOTION_VOICE_LIBRARY.SAMPLE_VERSION)).update(data).digest(MR.MOTION_TEXT_HEX).slice(0, 32),
      file = path.join(root, id + MR.MOTION_TEXT_WAV);
    source = path.join(root, randomUUID() + MR.MOTION_TEXT_INPUT);
    await fs.promises.writeFile(source, data);
    const seconds = await probeMediaDuration(source);
    if (seconds < 3) throw new Error(MOTION_VOICE.REFERENCE_INVALID);
    await prepareMotionVoiceReference(source, file);
    const voice = await registerVieneuVoice(id, name, ([MR.MOTION_TEXT_MALE, MR.MOTION_TEXT_FEMALE] as readonly string[]).includes(req.body?.gender) ? req.body.gender : MR.MOTION_TEXT_EMPTY, file);
    const meta = updateVoiceMeta(id, { name, gender: req.body?.gender, age: req.body?.age }, true);
    res.json({ success: true, voice: { ...voice, ...meta, hidden: undefined, custom: true } });
  } catch (error) {
    fail(res, 400, error);
  } finally {
    if (source) await fs.promises.rm(source, { force: true }).catch(() => {});
  }
};
