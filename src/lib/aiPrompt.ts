import { MOTION_EDITORIAL as E } from "../constants/aiEditorial.js";
import { MOTION_PROMPT as C } from "../constants/aiPrompt.js";
import { RUNTIME_TEXT as RT_SHARED } from "../constants/runtime/shared.js";

export const motionPromptEditorialContext = (artifact: string, context: string): string => (C.SELF_CONTAINED_ARTIFACTS.includes(artifact) ? "" : E.CONTEXT(context));

export const motionPromptBudget = (artifact: string = "", provider: string = "", model: string = ""): number => Math.max(C.MIN_TRANSPORT_CHARS, Math.min(C.ROUTE_BUDGETS[provider] || C.TARGET_CHARS, C.MODEL_BUDGETS[provider + RT_SHARED.SYMBOL_E7AC07 + model] || Number.POSITIVE_INFINITY, C.ARTIFACT_BUDGETS[artifact] || Number.POSITIVE_INFINITY));

export const motionPromptMeasurement = (payload: string, full: string, contextChars = 0, images = 0, budget: number = C.TARGET_CHARS, singleMessage = false) => ({
  payloadChars: payload.length,
  wrapperChars: Math.max(0, full.length - payload.length - contextChars),
  contextChars,
  finalChars: full.length,
  images,
  budget,
  overflow: full.length > budget,
  action: !singleMessage && full.length > budget ? C.ACTION.TRANSPORT : C.ACTION.DIRECT,
});
