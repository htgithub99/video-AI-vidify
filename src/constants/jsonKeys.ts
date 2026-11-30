

export const MOTION_SCENE_COMPOSITION = {
  JSON_KEY: { QUOTE: '"', ESCAPE: "\\", OPENER: /[{,]/, BARE: /^(\s*)([A-Za-z_$][\w$]*)(\s*:)/, LOOKAHEAD: 80 },
} as const;
