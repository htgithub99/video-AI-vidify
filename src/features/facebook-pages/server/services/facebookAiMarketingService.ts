import fs from "fs";
import path from "path";
import { FB_STRATEGY_CONSTANTS, FB_VIA_ERRORS, FB_VIA_SCAN, FB_VIA_STORE, FB_VIA_UI } from "../../../../constants/facebookVia.js";
import { parseJson, stringifyJson } from "../../../../lib/jsonStringify.js";
import { generateContentWithRetry } from "../../../../server/services/geminiService.js";
import { AiTaskCapability } from "../../../../server/services/taskRouterService.js";
import type {
  FacebookAiImageSourceMode,
  FacebookAiMarketingPlan,
  FacebookAiMarketingSlotPlan,
  FacebookPage,
  FacebookPost,
  FacebookPostRoleCategory,
  FacebookWebWritingRules,
} from "../../../../types/facebookVia";
import {
  analyzeFacebookPageStrategy,
  buildSingleAiSlotBriefMarkdown,
  classifyFacebookPostWeapon,
  hasTrackedPostMetrics,
  resolveWeaponRoleCategory,
  summarizeDailySlotsMix,
  type FacebookPageStrategyReport,
} from "../../lib/facebookPageStrategyEngine.js";
import { performAtomicDiskWrite } from "./facebookViaStore.js";

const VALID_IMAGE_MODES = new Set<FacebookAiImageSourceMode>(["REAL_HD", "AI_GENERATED", "FB_NATIVE_COLOR"]);

const ENGAGEMENT_ROTATION_ORDER: ReadonlyArray<{ code: string; title: string; mode: FacebookAiImageSourceMode }> = [
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_W1,
    title: "AI Nhân vật cầm tấm bảng hỏi trực tiếp (Holding Sign)",
    mode: "AI_GENERATED",
  },
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_W2,
    title: "Ghép 3 ảnh thật HD sạch 0 chữ (1 lớn trái + 2 nhỏ phải)",
    mode: "REAL_HD",
  },
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_W3,
    title: "AI Chân dung điện ảnh điểm danh fan trung thành (Loyalty Check-In)",
    mode: "AI_GENERATED",
  },
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_W5,
    title: "Ảnh thật 4:5 Tin nóng tranh luận / Thẻ BE HONEST / Lưới 3×3 A–I",
    mode: "REAL_HD",
  },
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_W4,
    title: "Status Nền Màu Gốc Facebook (Native Text ≤ 115 ký tự)",
    mode: "FB_NATIVE_COLOR",
  },
];

const ENGAGEMENT_WEAPON_SET = new Set<string>(ENGAGEMENT_ROTATION_ORDER.map((item) => item.code));

const IMAGE_MODE_BY_WEAPON: Record<string, FacebookAiImageSourceMode> = {
  [FB_STRATEGY_CONSTANTS.WEAPON_W1]: "AI_GENERATED",
  [FB_STRATEGY_CONSTANTS.WEAPON_W3]: "AI_GENERATED",
  [FB_STRATEGY_CONSTANTS.WEAPON_W2]: "REAL_HD",
  [FB_STRATEGY_CONSTANTS.WEAPON_W5]: "REAL_HD",
  [FB_STRATEGY_CONSTANTS.WEAPON_W4]: "FB_NATIVE_COLOR",
  [FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK]: "REAL_HD",
  [FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK]: "REAL_HD",
};

const DEFAULT_TITLE_BY_WEAPON: Record<string, string> = {
  [FB_STRATEGY_CONSTANTS.WEAPON_W1]: "AI Nhân vật cầm tấm bảng hỏi trực tiếp (Holding Sign)",
  [FB_STRATEGY_CONSTANTS.WEAPON_W2]: "Ghép 3 ảnh thật HD sạch 0 chữ (1 lớn trái + 2 nhỏ phải)",
  [FB_STRATEGY_CONSTANTS.WEAPON_W3]: "AI Chân dung điện ảnh điểm danh fan trung thành (Loyalty Check-In)",
  [FB_STRATEGY_CONSTANTS.WEAPON_W4]: "Status Nền Màu Gốc Facebook (Native Text ≤ 115 ký tự)",
  [FB_STRATEGY_CONSTANTS.WEAPON_W5]: "Ảnh thật 4:5 Tin nóng tranh luận / Thẻ BE HONEST / Lưới 3×3 A–I",
  [FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK]: "Bài Post kể chuyện trọn vẹn 0-Link",
  [FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK]: "Bài Post kể chuyện + gắn Link Blog ở Comment #1",
};

const IMAGE_MODE_VI_LABEL: Record<FacebookAiImageSourceMode, string> = {
  REAL_HD: "100% ẢNH THẬT HD (Cấm dùng AI, 0 watermark)",
  AI_GENERATED: "ẢNH AI 4:5 (Đổi trang phục/bối cảnh mới · Font Candara Bold Sentence Case · Cấm Impact/hộp viền)",
  FB_NATIVE_COLOR: "PHÔNG NỀN MÀU GỐC FACEBOOK (0% tải file ảnh .png, ≤ 115 ký tự)",
};

const extractJsonObjectFromText = (rawText: string): Record<string, unknown> | null => {
  const trimmed = String(rawText || "").trim();
  if (!trimmed) return null;
  const direct = parseJson<Record<string, unknown>>(trimmed);
  if (direct && typeof direct === "object" && !Array.isArray(direct)) return direct;
  const fencedHit = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fencedHit?.[1]) {
    const fromFence = parseJson<Record<string, unknown>>(fencedHit[1].trim());
    if (fromFence && typeof fromFence === "object" && !Array.isArray(fromFence)) return fromFence;
  }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    const sliced = parseJson<Record<string, unknown>>(trimmed.slice(firstBrace, lastBrace + 1));
    if (sliced && typeof sliced === "object" && !Array.isArray(sliced)) return sliced;
  }
  return null;
};

const cleanStr = (val: unknown, fallback = ""): string => {
  const s = typeof val === "string" ? val.trim() : "";
  return s || fallback;
};

const cleanStrList = (val: unknown, fallback: readonly string[]): string[] => {
  if (!Array.isArray(val)) return [...fallback];
  const items = val.map((item) => cleanStr(item)).filter(Boolean);
  return items.length > 0 ? items.slice(0, 6) : [...fallback];
};

export { buildSingleAiSlotBriefMarkdown };

