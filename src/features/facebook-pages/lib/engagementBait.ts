import { normalizeCaption } from "./engagementRules.mjs";
export { engagementBait, normalizeCaption } from "./engagementRules.mjs";

// Hashtag-only or near-empty captions carry no transferable writing signal.
export function lowSignalCaption(caption: string) {
  const words = normalizeCaption(caption).replace(/#[\p{L}\p{N}_]+/gu, " ").match(/[\p{L}\p{N}']+/gu) ?? [];
  return words.length < 4;
}
