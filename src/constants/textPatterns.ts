

export const MOTION_PATTERNS = {
  WHITESPACE_GLOBAL: /\s+/g,
  FFMPEG_DURATION: /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/,
  JSON_FENCE_START: /^```(?:json)?/i,
  JSON_FENCE_END: /```\s*$/i,
  JSON_TRAILING_SEPARATOR: /[,:\s]+$/,
  JSON_QUOTE_END: /^\s*(?:[:}\]]|,\s*["{\[]|$)/,
  BRACE: /[{}]/,
} as const;