export function buildAiMarketingProductionBriefMarkdown(
  page: FacebookPage,
  report: FacebookPageStrategyReport,
  plan: Omit<FacebookAiMarketingPlan, "productionBriefMarkdown">,
  webWritingRules?: FacebookWebWritingRules | null,
): string {
  const talkingNote =
    plan.talkingAboutSnapshot > 0
      ? ` · **Đang nói về trang (Talking About):** ${plan.talkingAboutSnapshot.toLocaleString("en-US")}`
      : "";
  const mixSummary = plan.dailyMixSummary || summarizeDailySlotsMix(plan.slots).label;
  const lines: string[] = [
    `# KẾ HOẠCH MARKETING & LỆNH SẢN XUẤT 3 BÀI NGÀY TIẾP THEO — ${page.name}`,
    `> Chuẩn Skill Vận Hành 35 Page (1-Day Fresh Rule · Cuốn chiếu đúng 3 bài cho 1 ngày duy nhất · 0% Reel)`,
    "",
    "## 1. Bối Cảnh Kênh & Chẩn Đoán Từ Giám Đốc Marketing AI",
    `- **Tên Page:** ${page.name}${page.username ? ` (@${page.username})` : ""} · **Ngách/Chủ đề:** ${report.subjectLabel}`,
    `- **Người theo dõi:** ${plan.followersSnapshot.toLocaleString("en-US")}${talkingNote}`,
    `- **Số bài đã đo số liệu:** ${plan.basedOnTrackedPosts} bài · **TB lượt thích:** ${report.avgReactions.toLocaleString("en-US")}/bài (Đỉnh nhất: ${report.maxReactions.toLocaleString("en-US")} thích) · **Bài ≥ 500 thích (7 ngày gần nhất):** ${report.breakoutPostsCount} bài`,
    `- **Cơ cấu 3 bài ngày tiếp theo (Quyết định từ số liệu):** **${mixSummary}**`,
    ...(plan.dailyMixRationale ? [`- **Lý do chọn cơ cấu ${mixSummary}:** ${plan.dailyMixRationale}`] : []),
    `- **Chẩn đoán tổng thể:** ${plan.executiveDiagnosis}`,
    `- **Quyết định gắn Link Web ngày mai:** ${plan.linkStrategyDecision}`,
    ...(plan.freeTrafficHijackTip ? [`- **Khai thác bài 0-Link đang nổ (Hứng Traffic miễn phí):** ${plan.freeTrafficHijackTip}`] : []),
    "",
    "### Công thức & chủ đề đang thắng trên Page",
    ...plan.winningPatterns.map((item) => `- ${item}`),
    "",
    "### Điểm cần tránh / điều chỉnh từ các bài trước",
    ...plan.weaknessAndFixes.map((item) => `- ${item}`),
    "",
    "## 2. Chiến Lược Cơ Cấu & Thứ Tự Tung Bài Trong Ngày (Bài Nào Đăng Trước → Bài Nào Đăng Sau)",
    plan.orderStrategyRationale,
    "",
    "## 3. Lệnh Sản Xuất Chi Tiết 3 Bài Ngày Tiếp Theo (Giao AI Viết Bài Thực Thi 100%)",
    ...plan.slots.flatMap((slot) => {
      const cat = slot.postCategory ?? resolveWeaponRoleCategory(slot.weaponCode, slot.isLinkSlot);
      const catLabel = cat === "POST" ? "BÀI POST" : "BÀI TƯƠNG TÁC";
      return [
        `### BÀI #${slot.slotNumber} — ${slot.timeVn} VN (${slot.timeUtc}) · [${catLabel} · ${slot.postSequenceRole}]`,
        `- **Phân loại & Chế độ Link:** ${slot.isLinkSlot ? "BÀI POST MỞ LINK BLOG Ở COMMENT #1 (Cấm tuyệt đối viết 'link in comments' / 'read more below' / 👇👇👇 trên Caption)" : `${catLabel} 100% 0-LINK (Không tạo thư mục blog/, đặt blog.status = "none")`}`,
        `- **Vũ khí bắt buộc:** ${slot.weaponTitle} (\`${slot.weaponCode}\`)`,
        `- **Nguồn ảnh bắt buộc:** **${IMAGE_MODE_VI_LABEL[slot.imageSourceMode]}**`,
        `- **Chủ đề, Nhân vật & Góc thu hút (Hook):** ${slot.topicAndHookAngle}`,
        `- **Vì sao xếp ở vị trí Bài #${slot.slotNumber}:** ${slot.whyOrderAndTiming}`,
        `- **Chỉ đạo Hình ảnh chi tiết (4:5 · 1080×1350):** ${slot.visualDirection}`,
        `- **Chỉ đạo Caption & Câu mở đầu sát thủ:** ${slot.captionDirection}`,
        `- **Caption tiếng Anh mẫu gợi ý:**`,
        "```text",
        slot.sampleEnglishCaption,
        "```",
        `- **Chỉ đạo Comment #1 mở bát:** ${slot.firstCommentDirection}`,
        `- **Comment #1 mẫu:**`,
        "```text",
        slot.sampleFirstComment,
        "```",
        ...(slot.isLinkSlot && slot.blogTopicAndAngle
          ? [`- **Chỉ đạo Bài Blog Web đi kèm (700–950 từ, 4 ảnh thật 1280×720):** ${slot.blogTopicAndAngle}`]
          : []),
        "",
      ];
    }),
    "## 4. Ràng Buộc Kỹ Thuật Bắt Buộc Khi AI Xuất Bài Vào Thư Mục Page",
    "- Mỗi bài xuất đúng `content.txt` (2 khối `[CAPTION]` và `[COMMENT]`), `media.png` (`1080×1350`, riêng preview Status nền màu là `1080×1080`) và `post.json` chuẩn `schemaVersion: 1`.",
    "- Chỉ dùng Ảnh AI cho đúng 2 vũ khí `W1_HOLDING_SIGN` và `W3_LOYALTY_CHECKIN` (xoay vòng trang phục + bối cảnh + ánh sáng mới, font mềm `Candara Bold` Sentence Case, cấm `Impact` / hộp đen viền vàng). Toàn bộ vũ khí còn lại bắt buộc 100% Ảnh Thật HD sắc nét không watermark.",
    "- Không bịa tin giả — mọi con số, sự kiện, trích dẫn trong bài kể chuyện/tin nóng phải đúng sự thật 100%.",
    ...(webWritingRules?.rulesText
      ? [
          "",
          `## 5. ${webWritingRules.title || "Quy Cách Viết Bài Ở Web"} (Áp dụng nếu có bài mở Link Blog)`,
          webWritingRules.rulesText.trim(),
        ]
      : []),
  ];
  return `${lines.join("\n").trim()}\n`;
}

