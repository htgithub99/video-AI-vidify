import { AiPlanningChatModel } from "../types.js";
export const GEMINI_MODEL_UI = {
  POLL_MS: 100,
  LEVEL_FLAGS: "iu",
  READY_POLLS: 3,
  COLLAPSED_COMPOSER_SELECTOR: "rich-textarea.simplified-input",
  PRIMARY_MODEL_SELECTOR: 'button[data-test-id="bard-mode-menu-button"], button[data-testid="bard-mode-menu-button"], button[aria-label^="Mở công cụ chọn chế độ"], button[aria-label^="Open mode picker" i], bard-mode-switcher button, button.input-area-switch, button[data-test-id="model-picker-button"], button[aria-label^="Open model picker" i], button[aria-label^="Mở công cụ chọn mô hình"]',
  ARIA_LABEL: "aria-label",
  EDITABLE_INPUT_SELECTOR: "textarea, input, [contenteditable]:not(.ql-clipboard)",
  PRIMARY_INPUT_SELECTOR: '[data-test-id="prompt-input"][contenteditable="true"], [data-testid="prompt-input"][contenteditable="true"], rich-textarea [contenteditable]:not(.ql-clipboard), rich-textarea textarea, rich-textarea input',
  FOCUS_ATTEMPTS: 3,
  FOCUS_RETRY_MS: 1000,
  FOCUS_TIMEOUT_MS: 1000,
  READINESS_KEYS: { inputVisible: "selectionInputVisible", inputEditable: "selectionInputEditable", modelVisible: "selectionModelVisible", modelEnabled: "selectionModelEnabled", modelLabel: "selectionModelLabel", stablePolls: "selectionStablePolls", focusAttempts: "selectionFocusAttempts", elapsedMs: "selectionElapsedMs", pageClosed: "selectionPageClosed", menu: "selectionMenu" },
  MENU_SNAPSHOT_SELECTOR: '[role="menuitem"], [role="menuitemradio"], [role="option"], [role="menu"] button',
  MENU_SNAPSHOT_SEP: " | ",
  MENU_SNAPSHOT_MAX: 40,
  MENU_OVERLAY_SELECTOR: ".cdk-overlay-container",
  SELECTION_ATTEMPTS: 2,
  PHASE: { READY: "page_ready", BASE: "base_model", BASE_VERIFY: "base_model_verify", LEVEL: "thinking_level", LEVEL_VERIFY: "thinking_level_verify" },
  ESCAPE: "Escape",
  MENU: "menu",
  HIDDEN: "hidden",
  MENU_ITEM_RADIO: "menuitemradio",
  REOPEN_MS: 2500,
  OPEN_MENU_SELECTOR: '[role="menu"], [role="listbox"], [data-test-id="gem-mode-menu"], gem-menu, .mat-mdc-menu-panel',
  CLOSE_TRIES: 3,
  CLOSE_SETTLE_MS: 250,
  OUTSIDE_X: 0.97,
  OUTSIDE_Y: 0.5,
  MENU_ITEM: "menuitem",
  OPTION: "option",
  BUTTON: "button",
  ARIA_DISABLED: "aria-disabled",
  ARIA_CHECKED: "aria-checked",
  ARIA_SELECTED: "aria-selected",
  DATA_STATE: "data-state",
  DATA_ACTIVE: "data-active",
  TRUE: "true",
  CHECKED: "checked",
  CHECK_ICON_SELECTOR: 'input:checked, [data-mat-icon-name="check"], [fonticon="check"], mat-icon',
  CHECK_MARKER_SELECTOR: 'input:checked, [data-mat-icon-name="check"], [fonticon="check"]',
  CHECK_TEXT_PATTERN: /^(?:check|done|✓|✔)$/i,
  PICKER_HINT: /flash|pro|helium|hydrogen|neon|argon|carbon|tự động|auto|fast|thinking|tư duy|nhanh|mode|model/i,
  PICKER_TEXT: /^(?:Gemini\s*)?(?:\d+(?:\.\d+)?\s*)?(?:Helium|Hydrogen|Neon|Carbon|Flash(?:-Lite)?|Pro|Argon|Tự động|Auto)(?:\s|$|[·,⌄▾])/i,
  MODEL_BUTTON_SELECTOR: ':is(button, [role="button"]):not([role^="menuitem"], [role="option"], [role="menu"] *, [role="listbox"] *, gem-menu *, .mat-mdc-menu-panel *, model-response *, user-query *)',
} as const;
export const GEMINI_THINKING_LEVEL_OPTIONS = [
  { value: "low", label: "Thấp", labelEn: "Low", pattern: /^(?:(?:Đã chọn|Selected|✓|✔|check)\s*)?(?:Thấp|Low)(?:\s|$)/i, current: /(?:^|[\s,])(?:Thấp|Low)(?:[\s,.]|$)/i },
  { value: "medium", label: "Trung bình", labelEn: "Medium", pattern: /^(?:(?:Đã chọn|Selected|✓|✔|check)\s*)?(?:Trung bình|Medium)(?:\s|$)/i, current: /(?:^|[\s,])(?:Trung bình|Medium)(?:[\s,.]|$)/i },
  { value: "high", label: "Cao", labelEn: "High", pattern: /^(?:(?:Đã chọn|Selected|✓|✔|check)\s*)?(?:Cao|High)(?:\s|$)/i, current: /(?:^|[\s,])(?:Cao|High)(?:[\s,.]|$)/i },
] as const;
export type GeminiThinkingLevel = (typeof GEMINI_THINKING_LEVEL_OPTIONS)[number]["value"];
export const GEMINI_MODEL_ENCODING = {
  SEPARATOR: "::",
  UNAVAILABLE_CODE: "gemini_thinking_unavailable",
  UNAVAILABLE: (model: string) => `gemini_thinking_unavailable: Không thể áp dụng mô hình và cấp độ tư duy Gemini đã chọn (${model}).`,
  UI_NOT_READY_CODE: "gemini_model_ui_not_ready",
  UI_NOT_READY: (phase: string) => `gemini_model_ui_not_ready: Giao diện Gemini chưa sẵn sàng hoặc chưa xác nhận được lựa chọn (${phase}).`,
  DIAGNOSTICS: "geminiSelection",
  DIAGNOSTIC_PHASE: "selectionPhase",
  READINESS: "readiness",
} as const;
export const GEMINI_CHAT_BASE_MODEL_OPTIONS = [
  { value: AiPlanningChatModel.GeminiAuto, label: "Tự động", labelEn: "Auto" },
  { value: AiPlanningChatModel.GeminiFlash, label: "Helium · Trợ giúp hằng ngày", labelEn: "Helium · Everyday help" },
  { value: AiPlanningChatModel.GeminiNeon, label: "Neon · Phân tích sâu hơn", labelEn: "Neon · Deeper analysis" },
  { value: AiPlanningChatModel.GeminiPro, label: "Carbon · Lập trình và xử lý công việc phức tạp", labelEn: "Carbon · Complex work" },
] as const;
const GEMINI_RETIRED: Partial<Record<string, AiPlanningChatModel>> = { [AiPlanningChatModel.GeminiFlashLite]: AiPlanningChatModel.GeminiFlash, [AiPlanningChatModel.GeminiArgon]: AiPlanningChatModel.GeminiNeon, [AiPlanningChatModel.GeminiThinking]: AiPlanningChatModel.GeminiPro, [AiPlanningChatModel.GeminiDeepThink]: AiPlanningChatModel.GeminiPro };
export const parseGeminiChatModel = (value: unknown) => {
  if (typeof value !== "string") return undefined;
  const [raw, level, ...extra] = value.split(GEMINI_MODEL_ENCODING.SEPARATOR);
  const id = GEMINI_RETIRED[raw] || raw;
  const spec = GEMINI_CHAT_BASE_MODEL_OPTIONS.find((option) => option.value === id);
  const legacy = id === AiPlanningChatModel.GeminiAuto;
  if (!spec || extra.length || (level !== undefined && (legacy || !GEMINI_THINKING_LEVEL_OPTIONS.some((option) => option.value === level)))) return undefined;
  return { model: spec.value, level: level as GeminiThinkingLevel | undefined, legacy };
};
export const encodeGeminiChatModel = (model: AiPlanningChatModel, level?: GeminiThinkingLevel): AiPlanningChatModel => {
  const selection = parseGeminiChatModel(model);
  if (!selection) return model;
  return level && !selection.legacy && GEMINI_THINKING_LEVEL_OPTIONS.some((option) => option.value === level) ? (`${selection.model}${GEMINI_MODEL_ENCODING.SEPARATOR}${level}` as AiPlanningChatModel) : selection.model;
};
export const GEMINI_CHAT_MODEL_OPTIONS = GEMINI_CHAT_BASE_MODEL_OPTIONS.flatMap((option) => [
  option,
  ...(option.value === AiPlanningChatModel.GeminiAuto
    ? []
    : GEMINI_THINKING_LEVEL_OPTIONS.map((level) => ({
        value: encodeGeminiChatModel(option.value, level.value),
        label: `${option.label} · ${level.label}`,
        labelEn: `${option.labelEn} · ${level.labelEn}`,
      }))),
]);
