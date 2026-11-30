

export const MOTION_VIDEO_CONSTANTS = {
  EXT_MP4: ".mp4",
  MAX_LOG_LINES: 400,
  JOB_TTL_MS: 60 * 60 * 1000,
} as const;

export const MOTION_STORY_CONFIG = {
  PROJECT_ID_PREFIX: "motion-story-",
  ARTIFACT_ANALYSIS: "motion-story-analysis",
  ARTIFACT_CHAPTER: "motion-story-chapter",
  BIBLE_KEY: (generation: number, key: string): string => `${generation}|${key}`,
  BIBLE_WRAP: (bible: string): string => `${bible}\n`,
  ROOM_TIMEOUT_MS: 6 * 60 * 1000,
  ROOM_LONG_TIMEOUT_MS: 12 * 60 * 1000,
  ROOM_SHORT_TIMEOUT_MS: 3 * 60 * 1000,
  ROOM_SHORT_ARTIFACTS: ["motion-audio-casting", "motion-story-seo"] as string[],
  ROOM_SKIPPED_LOG: (provider: string): string => `Bỏ qua ${provider} (đang tạm khóa vì lỗi) – dùng AI dự phòng kế tiếp.`,
  CANNED_REFUSAL_RE: /(I can'?t help|I'?m (not able|unable) to help|I can'?t assist|I'?m (just )?a language model|tôi không được (?:thiết kế|lập trình) để|tôi không thể (giúp|hỗ trợ|thực hiện)|mình không thể (giúp|hỗ trợ)|tôi chỉ là một mô hình ngôn ngữ)/i,
  CANNED_REFUSAL_LOG: (provider: string, artifact: string, chars: number): string => `AI ${provider} trả lời từ chối mẫu cho bước ${artifact} (prompt ${chars} ký tự) – thường do prompt quá dài hoặc bị bộ lọc chặn.`,
  WORKER_IDS: ["motion-primary", "motion-second", "motion-third", "motion-fourth"],
  PLAN_WORKER_IDS: ["motion-plan", "motion-plan-2"],
  LIGHT_WORKER_IDS: ["motion-light", "motion-light-2"],
  ROOM_GROUPS: { SCENE: "scene", CONTENT: "content", PLAN: "plan", LIGHT: "light" },
  ROOM_IDLE_CLOSE_MS: 90_000,
  PLAN_ROOM_IDLE_CLOSE_MS: 180_000,
  ROOM_IDLE_KEY: (projectId: string, workerId: string): string => `${projectId}:${workerId}`,
  ROOM_IDLE_CLOSED: (tab: string): string => `Đã đóng ${tab} vì đang rảnh để giải phóng bộ nhớ Chrome; tab sẽ tự mở lại khi có việc mới.`,
  SCENE_WORKER_IDS: ["motion-scene-first", "motion-scene-second", "motion-scene-third"],
  ROOM_UI_ERROR_RE: /locator\.(fill|click|press|type|focus)|Timeout \d+ms exceeded|chat_planning_composer_content_mismatch|chat_planning_send_button_not_ready|chat_planning_submission_not_confirmed/,
  ROOM_REFUSAL_LOG: (provider: string): string => `${provider} từ chối yêu cầu; phản hồi này không phải kết quả hợp lệ.`,
  ROOM_BLOCKED_RE: /security_verification|cloudflare|chờ một chút|just a moment|not_ready_or_login|chưa hoàn tất đăng nhập|login_required|đăng nhập/i,
  ROOM_SWITCH: { "claude-chat": { provider: "chatgpt-ui", model: "chatgpt-auto" } } as Record<string, { provider: string; model: string }>,
  LIMIT_SWITCH: {
    "gemini-chat": { provider: "chatgpt-ui", model: "chatgpt-auto" },
    "chatgpt-ui": { provider: "gemini-chat", model: "gemini-flash" },
    "deepseek-chat": { provider: "gemini-chat", model: "gemini-flash" },
    "grok-chat": { provider: "gemini-chat", model: "gemini-flash" },
    "meta-ai": { provider: "gemini-chat", model: "gemini-flash" },
    "claude-chat": { provider: "gemini-chat", model: "gemini-flash" },
  } as Record<string, { provider: string; model: string }>,
  PROVIDER_PARALLEL: { "gemini-chat": 4, "chatgpt-ui": 4, "meta-ai": 4, "claude-chat": 1 } as Record<string, number>,
  ROOM_UNAVAILABLE_BLOCK_MS: 10 * 60 * 1000,
  ROOM_UNAVAILABLE_LOG: (from: string, to: string): string => `Phòng chat ${from} không hiện ô nhập (có thể bị chặn tạm, chưa đăng nhập hoặc hết lượt) – tạm chuyển sang ${to} trong 10 phút`,
  ROOM_LIMIT_PATTERN: /you(?:'|’)?ve (?:reached|hit).{0,40}limit|usage (?:limit|cap)|message limit|out of (?:free )?messages|too many (?:messages|requests)|rate limit|limit (?:resets|will reset)|đã (?:đạt|hết).{0,30}giới hạn|hết lượt|(?:đã )?(?:dùng )?hết (?:tin nhắn|lượt nhắn)|ran out of messages/i,
  ROOM_SWITCH_LOG: (from: string, to: string): string => `Phòng chat ${from} lỗi – gửi lại yêu cầu này bằng ${to}…`,
  BUSY_ALLOW_ATTR: "data-busy-allow",
  ROOM_LIMIT_LOG: (from: string, to: string): string => `${from} đã hết lượt – các yêu cầu còn lại trong phiên chuyển thẳng sang ${to}`,
  API_PROVIDER: "api",
  REQUEST_COUNT_LOG: (counts: Record<string, number>): string =>
    `Số yêu cầu AI đã khởi chạy (gồm các bước nội dung/hình/chuyển động, chưa tính retry nội bộ): ${Object.entries(counts)
      .map(([provider, count]) => `${provider} ${count}`)
      .join(", ")}`,
  ROOM_FALLBACK_LOG: (provider: string): string => `Phòng chat ${provider} đang bị chặn (xác minh Cloudflare/đăng nhập) – chuyển sang Gemini để chạy tiếp…`,
} as const;