function buildPostTelemetrySummaryForPrompt(posts: readonly FacebookPost[]): string {
  const publishedOrTracked = [...posts]
    .filter((post) => post.status === FB_VIA_UI.STATUS_POSTED || hasTrackedPostMetrics(post.metrics))
    .sort((a, b) => b.order - a.order)
    .slice(0, 22);

  if (publishedOrTracked.length === 0) {
    return "Chưa có bài đã đăng nào có số liệu — hãy lập kế hoạch khởi động ngày mới chuẩn Skill 35 Page (100% 0-Link kéo nổ đề xuất lần đầu).";
  }

  return publishedOrTracked
    .map((post) => {
      const weapon = classifyFacebookPostWeapon(post);
      const ins = post.metrics.insights;
      const breakdownStr = ins?.reactionBreakdown
        ? Object.entries(ins.reactionBreakdown)
            .filter(([, v]) => Number(v) > 0)
            .map(([k, v]) => `${k}:${v}`)
            .join(", ")
        : "";
      const velocityParts = [
        ins?.ageHoursAtScan ? `tuổi_bài:${ins.ageHoursAtScan}h` : "",
        ins?.reactionsPerHour ? `tốc_độ:${ins.reactionsPerHour}_thích/h` : "",
        ins?.commentsPerHour ? `${ins.commentsPerHour}_cmt/h` : "",
        ins?.commentToReactionPct ? `tỷ_lệ_cmt/thích:${ins.commentToReactionPct}%` : "",
        ins?.fbPublishedAt ? `giờ_lên_FB_thật:${ins.fbPublishedAt}` : post.postedAt ? `giờ_đăng:${post.postedAt}` : "",
        ins?.fbAttachmentType ? `hiển_thị_FB:${ins.fbAttachmentType}` : "",
        ins?.impressions ? `impressions:${ins.impressions}` : "",
        ins?.engagedUsers ? `engaged_users:${ins.engagedUsers}` : "",
        ins?.negativeFeedback ? `negative_feedback:${ins.negativeFeedback}` : "",
      ]
        .filter(Boolean)
        .join(" | ");
      const sampleCmts = ins?.sampleComments?.length ? `\n  Comment thật của fan Mỹ: "${ins.sampleComments.slice(0, 3).join('" ; "')}"` : "";
      const cleanCaption = post.caption.replace(/\s+/g, " ").trim().slice(0, 240);
      return [
        `- Bài #${String(post.order).padStart(3, "0")} [${weapon}] | Thích: ${post.metrics.reactions} | Bình luận: ${post.metrics.comments} | Chia sẻ: ${post.metrics.shares}${post.metrics.reach > 0 ? ` | Reach: ${post.metrics.reach}` : ""}${post.metrics.linkClicks > 0 ? ` | Click_link: ${post.metrics.linkClicks}` : ""}${breakdownStr ? ` | Phân_rã_cảm_xúc(${breakdownStr})` : ""}`,
        velocityParts ? `  Chỉ số sâu: ${velocityParts}` : "",
        `  Caption: "${cleanCaption}"`,
        post.notes ? `  Ghi chú: "${post.notes.slice(0, 140)}"` : "",
        sampleCmts,
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n");
}

function buildCategoryPerformanceComparison(posts: readonly FacebookPost[]): string {
  const tracked = posts.filter((p) => hasTrackedPostMetrics(p.metrics));
  if (tracked.length === 0) {
    return "- Chưa có số liệu so sánh nhóm bài (Page chưa quét số liệu bài đã đăng).";
  }
  const engageGroup = tracked.filter((p) => ENGAGEMENT_WEAPON_SET.has(classifyFacebookPostWeapon(p)));
  const storyZeroGroup = tracked.filter((p) => classifyFacebookPostWeapon(p) === FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK);
  const blogLinkGroup = tracked.filter((p) => classifyFacebookPostWeapon(p) === FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK);

  const fmtGroup = (label: string, items: readonly FacebookPost[]): string => {
    if (items.length === 0) return `- ${label}: 0 bài đã đo`;
    const avgLike = Math.round(items.reduce((s, p) => s + p.metrics.reactions, 0) / items.length);
    const maxLike = items.reduce((m, p) => Math.max(m, p.metrics.reactions), 0);
    const avgCmt = Math.round(items.reduce((s, p) => s + p.metrics.comments, 0) / items.length);
    return `- ${label}: ${items.length} bài | TB ${avgLike} thích (Đỉnh ${maxLike} thích) | TB ${avgCmt} bình luận`;
  };

  return [
    fmtGroup("Nhóm BÀI TƯƠNG TÁC (0-Link W1..W5)", engageGroup),
    fmtGroup("Nhóm BÀI POST KỂ CHUYỆN 0-Link (STORY_0LINK)", storyZeroGroup),
    fmtGroup("Nhóm BÀI POST GẮN LINK BLOG (BLOG_LINK_POST)", blogLinkGroup),
  ].join("\n");
}

function resolveLinkDomainHint(page: FacebookPage, posts: readonly FacebookPost[]): string {
  const latestShortLink = posts
    .map((p) => p.blogUrl.trim() || (/https?:\/\/\S+/i.exec(p.comment)?.[0] ?? ""))
    .find((u) => /feji\.in/i.test(u));
  if (latestShortLink) {
    return `${latestShortLink.replace(/\/[^/]*$/, "")}/<slug>`;
  }
  if (page.websiteUrl) {
    return `${page.websiteUrl.replace(/\/+$/, "")}/<slug>`;
  }
  return "https://feji.in/<slug>";
}

function buildAiMarketingDirectorPrompt(
  page: FacebookPage,
  posts: readonly FacebookPost[],
  report: FacebookPageStrategyReport,
  webWritingRules?: FacebookWebWritingRules | null,
): string {
  const isLinkUnlocked = report.linkReadiness === FB_STRATEGY_CONSTANTS.READINESS_READY && !report.isReachStalledCooldown;
  const linkDomainHint = resolveLinkDomainHint(page, posts);
  const postedHistoryText = buildPostTelemetrySummaryForPrompt(posts);
  const categoryComparisonText = buildCategoryPerformanceComparison(posts);

  return [
    "Bạn là GIÁM ĐỐC MARKETING & TRƯỞNG BỘ PHẬN NỘI DUNG FANPAGE FACEBOOK THỊ TRƯỜNG MỸ chuyên nghiệp, nắm vững bí quyết thực chiến từ 35 Fanpage thành công (1.358 bài đầu đời).",
    "Nhiệm vụ của bạn: Phân tích sâu toàn bộ dữ liệu tương tác & chỉ số ngầm từ các bài ĐÃ ĐĂNG của Page dưới đây, tự quyết định CƠ CẤU TỶ LỆ 3 BÀI TỐI ƯU NHẤT (không cố định cứng nhắc 2 tương tác + 1 post!) và lập KẾ HOẠCH SẢN XUẤT 3 BÀI MỚI CHO NGÀY TIẾP THEO (không quan tâm bài nháp tương lai nào đang tồn tại).",
    "",
    "=== 1. HỒ SƠ FANPAGE & SO SÁNH HIỆU QUẢ CÁC NHÓM BÀI ===",
    `- Tên Page: ${page.name}${page.username ? ` (@${page.username})` : ""}`,
    `- Danh mục: ${page.category || "Fanpage Mỹ"} | Ngách/Chủ đề trọng tâm: ${report.subjectLabel}`,
    `- Bio Page: ${page.bio || "(chưa có)"}`,
    `- Website / Domain rút gọn: ${linkDomainHint}`,
    `- Số người theo dõi (Followers): ${page.followersCount.toLocaleString("en-US")}${page.followersDelta ? ` (Biến động gần nhất: ${page.followersDelta > 0 ? `+${page.followersDelta}` : page.followersDelta})` : ""}`,
    `- Số người đang nói về trang (Talking About This - độ nóng đề xuất 7 ngày của FB): ${(page.talkingAboutCount ?? 0).toLocaleString("en-US")}`,
    `- Thống kê bài đã đo: ${report.trackedPostsCount}/${report.postedCount} bài đã đăng | TB lượt thích: ${report.avgReactions}/bài | Cao nhất: ${report.maxReactions} thích | TB bình luận: ${report.avgComments}/bài | TB chia sẻ: ${report.avgShares}/bài`,
    `- Số bài đạt ≥ 500 thích tích lũy trong 7 ngày gần nhất: ${report.breakoutPostsCount} bài (Tổng lịch sử: ${report.allTimeBreakoutPostsCount} bài) | Đang bị chững Reach < 100 thích 2 ngày liền: ${report.isReachStalledCooldown ? "CÓ (BẮT BUỘC NGẮT LINK HỒI REACH)" : "KHÔNG"}`,
    `- Quyền gắn Link Web ngày mai: ${isLinkUnlocked ? "ĐÃ ĐỦ CHUẨN MỞ KHÓA LINK WEB -> Bạn được toàn quyền quyết định gắn Link Blog ở Comment #1 cho 0, 1, 2 hoặc cả 3 bài tùy sức khỏe Reach & tương tác thực tế của Page!" : "CHƯA MỞ LINK WEB (GIỮ 100% 0-LINK CẢ 3 BÀI; mọi Bài Post phải dùng STORY_0LINK thay vì gắn Link để bảo vệ Page không bị bóp Reach sớm)"}`,
    "So sánh trực tiếp hiệu quả giữa Bài Tương Tác vs Bài Post trên Page này:",
    categoryComparisonText,
    "",
    "=== 2. DỮ LIỆU ĐÃ QUÉT CỦA TỪNG BÀI VIẾT TRƯỚC ===",
    postedHistoryText,
    "",
    "=== 3. QUYỀN QUYẾT ĐỊNH CƠ CẤU 3 BÀI LINH HOẠT THEO PHÂN TÍCH (KHÔNG CỐ ĐỊNH 2 TƯƠNG TÁC + 1 POST!) ===",
    "Bạn PHẢI dựa vào dữ liệu thực tế ở mục 1 & 2 để chọn 1 trong các cơ cấu 3 bài dưới đây cho ngày mai và sắp xếp thứ tự đăng (07:30 -> 20:00 -> 22:30) thông minh nhất:",
    "- Phương án A — `3 Bài Tương Tác (0 Post)`: Áp dụng khi Page mới / TB thích còn yếu (< 100–120 thích) / đang chững Reach < 100 thích 2 ngày liền / hoặc bài gắn Link vừa đăng bị hụt tốc độ tương tác nặng cần dồn 3 vũ khí Tương tác 0-Link khác nhau hoàn toàn để bơm lại Reach cấp tốc.",
    "- Phương án B — `2 Bài Tương Tác + 1 Bài Post`: Công thức cân bằng khi đang nuôi thói quen đọc (2 Tương tác + 1 STORY_0LINK) hoặc mới lên Mốc 2 mở khóa Link (2 Tương tác gánh Reach + 1 BLOG_LINK_POST đặt ở khung giờ fan đọc tốt nhất như 20:00 hoặc 22:30).",
    "- Phương án C — `1 Bài Tương Tác + 2 Bài Post (2 Post + 1 Tương tác)`: Áp dụng khi Page có đà đề xuất khỏe (Mốc 3: ≥ 3 bài ≥ 500 thích, Talking About gấp nhiều lần Followers, hoặc fan Mỹ trên Page này rất mê đọc bài Post / bài Link vẫn giữ tương tác tốt không làm tụt Reach). Dùng 1 Bài Tương tác mồi/giữ lửa + 2 Bài Post khai thác sâu (2 BLOG_LINK_POST, hoặc 1 BLOG_LINK_POST + 1 STORY_0LINK khi đã mở Link; hoặc 2 STORY_0LINK khi chưa mở Link).",
    "- Phương án D — `3 Bài Post (0 Tương tác thuần)`: Áp dụng khi Page đang ở đỉnh sóng viral bùng nổ (nhiều bài nổ lớn, Talking About cực nóng, các Bài Post / Bài Link trước đó đạt tốc độ thích/giờ & thảo luận cao ngang ngửa bài tương tác, hoặc ngách đang có chuỗi sự kiện/drama nóng fan Mỹ khao khát đọc tin cả ngày). Đánh cả 3 Bài Post với 3 nhân vật / sự kiện / góc khai thác hoàn toàn khác nhau!",
    "",
    "=== 4. BỘ QUY TẮC VIẾT BÀI & HÌNH ẢNH CHUẨN SKILL 35 PAGE (BẮT BUỘC TUÂN THỦ CHO TỪNG BÀI ĐƯỢC CHỌN) ===",
    "1) Quy tắc chung: Đúng 3 bài/ngày ở 3 khung giờ vàng cố định (Bài #1: 07:30 VN = 18:30 tối Mỹ, UTC 00:30Z | Bài #2: 20:00 VN = 07:00 sáng Mỹ, UTC 13:00Z | Bài #3: 22:30 VN = 09:30 sáng Mỹ, UTC 15:30Z). 0% Video/Reel.",
    "2) Khi một vị trí dùng BÀI TƯƠNG TÁC (`postCategory = \"ENGAGEMENT\"`, `isLinkSlot = false`) — Chọn 1 trong 5 vũ khí (CẤM lặp cùng 1 vũ khí tương tác trong cùng 1 ngày & tránh lặp bài cuối hôm qua):",
    "   - `W1_HOLDING_SIGN` (`imageSourceMode = \"AI_GENERATED\"`): AI vẽ nhân vật chính cầm bảng trắng/màu đội ghi chữ sắc nét. Phải chỉ định rõ Trang phục + Bối cảnh + Ánh sáng MỚI không lặp bài trước. Caption: đúng 1 dòng Unicode đậm (6–12 từ) hoặc 1 câu hỏi ký ức. Comment #1: `@followers` + mở bát.",
    "   - `W2_TRIPLE_COLLAGE` (`imageSourceMode = \"REAL_HD\"`): 100% ẢNH THẬT HD 1080×1350 ghép 1 ảnh lớn trái (56%) + 2 ảnh nhỏ phải (44%), viền trắng 6–8px, SẠCH 0 CHỮ, 0 watermark. Caption: đúng 1 dòng Unicode đậm (`𝗛𝗜𝗧 𝗔 𝗕𝗜𝗚 𝗬𝗘𝗦 𝗜𝗙 𝗬𝗢𝗨’𝗥𝗘 𝗦𝗧𝗜𝗟𝗟 𝗔 𝗙𝗔𝗡 𝗢𝗙...`). Comment #1: `@followers YES!!`",
    "   - `W3_LOYALTY_CHECKIN` (`imageSourceMode = \"AI_GENERATED\"`): AI vẽ chân dung điện ảnh nửa dưới tối sâu tự nhiên, đặt chữ điểm danh bằng font mềm `Candara Bold` Sentence Case + bóng Gaussian + huy hiệu tròn đáy (CẤM font Impact cứng hay hộp đen viền vàng). Caption: cực ngắn 2–3 `#Hashtag` hoặc 3–4 dòng khẩu hiệu ngắn. Comment #1: `@followers Checking in from...`",
    "   - `W4_COLORED_STATUS` (`imageSourceMode = \"FB_NATIVE_COLOR\"`): 0% đăng ảnh `.png`, chọn trực tiếp Nền Màu gốc FB, tối đa 115 ký tự, công thức 2 vế: `\"[2–3 từ cảm thán]. [Câu hỏi trực diện cài đúng 1 #Hashtag giữa câu]?\"`. Comment #1: `@followers` + chọn trước 1 đáp án gây tranh luận.",
    "   - `W5_NEWS_DEBATE` (`imageSourceMode = \"REAL_HD\"`): 100% ẢNH THẬT HD 4:5 (Thẻ `BE HONEST` 62% ảnh thật + 38% đáy trắng chữ cuối đỏ + Caption `\"Can we get 1,000 comments saying '...' Let's make it happen! 👇\"` không lặp chữ BE HONEST; HOẶC Tin nóng tràn viền font `Candara Bold` Sentence Case 0 hộp viền; HOẶC Lưới `3×3` `A–I`).",
    "3) Khi một vị trí dùng BÀI POST (`postCategory = \"POST\"`) — Tuân thủ nghiêm ngặt Mục 3 Skill 35 Page (nếu trong ngày có 2–3 Bài Post thì mỗi bài phải khai thác nhân vật/sự kiện hoàn toàn khác nhau):",
    "   - `STORY_0LINK` (`isLinkSlot = false`, `imageSourceMode = \"REAL_HD\"`): Ghép đôi 2 ảnh thật HD sáng rõ 1080×1350, SẠCH 0 CHỮ (0% AI). Caption mở ngay 10 từ đầu bằng CON SỐ hoặc TRÍCH DẪN THẬT (100% sự thật, cấm bịa tin giả), kể trọn vẹn câu chuyện trong 4–5 đoạn ngắn tách dòng (1–2 câu/đoạn, cấm bỏ lửng), kết bằng 1 câu hỏi cảm xúc/tranh luận. Comment #1: `@followers` mở bát không link (xóa sạch thư mục `blog/`).",
    `   - \`BLOG_LINK_POST\` (\`isLinkSlot = true\`, \`imageSourceMode = "REAL_HD"\`, CHỈ DÙNG KHI QUYỀN GẮN LINK = ĐÃ MỞ KHÓA): 100% Ảnh sự kiện thật HD sắc nét 1080×1350 (0% AI, tuyệt đối cấm đăng Link Card trực tiếp). Caption: 12 từ đầu dòng 1 BẮT BUỘC đánh thẳng TÊN NHÂN VẬT + CẢM XÚC TỰ HÀO / TRÍCH DẪN SỐC CÓ CON SỐ THẬT; kể 4–5 đoạn ngắn cuốn hút; CẤM TUYỆT ĐỐI viết "link in comments", "read more below", "click below" hay spam 👇👇👇 trên Caption. Comment #1 sạch đúng 2 dòng: "Read more:\\n${linkDomainHint}". Bài Blog đi kèm 700–950 từ, mỗi đoạn đúng 1 câu (~70 từ/ads), đủ 4 ảnh thật 1280×720.`,
    ...(webWritingRules?.rulesText ? [`4) Quy cách viết Web bắt buộc cho mọi bài BLOG_LINK_POST: ${webWritingRules.rulesText.replace(/\s+/g, " ").trim()}`] : []),
    "",
    "=== 5. ĐỊNH DẠNG JSON TRẢ VỀ BẮT BUỘC (CHỈ TRẢ VỀ DUY NHẤT 1 OBJECT JSON HỢP LỆ, KHÔNG BỌC GIẢI THÍCH NGOÀI JSON) ===",
    "Toàn bộ phần phân tích/chỉ đạo viết bằng TIẾNG VIỆT sắc sảo như Giám đốc Marketing thực chiến; riêng `sampleEnglishCaption` và `sampleFirstComment` viết bằng TIẾNG ANH chuẩn bản xứ Mỹ thu hút cực mạnh và dùng ngay được.",
    stringifyJson(
      {
        dailyMixSummary:
          "Tóm tắt ngắn gọn cơ cấu 3 bài đã chọn (VD: '1 Tương tác · 2 Bài Post (2 Link)', '3 Bài Post (3 Link)', '2 Tương tác · 1 Bài Post (1 Link)', hoặc '3 Tương tác (0-Link)')",
        dailyMixRationale:
          "Giải thích thuyết phục 2–3 câu vì sao dựa trên dữ liệu đã quét của Page lại chọn tỷ lệ Bài Post vs Bài Tương Tác này cho ngày mai.",
        executiveDiagnosis:
          "Chẩn đoán sâu 3–5 câu từ số liệu thật của Page (tốc độ thích/giờ, phân rã cảm xúc, tỷ lệ bình luận/thích, độ nóng Talking About, so sánh sức mạnh Bài Tương tác vs Bài Post trên Page).",
        winningPatterns: [
          "Điểm thắng #1 rút ra từ bài có số liệu cao nhất trên Page (nêu rõ mã bài, con số, nhân vật/góc đánh)",
          "Điểm thắng #2 về khung giờ / kiểu câu hỏi / câu chuyện kích fan Mỹ tương tác mạnh",
        ],
        weaknessAndFixes: [
          "Điểm yếu hoặc rủi ro #1 từ các bài có tương tác thấp hơn + cách khắc phục cụ thể cho ngày mai",
          "Điểm cần tránh #2 để không lặp định dạng hoặc bị thuật toán giảm phân phối",
        ],
        linkStrategyDecision:
          "Kết luận dứt khoát số lượng bài gắn Link ngày mai (0, 1, 2 hay 3 bài) dựa trên mốc tích lũy 3–7 ngày và tốc độ tương tác thực tế của bài Link.",
        freeTrafficHijackTip:
          "Nếu có bài 0-Link vừa nổ ≥ 300–500 thích, chỉ rõ mã bài đó và gợi ý chủ đề bài Blog liên quan để thả thêm link dưới comment hứng click miễn phí; nếu chưa có thì hướng dẫn mục tiêu kích nổ bài 0-Link.",
        orderStrategyRationale:
          "Giải thích chiến thuật cơ cấu & thứ tự tung 3 bài (07:30 -> 20:00 -> 22:30): Vì sao chọn tỷ lệ Post/Tương tác này và vì sao sắp xếp bài nào đăng trước mở màn, bài nào đăng giữa ngày, bài nào đăng khóa sổ.",
        slots: [
          {
            slotNumber: 1,
            postCategory: "ENGAGEMENT | POST",
            postSequenceRole: "Đăng trước mở màn · 07:30 VN (18:30 tối Mỹ)",
            timeVn: "07:30",
            timeUtc: "00:30Z",
            isLinkSlot: false,
            weaponCode:
              "W1_HOLDING_SIGN | W2_TRIPLE_COLLAGE | W3_LOYALTY_CHECKIN | W4_COLORED_STATUS | W5_NEWS_DEBATE | STORY_0LINK | BLOG_LINK_POST",
            weaponTitle: "Tên tiếng Việt rõ ràng của dạng bài được chọn cho vị trí #1",
            imageSourceMode: "REAL_HD | AI_GENERATED | FB_NATIVE_COLOR",
            topicAndHookAngle: "Nhân vật cụ thể + chủ đề/câu chuyện/câu hỏi đánh trúng tâm lý fan Mỹ của Page",
            whyOrderAndTiming: "Vì sao chọn dạng bài này và đặt ở vị trí mở màn 07:30 VN (18:30 tối Mỹ)",
            visualDirection: "Chỉ đạo chi tiết làm ảnh 1080×1350 đúng quy chuẩn của weaponCode đã chọn",
            captionDirection: "Chỉ đạo cách viết Caption thu hút đúng chuẩn Skill của weaponCode đã chọn",
            sampleEnglishCaption: "Bản Caption tiếng Anh hoàn chỉnh cực cuốn đúng chuẩn Skill (0% từ khóa câu link)",
            firstCommentDirection: "Chỉ đạo cách thả Comment #1 đúng chuẩn Skill",
            sampleFirstComment: "Comment #1 tiếng Anh hoàn chỉnh (hoặc Read more:\\nURL nếu isLinkSlot = true)",
            blogTopicAndAngle: "Nếu isLinkSlot = true thì ghi rõ tiêu đề tiếng Anh + dàn ý 4 phần cho bài Blog 700–950 từ; nếu false thì để chuỗi rỗng",
          },
          {
            slotNumber: 2,
            postCategory: "ENGAGEMENT | POST",
            postSequenceRole: "Đăng giữa ngày · 20:00 VN (07:00 sáng Mỹ)",
            timeVn: "20:00",
            timeUtc: "13:00Z",
            isLinkSlot: isLinkUnlocked,
            weaponCode:
              "W1_HOLDING_SIGN | W2_TRIPLE_COLLAGE | W3_LOYALTY_CHECKIN | W4_COLORED_STATUS | W5_NEWS_DEBATE | STORY_0LINK | BLOG_LINK_POST",
            weaponTitle: "Tên tiếng Việt rõ ràng của dạng bài được chọn cho vị trí #2",
            imageSourceMode: "REAL_HD | AI_GENERATED | FB_NATIVE_COLOR",
            topicAndHookAngle: "Nhân vật / câu chuyện có thật / góc tương tác cụ thể (khác hẳn Bài #1)",
            whyOrderAndTiming: "Vì sao đặt bài này ở khung 20:00 VN (07:00 sáng Mỹ)",
            visualDirection: "Chỉ đạo chi tiết làm ảnh 1080×1350 đúng quy chuẩn của weaponCode đã chọn",
            captionDirection: "Chỉ đạo cách viết Caption thu hút đúng chuẩn Skill của weaponCode đã chọn",
            sampleEnglishCaption: "Bản Caption tiếng Anh hoàn chỉnh đúng chuẩn Skill (0% từ khóa câu link)",
            firstCommentDirection: "Chỉ đạo cách thả Comment #1 đúng chuẩn Skill",
            sampleFirstComment: isLinkUnlocked ? `Read more:\n${linkDomainHint}` : "@followers ...",
            blogTopicAndAngle: "Điền tiêu đề + dàn ý 4 phần cho bài Blog 700–950 từ nếu isLinkSlot = true; để rỗng nếu false",
          },
          {
            slotNumber: 3,
            postCategory: "ENGAGEMENT | POST",
            postSequenceRole: "Đăng sau khóa sổ · 22:30 VN (09:30 sáng Mỹ)",
            timeVn: "22:30",
            timeUtc: "15:30Z",
            isLinkSlot: false,
            weaponCode:
              "W1_HOLDING_SIGN | W2_TRIPLE_COLLAGE | W3_LOYALTY_CHECKIN | W4_COLORED_STATUS | W5_NEWS_DEBATE | STORY_0LINK | BLOG_LINK_POST",
            weaponTitle: "Tên tiếng Việt rõ ràng của dạng bài được chọn cho vị trí #3",
            imageSourceMode: "REAL_HD | AI_GENERATED | FB_NATIVE_COLOR",
            topicAndHookAngle: "Nhân vật / chủ đề / câu chuyện hoàn toàn mới khác Bài #1 và Bài #2",
            whyOrderAndTiming: "Vì sao đặt bài này ở khung khóa sổ 22:30 VN (09:30 sáng Mỹ)",
            visualDirection: "Chỉ đạo hình ảnh chi tiết đúng quy chuẩn của weaponCode đã chọn",
            captionDirection: "Chỉ đạo cách viết Caption thu hút đúng quy chuẩn Skill",
            sampleEnglishCaption: "Bản Caption tiếng Anh hoàn chỉnh đúng chuẩn Skill (0% từ khóa câu link)",
            firstCommentDirection: "Chỉ đạo Comment #1 đúng chuẩn Skill",
            sampleFirstComment: "@followers ...",
            blogTopicAndAngle: "Điền tiêu đề + dàn ý 4 phần cho bài Blog 700–950 từ nếu isLinkSlot = true; để rỗng nếu false",
          },
        ],
      },
      null,
      2,
    ),
  ].join("\n");
}

const LINK_BAIT_TAIL_REGEX =
  /\s*(?:\b(?:full story|read more|link|details|article)\s+in\s+(?:the\s+)?(?:first\s+)?comments?\b|\bread\s+more\s+below\b|\bclick\s+(?:the\s+)?link\s+below\b)[.!?👇\s]*/gi;

function sanitizeLinkPostCaption(caption: string): string {
  const cleaned = caption
    .replace(LINK_BAIT_TAIL_REGEX, " ")
    .replace(/👇\s*👇+/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
  return cleaned || caption.trim();
}

function resolveRequestedWeaponCode(
  rawSlot: Record<string, unknown> | undefined,
  fallbackWeaponCode: string,
  allowLinkSlots: boolean,
): { weaponCode: string; isLinkSlot: boolean; postCategory: FacebookPostRoleCategory; downgradedFromLink: boolean } {
  const rawCode = cleanStr(rawSlot?.weaponCode).toUpperCase();
  const rawCategory = cleanStr(rawSlot?.postCategory).toUpperCase();
  const rawWantsLink = rawSlot?.isLinkSlot === true || rawCode === FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK;

  if (rawWantsLink) {
    if (allowLinkSlots) {
      return {
        weaponCode: FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK,
        isLinkSlot: true,
        postCategory: "POST",
        downgradedFromLink: false,
      };
    }
    return {
      weaponCode: FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK,
      isLinkSlot: false,
      postCategory: "POST",
      downgradedFromLink: true,
    };
  }

  if (rawCode === FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK) {
    return {
      weaponCode: FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK,
      isLinkSlot: false,
      postCategory: "POST",
      downgradedFromLink: false,
    };
  }

  if (ENGAGEMENT_WEAPON_SET.has(rawCode)) {
    return {
      weaponCode: rawCode,
      isLinkSlot: false,
      postCategory: "ENGAGEMENT",
      downgradedFromLink: false,
    };
  }

  if (rawCategory === "POST") {
    const useLink = allowLinkSlots && rawSlot?.isLinkSlot !== false && fallbackWeaponCode === FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK;
    return {
      weaponCode: useLink ? FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK : FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK,
      isLinkSlot: useLink,
      postCategory: "POST",
      downgradedFromLink: false,
    };
  }

  if (rawCategory === "ENGAGEMENT") {
    const fallbackEngage = ENGAGEMENT_WEAPON_SET.has(fallbackWeaponCode)
      ? fallbackWeaponCode
      : FB_STRATEGY_CONSTANTS.WEAPON_W1;
    return {
      weaponCode: fallbackEngage,
      isLinkSlot: false,
      postCategory: "ENGAGEMENT",
      downgradedFromLink: false,
    };
  }

  const effectiveFallback =
    fallbackWeaponCode === FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK && !allowLinkSlots
      ? FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK
      : IMAGE_MODE_BY_WEAPON[fallbackWeaponCode]
        ? fallbackWeaponCode
        : FB_STRATEGY_CONSTANTS.WEAPON_W1;
  const isFallbackLink = effectiveFallback === FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK;
  return {
    weaponCode: effectiveFallback,
    isLinkSlot: isFallbackLink,
    postCategory: resolveWeaponRoleCategory(effectiveFallback, isFallbackLink),
    downgradedFromLink: false,
  };
}

export function normalizeAiMarketingSlots(
  rawSlots: ReadonlyArray<Record<string, unknown>>,
  fallbackSlots: FacebookPageStrategyReport["nextDaySlots"],
  options: {
    allowLinkSlots: boolean;
    lastPostedEngagementWeapon?: string | null;
    linkDomainHint?: string;
    subjectLabel?: string;
  },
): FacebookAiMarketingSlotPlan[] {
  const { allowLinkSlots, lastPostedEngagementWeapon = null, linkDomainHint = "https://feji.in/<slug>", subjectLabel = "Page" } = options;
  const usedEngagementCodes = new Set<string>();

  return fallbackSlots.map((fallbackSlot) => {
    const matchedRaw =
      rawSlots.find((candidate) => Number(candidate?.slotNumber) === fallbackSlot.slotNumber) ??
      rawSlots[fallbackSlot.slotNumber - 1];

    const resolved = resolveRequestedWeaponCode(matchedRaw, fallbackSlot.weaponCode, allowLinkSlots);
    let effectiveWeaponCode = resolved.weaponCode;
    const isLinkSlot = resolved.isLinkSlot;
    const postCategory = resolved.postCategory;
    let rotatedEngagementTitle = "";

    if (postCategory === "ENGAGEMENT") {
      if (usedEngagementCodes.has(effectiveWeaponCode)) {
        const replacement =
          ENGAGEMENT_ROTATION_ORDER.find(
            (item) => !usedEngagementCodes.has(item.code) && item.code !== lastPostedEngagementWeapon,
          ) ??
          ENGAGEMENT_ROTATION_ORDER.find((item) => !usedEngagementCodes.has(item.code)) ??
          ENGAGEMENT_ROTATION_ORDER[0];
        effectiveWeaponCode = replacement.code;
        rotatedEngagementTitle = replacement.title;
      }
      usedEngagementCodes.add(effectiveWeaponCode);
    }

    const rawMode = cleanStr(matchedRaw?.imageSourceMode) as FacebookAiImageSourceMode;
    const enforcedMode: FacebookAiImageSourceMode =
      IMAGE_MODE_BY_WEAPON[effectiveWeaponCode] ??
      (VALID_IMAGE_MODES.has(rawMode) ? rawMode : fallbackSlot.imageSourceMode);

    const rawTitle = cleanStr(matchedRaw?.weaponTitle);
    const weaponTitle = rotatedEngagementTitle
      ? rotatedEngagementTitle
      : resolved.downgradedFromLink
        ? DEFAULT_TITLE_BY_WEAPON[FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK]
        : rawTitle || DEFAULT_TITLE_BY_WEAPON[effectiveWeaponCode] || fallbackSlot.weaponTitle;

    const rawSampleCaption = cleanStr(matchedRaw?.sampleEnglishCaption, fallbackSlot.captionSpec);
    const sampleEnglishCaption = isLinkSlot ? sanitizeLinkPostCaption(rawSampleCaption) : rawSampleCaption;

    const rawFirstComment = cleanStr(matchedRaw?.sampleFirstComment);
    const sampleFirstComment = isLinkSlot
      ? /https?:\/\/\S+/i.test(rawFirstComment)
        ? rawFirstComment
        : `Read more:\n${linkDomainHint}`
      : resolved.downgradedFromLink && /^read more:/i.test(rawFirstComment)
        ? `@followers What are your honest thoughts on this ${subjectLabel} story? Drop your take below! 👇`
        : rawFirstComment || fallbackSlot.comment1Spec;

    const firstCommentDirection = resolved.downgradedFromLink
      ? "Page đang khóa Link để bảo vệ Reach: dùng bình luận @followers mở bát thảo luận 0-Link (xóa thư mục blog/)."
      : cleanStr(matchedRaw?.firstCommentDirection, fallbackSlot.comment1Spec);

    const blogTopicAndAngle = isLinkSlot
      ? cleanStr(
          matchedRaw?.blogTopicAndAngle,
          `Bài Blog 700–950 từ mở rộng câu chuyện của Bài #${fallbackSlot.slotNumber} (mỗi đoạn đúng 1 câu ~70 từ/ads, kèm 4 ảnh sự kiện thật HD 1280×720).`,
        )
      : undefined;

    return {
      slotNumber: fallbackSlot.slotNumber,
      postCategory,
      postSequenceRole: cleanStr(matchedRaw?.postSequenceRole, fallbackSlot.postSequenceRole),
      timeVn: fallbackSlot.timeVn,
      timeUtc: fallbackSlot.timeUtc,
      isLinkSlot,
      weaponCode: effectiveWeaponCode,
      weaponTitle,
      imageSourceMode: enforcedMode,
      topicAndHookAngle: cleanStr(matchedRaw?.topicAndHookAngle, fallbackSlot.rationale),
      whyOrderAndTiming: cleanStr(matchedRaw?.whyOrderAndTiming, fallbackSlot.rationale),
      visualDirection: cleanStr(matchedRaw?.visualDirection, fallbackSlot.visualSpec),
      captionDirection: cleanStr(matchedRaw?.captionDirection, fallbackSlot.captionSpec),
      sampleEnglishCaption,
      firstCommentDirection,
      sampleFirstComment,
      ...(isLinkSlot && blogTopicAndAngle ? { blogTopicAndAngle } : {}),
    };
  });
}

export async function readSavedFacebookAiMarketingPlan(pageFolderPath: string): Promise<FacebookAiMarketingPlan | null> {
  const planPath = path.join(pageFolderPath, FB_VIA_SCAN.AI_MARKETING_PLAN_FILE);
  const raw = await fs.promises.readFile(planPath, FB_VIA_STORE.UTF8).catch(() => "");
  if (!raw.trim()) return null;
  const parsed = parseJson<FacebookAiMarketingPlan>(raw);
  if (!parsed || !Array.isArray(parsed.slots) || parsed.slots.length === 0 || !parsed.productionBriefMarkdown) {
    return null;
  }
  return parsed;
}

export async function generateAndSaveFacebookAiMarketingPlan(options: {
  pageFolderPath: string;
  page: FacebookPage;
  posts: readonly FacebookPost[];
  webWritingRules?: FacebookWebWritingRules | null;
}): Promise<FacebookAiMarketingPlan> {
  const { pageFolderPath, page, posts, webWritingRules } = options;
  const report = analyzeFacebookPageStrategy(page, posts);
  const prompt = buildAiMarketingDirectorPrompt(page, posts, report, webWritingRules);

  let aiResponse: any;
  try {
    aiResponse = await generateContentWithRetry({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        maxOutputTokens: 16384,
      },
      task: {
        capability: AiTaskCapability.TextPlanning,
        promptVersion: "fb-marketing-director-35pages-v2-flexible-mix",
      },
    });
  } catch (error) {
    const detail = error instanceof Error && error.message ? `${FB_VIA_ERRORS.AI_MARKETING_PLAN_FAILED} (${error.message})` : FB_VIA_ERRORS.AI_MARKETING_PLAN_FAILED;
    throw new Error(detail);
  }

  const rawText =
    typeof aiResponse?.text === "string"
      ? aiResponse.text
      : Array.isArray(aiResponse?.candidates?.[0]?.content?.parts)
        ? aiResponse.candidates[0].content.parts.map((part: { text?: string }) => part?.text || "").join("")
        : "";
  const parsedObj = extractJsonObjectFromText(rawText);
  if (!parsedObj) {
    throw new Error(FB_VIA_ERRORS.AI_MARKETING_PLAN_FAILED);
  }

  const rawSlots = Array.isArray(parsedObj.slots) ? (parsedObj.slots as Array<Record<string, unknown>>) : [];
  const allowLinkSlots = report.linkReadiness === FB_STRATEGY_CONSTANTS.READINESS_READY && !report.isReachStalledCooldown;
  const linkDomainHint = resolveLinkDomainHint(page, posts);
  const lastPostedEngagementWeapon =
    [...posts]
      .filter((p) => p.status === FB_VIA_UI.STATUS_POSTED)
      .sort((a, b) => b.order - a.order)
      .map((p) => classifyFacebookPostWeapon(p))
      .find((code) => ENGAGEMENT_WEAPON_SET.has(code)) ?? null;

  const normalizedSlots = normalizeAiMarketingSlots(rawSlots, report.nextDaySlots, {
    allowLinkSlots,
    lastPostedEngagementWeapon,
    linkDomainHint,
    subjectLabel: report.subjectLabel,
  });

  const computedMixSummary = summarizeDailySlotsMix(normalizedSlots).label;
  const dailyMixRationale = cleanStr(parsedObj.dailyMixRationale);
  const providerLabel = [aiResponse?.aiMetadata?.provider, aiResponse?.aiMetadata?.model].filter(Boolean).join(" / ") || "AI Strategist";
  const generatedAt = new Date().toISOString();
  const basePlan: Omit<FacebookAiMarketingPlan, "productionBriefMarkdown"> = {
    generatedAt,
    providerModel: providerLabel,
    basedOnTrackedPosts: report.trackedPostsCount,
    followersSnapshot: report.followersCount,
    talkingAboutSnapshot: Math.max(0, page.talkingAboutCount ?? 0),
    dailyMixSummary: computedMixSummary,
    ...(dailyMixRationale ? { dailyMixRationale } : {}),
    executiveDiagnosis: cleanStr(parsedObj.executiveDiagnosis, report.linkReadinessSummary),
    winningPatterns: cleanStrList(parsedObj.winningPatterns, [report.nextDaySlots[0].rationale]),
    weaknessAndFixes: cleanStrList(
      parsedObj.weaknessAndFixes,
      report.auditFindings.map((item) => `${item.title}: ${item.detail}`),
    ),
    linkStrategyDecision: cleanStr(parsedObj.linkStrategyDecision, report.whenToOpenLinkAdvice),
    freeTrafficHijackTip: cleanStr(parsedObj.freeTrafficHijackTip),
    orderStrategyRationale: cleanStr(
      parsedObj.orderStrategyRationale,
      dailyMixRationale ||
        `Cơ cấu ${computedMixSummary}: sắp xếp thứ tự đăng từ 07:30 -> 20:00 -> 22:30 theo nhịp sinh học fan Mỹ để vừa giữ lửa Reach vừa tối ưu tỷ lệ đọc.`,
    ),
    slots: normalizedSlots,
  };

  const fullPlan: FacebookAiMarketingPlan = {
    ...basePlan,
    productionBriefMarkdown: buildAiMarketingProductionBriefMarkdown(page, report, basePlan, webWritingRules),
  };

  await Promise.all([
    performAtomicDiskWrite(path.join(pageFolderPath, FB_VIA_SCAN.AI_MARKETING_PLAN_FILE), `${stringifyJson(fullPlan, null, 2)}\n`),
    performAtomicDiskWrite(path.join(pageFolderPath, FB_VIA_SCAN.STRATEGY_SNAPSHOT_FILE), fullPlan.productionBriefMarkdown),
  ]);

  return fullPlan;
}
