import * as RT_MAINTENANCE from "../constants/runtime/maintenance.js";
import { MOTION_LANGUAGE_UNITS as U, MOTION_LANGUAGES, MOTION_LANGUAGE_DEFAULT, type MotionLanguageCode, MOTION_LANGUAGE_SCRIPTS } from "../constants/languages/index.js";

export const motionLanguageCode = (value: unknown): MotionLanguageCode => {
  const raw = String(value ?? "")
    .trim()
    .toLowerCase();
  if (!raw) return MOTION_LANGUAGE_DEFAULT;
  if (Object.hasOwn(MOTION_LANGUAGES, raw)) return raw as MotionLanguageCode;
  const short = raw.split(/[-_]/)[0];
  if (Object.hasOwn(MOTION_LANGUAGES, short)) return short as MotionLanguageCode;
  const alias = (Object.keys(MOTION_LANGUAGES) as MotionLanguageCode[]).find((code) => MOTION_LANGUAGES[code].aliases.includes(raw));
  return alias || MOTION_LANGUAGE_DEFAULT;
};

export const motionSpeechUnits = (text: unknown): number => {
  const raw = String(text ?? "");
  const cjk = (raw.match(U.CJK) || []).length;
  const words = raw
    .replace(U.CJK, RT_MAINTENANCE.SPACE)
    .split(/\s+/)
    .filter((word) => U.TOKEN.test(word)).length;
  return cjk + words;
};

export const motionTextLanguage = (text: unknown): MotionLanguageCode | undefined => {
  const raw = String(text ?? "");
  if (!raw.trim()) return undefined;
  const hit = MOTION_LANGUAGE_SCRIPTS.find(([, re]) => re.test(raw));
  return motionLanguageCode(hit ? hit[0] : "en");
};
