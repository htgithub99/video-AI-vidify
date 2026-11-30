import express, { type Request, type Response } from "express";
import _ from "lodash";
import { MOTION_VOICE, MOTION_VOICE_LIBRARY, MOTION_VOICE_SPEED } from "../../../constants/voiceLibrary.js";
import { MOTION_VOICE_TRAIN } from "../../../constants/voiceTrain.js";
import { cancelStoryJob, getStoryJob } from "../services/voiceJobService.js";
import {
  addMotionAi33Voice,
  deleteMotionTrainedVoice,
  getMotionVoiceSpeed,
  listMotionTrainedVoices,
  listMotionVoiceChannels,
  listMotionVoices,
  measureMotionVoiceSpeed,
  measureMotionVoiceSpeedAudio,
  previewMotionVoice,
  registerMotionVoice,
  removeMotionVoice,
  removeMotionVoiceChannel,
  saveMotionVoiceChannel,
  trainMotionVoice,
  updateMotionVoiceMeta,
} from "../controllers/voiceController.js";

const VOICE_JOB_ROUTES = { STATUS: "/jobs/:jobId", CANCEL: "/jobs/cancel" } as const;

const getVoiceJob = (req: Request, res: Response): void => {
  const job = getStoryJob(_.toString(req.params.jobId));
  if (!job) return void res.status(404).json({ success: false, error: "Not found" });
  res.json({ success: true, job });
};

const cancelVoiceJob = (req: Request, res: Response): void => {
  const jobId = _.toString(req.body?.jobId);
  res.json({ success: true, cancelled: jobId ? cancelStoryJob(jobId) : false });
};

const router = express.Router();
router.get(MOTION_VOICE.VOICES_ROUTE, listMotionVoices);
router.post(MOTION_VOICE.REFERENCE_ROUTE, registerMotionVoice);
router.post(MOTION_VOICE.PREVIEW_ROUTE, previewMotionVoice);
router.post(MOTION_VOICE_LIBRARY.META_ROUTE, updateMotionVoiceMeta);
router.get(MOTION_VOICE_SPEED.ROUTE, getMotionVoiceSpeed);
router.post(MOTION_VOICE_SPEED.MEASURE_ROUTE, measureMotionVoiceSpeed);
router.post(MOTION_VOICE_SPEED.AUDIO_ROUTE, measureMotionVoiceSpeedAudio);
router.post(MOTION_VOICE_TRAIN.ROUTE, trainMotionVoice);
router.get(MOTION_VOICE_TRAIN.LIST_ROUTE, listMotionTrainedVoices);
router.post(MOTION_VOICE_TRAIN.DELETE_ROUTE, deleteMotionTrainedVoice);
router.post(MOTION_VOICE_LIBRARY.REMOVE_ROUTE, removeMotionVoice);
router.post(MOTION_VOICE_LIBRARY.AI33_ROUTE, addMotionAi33Voice);
router.get(MOTION_VOICE_LIBRARY.CHANNELS_ROUTE, listMotionVoiceChannels);
router.post(MOTION_VOICE_LIBRARY.CHANNELS_ROUTE, saveMotionVoiceChannel);
router.post(MOTION_VOICE_LIBRARY.CHANNEL_DELETE_ROUTE, removeMotionVoiceChannel);
router.post(VOICE_JOB_ROUTES.CANCEL, cancelVoiceJob);
router.get(VOICE_JOB_ROUTES.STATUS, getVoiceJob);
export default router;
