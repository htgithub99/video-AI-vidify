export const ASPECT = process.env.BORN_ASPECT || (process.env.BORN_VERT === "1" ? "9:16" : "16:9");
export const VERT = process.env.BORN_VERT === "1" || ASPECT !== "16:9";
export const NATIVE_VERT = process.env.BORN_NATIVE_VERT === "1";
export const OUT_W = ASPECT === "16:9" ? 1920 : 1080;
export const OUT_H = ASPECT === "9:16" ? 1920 : ASPECT === "4:5" ? 1350 : 1080;
const STAGE_K = OUT_H / 1080;
const VIEW_HALF = Math.round(540 / STAGE_K);
export const VIEW = { l: 960 - VIEW_HALF, r: 960 + VIEW_HALF, t: 0, b: 1080, k: STAGE_K };
export const CAM_BOUNDS = NATIVE_VERT
  ? { imgL: VIEW.l, imgR: VIEW.r, viewL: VIEW.l, viewR: VIEW.r }
  : VERT
    ? { imgL: 0, imgR: 1920, viewL: VIEW.l, viewR: VIEW.r }
    : { imgL: 0, imgR: 1920, viewL: 0, viewR: 1920 };
export const SAFE = VERT
  ? { l: 960 - VIEW_HALF + 18, r: 960 + VIEW_HALF - 18, t: Math.round(90 / STAGE_K), b: Math.round((OUT_H - 250) / STAGE_K) }
  : { l: 30, r: 1890, t: 30, b: 1050 };
export const TAG_AT = VERT
  ? {
      tl: [960, Math.round(230 / STAGE_K)],
      tr: [960, Math.round(230 / STAGE_K)],
      ta: [840, Math.round(230 / STAGE_K)],
      tb: [1080, Math.round(230 / STAGE_K)],
      ma: [840, Math.round(340 / STAGE_K)],
      mb: [1080, Math.round(340 / STAGE_K)],
      bl: [960, Math.round((OUT_H - 320) / STAGE_K)],
    }
  : { tl: [220, 92], tr: [1700, 92] };
export const VERT_S = ASPECT === "9:16" ? 1.4 : ASPECT === "4:5" ? 1.25 : 1.15;
