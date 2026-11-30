import { MOTION_SCENE_COMPOSITION as C } from "../constants/jsonKeys.js";

export const quoteBareJsonKeys = (text: string): string => {
  const K = C.JSON_KEY;
  let out = "",
    quoted = false,
    escaped = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    out += ch;
    if (quoted) {
      if (escaped) escaped = false;
      else if (ch === K.ESCAPE) escaped = true;
      else if (ch === K.QUOTE) quoted = false;
      continue;
    }
    if (ch === K.QUOTE) quoted = true;
    if (!K.OPENER.test(ch)) continue;
    const bare = K.BARE.exec(text.slice(i + 1, i + 1 + K.LOOKAHEAD));
    if (!bare) continue;
    out += `${bare[1]}${K.QUOTE}${bare[2]}${K.QUOTE}${bare[3]}`;
    i += bare[0].length;
  }
  return out;
};
