

export const MOTION_PROMPT = {
  TARGET_CHARS: 16000,
  ROUTE_BUDGETS: { "gemini-chat": 48000, "deepseek-chat": 48000, "chatgpt-ui": 32000, "claude-chat": 24000, "grok-chat": 24000, "meta-ai": 7000 } as Record<string, number>,
  MODEL_BUDGETS: {} as Record<string, number>,
  ARTIFACT_BUDGETS: {} as Record<string, number>,
  SELF_CONTAINED_ARTIFACTS: ["motion-html-scene", "motion-html-plan", "motion-story-chapter", "motion-story-edit", "motion_remotion_scene", "motion_remotion_composition", "motion-html-thumbnail", "motion_remotion_sheet", "motion_remotion_motion"] as readonly string[],
  MIN_TRANSPORT_CHARS: 6000,
  ACTION: { DIRECT: "direct", TRANSPORT: "transport_with_receipt" },
  OVERFLOW: (artifact: string, chars: number, budget: number): string => `Prompt ${artifact} còn ${chars} ký tự sau chia nhiệm vụ (ngân sách ${budget}); dùng đường gửi ngữ cảnh có xác nhận, không tự nâng ngân sách hoặc cắt dữ kiện.`,
  SEPARATOR: "\n",
  DIAGNOSTIC_FILE: "motion-prompt-budget.jsonl",
  LOG: (artifact: string, chars: number, images: number): string => `Prompt ${artifact}: ${chars.toLocaleString("vi-VN")} ký tự${images ? `, ${images} ảnh` : ""}.`,
} as const;
