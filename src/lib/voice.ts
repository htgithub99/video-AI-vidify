import * as MR from "../constants/runtime/textValues.js";
import { MOTION_VOICE_LIBRARY, MOTION_VOICE_FILTER as F } from "../constants/voiceLibrary.js";
import { type MotionVoicePreset } from "../types/studio.js";

export const motionLanguageCode = (value: unknown): string => {
  const raw = String(value ?? MR.MOTION_TEXT_EMPTY)
    .trim()
    .toLowerCase();
  return MOTION_VOICE_LIBRARY.LANGUAGE_NAMES[raw] || raw.slice(0, MOTION_VOICE_LIBRARY.LANGUAGE_CODE_LENGTH);
};

export const motionVoiceSpeaks = (voice: Pick<MotionVoicePreset, "language">, language: unknown): boolean => !voice.language || !language || motionLanguageCode(voice.language) === motionLanguageCode(language);

export const isAi33Voice = (id: string): boolean => id.startsWith(MOTION_VOICE_LIBRARY.AI33_PREFIX);

export const motionVoiceMatchesFilter = (voice: MotionVoicePreset, filter: (typeof F)[keyof typeof F]): boolean => {
  switch (filter) {
    case F.PRESET:
      return !voice.custom && voice.source !== MOTION_VOICE_LIBRARY.AI33_SOURCE;
    case F.CUSTOM:
      return !!voice.custom;
    case F.AI33:
      return voice.source === MOTION_VOICE_LIBRARY.AI33_SOURCE;
    case F.MALE:
      return voice.gender === MR.MOTION_TEXT_MALE;
    case F.FEMALE:
      return voice.gender === MR.MOTION_TEXT_FEMALE;
    default:
      return true;
  }
};
