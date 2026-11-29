import type { MotionKitSkin } from "./types.js";
import { MOTION_KIT_THINGS_DRAW } from "./draw.js";
export const HORROR_SKIN: MotionKitSkin = {
  id: "horror",
  params: { waterLook: { day: "#76858a", night: "#3a454a", ripple: "faint" }, ol: "#1c1a18", skin: "#cdc6be", skinShade: "#b4ada4", mitten: "#cdc6be", hip: 0.5, top: 1.36, hem: 0.05, head: 2.22, shX: 0.4, shY: 1.06, upper: 0.46, fore: 0.42, thigh: 0.2, shin: 0.2, foot: 0.1, arm: 0.19, leg: 0.24, hipX: 0.24, hand: 0.13, lw: 0.07, pants: 0, boots: "#23201d", top0: "#5c4a3a", folk: true },
  draw: MOTION_KIT_THINGS_DRAW,
};
