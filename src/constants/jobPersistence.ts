

export const MOTION_PRODUCTION = {
  LOG_FOLDER: "logs",
  LOG_EXT: ".jsonl",
  LOG_PAGE_SIZE: 400,
  LOG_INVALID: "Lịch sử log không hợp lệ; giữ file để kiểm tra phục hồi.",
  CONTRACT_EXHAUSTED: "motionContentRepairExhausted",
  CONTRACT_ROUTE_EXHAUSTED: "motionContentRouteExhausted",
  INVALID_RUN: "Lượt sản xuất không hợp lệ hoặc cấu hình không còn khớp. Giữ lượt cũ và tạo lượt mới với cấu hình đã thay đổi.",
  SNAPSHOT_INVALID: "Bản lưu lượt sản xuất không khớp cấu hình gốc. Tiến độ và log được giữ để phục hồi; không ghi đè hoặc tự chạy lại lượt này.",
  STAGES: { PREFLIGHT: "Kiểm điều kiện tạo video", ANALYZE: "Phân tích nội dung", SCRIPT: "Viết kịch bản", SCENES: "Dựng cảnh minh họa", VOICE: "Tạo giọng", COMPILE: "Chốt hình và tiếng", RENDER: "Xuất và kiểm MP4", SEO: "Tạo SEO", DONE: "Video đã hoàn thành" },
  SNAPSHOT_FOLDER: "story-jobs",
  ATOMIC_RETRY_CODES: ["EPERM", "EACCES", "EBUSY"] as readonly string[],
  ATOMIC_RETRY_DELAYS: [10, 20, 40, 80, 160, 320, 640, 1000, 1500, 2000] as readonly number[],
  SNAPSHOT_VERSION: 1,
  SNAPSHOT_DELAY: 500,
  ID_RE: /^[a-zA-Z0-9_-]{1,128}$/,
  EXT: ".json",
  ENCODING: "utf8",
  INTERRUPTED: "Backend đã bị ngắt. Tiến độ và log đã được khôi phục; bấm viết tiếp chương còn thiếu hoặc dựng tiếp để tiếp tục từ phần đã lưu.",
  RECOVERED: "Đã khôi phục tiến độ đã lưu; tác vụ không tự chạy lại sau khi backend khởi động lại.",
  SAVE_FAILED: "Không lưu được điểm phục hồi Video Motion",
} as const;
