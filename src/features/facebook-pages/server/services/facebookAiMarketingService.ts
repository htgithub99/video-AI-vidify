import fs from "fs";
import path from "path";
import { CINEMATIC_CHAT_PLANNING_CONFIG } from "../../../../constants/cinematicConstants.js";
import { FB_STRATEGY_CONSTANTS, FB_VIA_ERRORS, FB_VIA_SCAN, FB_VIA_STORE, FB_VIA_UI } from "../../../../constants/facebookVia.js";
import { encodeGeminiChatModel } from "../../../../constants/geminiChatModels.js";
import { parseAiJson } from "../../../../lib/aiJson.js";
import { normalizeJsonWhitespace, parseJson, stringifyJson } from "../../../../lib/jsonStringify.js";
import { appLog, appWarn } from "../../../../lib/logger.js";
import { delayAsync } from "../../../../lib/shared-utils.js";
import { isAiExhausted } from "../../../../server/services/aiAvailabilityService.js";
import { closeChatPlanningRoom, generatePlanningWithChatUi } from "../../../../server/services/chatUiPlanningService.js";
import { generateContentWithRetry } from "../../../../server/services/geminiService.js";
import { AiTaskCapability } from "../../../../server/services/taskRouterService.js";
import { AiPlanningChatModel, AiPlanningFallbackProvider } from "../../../../types.js";
import type {
  FacebookAiImageSourceMode,
  FacebookAiMarketingPlan,
  FacebookAiMarketingSlotPlan,
  FacebookLinkHijackMode,
  FacebookMatchedExistingBlogInfo,
  FacebookPage,
  FacebookPost,
  FacebookPostLinkHijackPlan,
  FacebookPostRoleCategory,
  FacebookProposedNewBlogInfo,
  FacebookWebWritingRules,
} from "../../../../types/facebookVia";
import {
  analyzeFacebookPageStrategy,
  buildSingleAiSlotBriefMarkdown,
  classifyFacebookPostWeapon,
  computeBlogFunnelKpis,
  hasTrackedPostMetrics,
  isEffectiveAiImagePost,
  resolveLinkSlotCommentPair,
  resolveWeaponRoleCategory,
  summarizeDailySlotsMix,
  type FacebookPageStrategyReport,
} from "../../lib/facebookPageStrategyEngine.js";
import { performAtomicDiskWrite } from "./facebookViaStore.js";

const VALID_IMAGE_MODES = new Set<FacebookAiImageSourceMode>(["REAL_HD", "AI_GENERATED", "FB_NATIVE_COLOR"]);

const ENGAGEMENT_ROTATION_ORDER: ReadonlyArray<{ code: string; title: string; mode: FacebookAiImageSourceMode }> = [
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_W5,
    title: "Ảnh thật 4:5 Tin nóng tranh luận / Thẻ BE HONEST / Lưới 3×3 A–I",
    mode: "REAL_HD",
  },
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_W2,
    title: "Album 3–5 ảnh thật HD rời (Photo Dump) hoặc Ghép 3 ảnh thật 0 chữ",
    mode: "REAL_HD",
  },
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_W1,
    title: "AI Nhân vật cầm tấm bảng hỏi trực tiếp (Holding Sign)",
    mode: "AI_GENERATED",
  },
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_W4,
    title: "Status Nền Màu Gốc Facebook (Native Text ≤ 115 ký tự)",
    mode: "FB_NATIVE_COLOR",
  },
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_W3,
    title: "AI Chân dung điện ảnh điểm danh fan trung thành (Loyalty Check-In)",
    mode: "AI_GENERATED",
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
  [FB_STRATEGY_CONSTANTS.WEAPON_W2]: "Album 3–5 ảnh thật HD rời (Photo Dump) hoặc Ghép 3 ảnh thật 0 chữ",
  [FB_STRATEGY_CONSTANTS.WEAPON_W3]: "AI Chân dung điện ảnh điểm danh fan trung thành (Loyalty Check-In)",
  [FB_STRATEGY_CONSTANTS.WEAPON_W4]: "Status Nền Màu Gốc Facebook (Native Text ≤ 115 ký tự)",
  [FB_STRATEGY_CONSTANTS.WEAPON_W5]: "Ảnh thật 4:5 Tin nóng tranh luận / Thẻ BE HONEST / Lưới 3×3 A–I",
  [FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK]: "Bài Post kể chuyện 0-Link (Album 3–5 ảnh thật HD rời / Ghép đôi 2 ảnh)",
  [FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK]: "Bài Post gắn Link Blog trễ 10–15p (Album 3–5 ảnh thật HD rời / Ảnh sự kiện)",
};

const IMAGE_MODE_VI_LABEL: Record<FacebookAiImageSourceMode, string> = {
  REAL_HD: "100% ẢNH THẬT HD (Cấm dùng AI, 0 watermark)",
  AI_GENERATED: "ẢNH AI 4:5 (Tối đa 1 bài AI/ngày · Xoay vòng câu hỏi tự nhiên tránh lặp HIT A BIG YES · Font Candara Bold Sentence Case)",
  FB_NATIVE_COLOR: "PHÔNG NỀN MÀU GỐC FACEBOOK (0% tải file ảnh .png, ≤ 115 ký tự)",
};

const tryParseAiJsonObject = (candidate: string): Record<string, unknown> | null => {
  const cleaned = normalizeJsonWhitespace(candidate.trim());
  if (!cleaned) return null;
  try {
    const parsed = parseAiJson<Record<string, unknown>>(cleaned);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

const extractJsonObjectFromText = (rawText: string): Record<string, unknown> | null => {
  const trimmed = String(rawText || "").trim();
  if (!trimmed) return null;
  const direct = tryParseAiJsonObject(trimmed);
  if (direct) return direct;
  const fencedHit = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fencedHit?.[1]) {
    const fromFence = tryParseAiJsonObject(fencedHit[1]);
    if (fromFence) return fromFence;
  }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    const sliced = tryParseAiJsonObject(trimmed.slice(firstBrace, lastBrace + 1));
    if (sliced) return sliced;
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
  const talkingRatioStr =
    (plan.talkingAboutRatioPct ?? 0) > 0 ? ` (${plan.talkingAboutRatioPct}% so với Follow — ngưỡng sóng mạnh > 100%)` : "";
  const talkingNote =
    plan.talkingAboutSnapshot > 0
      ? ` · **Đang nói về trang (Talking About):** ${plan.talkingAboutSnapshot.toLocaleString("en-US")}${talkingRatioStr}`
      : "";
  const ctrLine =
    (plan.avgLinkCtrPct ?? 0) > 0
      ? ` · **CTR TB sang Blog:** ${plan.avgLinkCtrPct}% (Chuẩn tốt Mỹ: 3%–8%)`
      : (plan.linkRetentionPct ?? 0) > 0
        ? ` · **Độ giữ lửa bài Link:** ${plan.linkRetentionPct}% so với bài 0-Link`
        : "";
  const mixSummary = plan.dailyMixSummary || summarizeDailySlotsMix(plan.slots).label;
  const lines: string[] = [
    `# KẾ HOẠCH MARKETING & LỆNH SẢN XUẤT 3 BÀI NGÀY TIẾP THEO — ${page.name}`,
    `> Chuẩn Skill Vận Hành 35 Page & Phễu Chuyển Đổi Blog AdSense (1-Day Fresh Rule · 3 bài/ngày · 0% Reel)`,
    "",
    "## 1. Bối Cảnh Kênh & Chẩn Đoán Từ Giám Đốc Marketing AI",
    `- **Tên Page:** ${page.name}${page.username ? ` (@${page.username})` : ""} · **Ngách/Chủ đề:** ${report.subjectLabel}`,
    `- **Người theo dõi:** ${plan.followersSnapshot.toLocaleString("en-US")}${talkingNote}`,
    `- **Số bài đã đo số liệu:** ${plan.basedOnTrackedPosts} bài · **TB lượt thích:** ${report.avgReactions.toLocaleString("en-US")}/bài (Đỉnh nhất: ${report.maxReactions.toLocaleString("en-US")} thích) · **Bài ≥ 500 thích (7 ngày gần nhất):** ${report.breakoutPostsCount} bài${ctrLine}`,
    ...(report.imageOriginDuel.aiTrackedPosts > 0 || report.imageOriginDuel.realTrackedPosts > 0
      ? [
          `- **Đối đầu Nguồn ảnh (Ảnh AI vs Ảnh Thật HD):** Bài Ảnh AI (${report.imageOriginDuel.aiTrackedPosts} bài đo / tổng ${report.imageOriginDuel.aiTotalPosts} bài): **TB ${report.imageOriginDuel.aiAvgReactions.toLocaleString("en-US")} thích** · ${report.imageOriginDuel.aiAvgComments.toLocaleString("en-US")} cmt | Bài Ảnh Thật HD (${report.imageOriginDuel.realTrackedPosts} bài đo / tổng ${report.imageOriginDuel.realTotalPosts} bài): **TB ${report.imageOriginDuel.realAvgReactions.toLocaleString("en-US")} thích** · ${report.imageOriginDuel.realAvgComments.toLocaleString("en-US")} cmt`,
        ]
      : []),
    `- **Cơ cấu 3 bài ngày tiếp theo (Quyết định từ số liệu):** **${mixSummary}**`,
    ...(plan.dailyMixRationale ? [`- **Lý do chọn cơ cấu ${mixSummary}:** ${plan.dailyMixRationale}`] : []),
    `- **Chẩn đoán tổng thể:** ${plan.executiveDiagnosis}`,
    ...(plan.conversionDiagnosis ? [`- **Chẩn đoán chuyển đổi Phễu Blog (CTR & RPM):** ${plan.conversionDiagnosis}`] : []),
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
      const linkPair = slot.isLinkSlot
        ? resolveLinkSlotCommentPair(slot, {
            fallbackDomainHint: page.websiteUrl ? `${page.websiteUrl.replace(/\/+$/, "")}/<slug>` : "https://feji.in/<slug>",
            subjectLabel: report.subjectLabel,
          })
        : null;
      const isMultiPhotoAlbum = slot.imageSourceMode === "REAL_HD" && (slot.photoCountSuggestion ?? 1) >= 3;
      const photoLayoutSpec = isMultiPhotoAlbum
        ? `**ALBUM ${slot.photoCountSuggestion} FILE ẢNH THẬT HD RỜI** (\`media_1.jpg\` .. \`media_${slot.photoCountSuggestion}.jpg\`, 0% chữ đè, đăng thành Album lưới nhiều ảnh gốc Facebook để nhân x3–4 Photo Clicks & Dwell Time)`
        : slot.imageSourceMode === "FB_NATIVE_COLOR"
          ? "Đăng trực tiếp ô Nền Màu gốc Facebook (`media.png` 1080×1080 chỉ làm ảnh xem trước)"
          : "1 file ảnh chính (`media.png` chuẩn `4:5` `1080×1350`)";
      return [
        `### BÀI #${slot.slotNumber} — ${slot.timeVn} VN (${slot.timeUtc}) · [${catLabel} · ${slot.postSequenceRole}]`,
        `- **Phân loại & Chế độ Link:** ${slot.isLinkSlot ? "BÀI POST GẮN LINK TRỄ 10–15 PHÚT + BÌNH LUẬN KÉP (Phút 0 thả @followers mở bát giữ 0-Link -> Sau 10–15 phút mới thả Link sạch 2 dòng; Cấm tuyệt đối mọi từ nhắc đến link/comments hay 👇👇👇 trên Caption)" : `${catLabel} 100% 0-LINK (Không tạo thư mục blog/, đặt blog.status = "none")`}`,
        `- **Vũ khí bắt buộc:** ${slot.weaponTitle} (\`${slot.weaponCode}\`)`,
        `- **Nguồn ảnh bắt buộc:** **${IMAGE_MODE_VI_LABEL[slot.imageSourceMode]}** · **Tag ghi vào \`post.json\`:** \`"isAiImage": ${slot.imageSourceMode === "AI_GENERATED" ? "true" : "false"}\``,
        `- **Cấu trúc file ảnh xuất ra:** ${photoLayoutSpec}`,
        `- **Chủ đề, Nhân vật & Góc thu hút (Hook):** ${slot.topicAndHookAngle}`,
        `- **Vì sao xếp ở vị trí Bài #${slot.slotNumber}:** ${slot.whyOrderAndTiming}`,
        `- **Chỉ đạo Hình ảnh chi tiết (4:5 · 1080×1350):** ${slot.visualDirection}`,
        `- **Chỉ đạo Caption & Câu mở đầu sát thủ:** ${slot.captionDirection}`,
        ...(slot.curiosityGapHook
          ? [`- **Phân vai Tóm tắt minh bạch trên FB → Chiều sâu trên Blog (Chuẩn Luật Meta):** ${slot.curiosityGapHook}`]
          : []),
        ...(slot.debateClosingQuestion
          ? [`- **Câu hỏi chia phe cuối bài (Giữ bình luận 15 phút đầu chống đứt gãy tương tác):** ${slot.debateClosingQuestion}`]
          : []),
        `- **Caption tiếng Anh mẫu gợi ý:**`,
        "```text",
        slot.sampleEnglishCaption,
        "```",
        ...(slot.isLinkSlot && linkPair
          ? [
              `- **Quy trình 2 Bình luận chống bóp Reach:** ${slot.firstCommentDirection}`,
              `- **Bước 1 — Phút 0 ngay khi đăng (Mở bát @followers giữ bài ở dạng 0-Link qua vòng xét duyệt đầu):**`,
              "```text",
              linkPair.minuteZeroSeedComment,
              "```",
              `- **Bước 2 — Sau 10–15 phút có tương tác đầu (Thả Link Blog sạch đúng 2 dòng · Nếu dùng lên lịch tự động thì kèm cả 2 bình luận):**`,
              "```text",
              linkPair.delayedLinkComment,
              "```",
            ]
          : [
              `- **Chỉ đạo Comment #1 mở bát:** ${slot.firstCommentDirection}`,
              `- **Comment #1 mẫu:**`,
              "```text",
              slot.sampleFirstComment,
              "```",
            ]),
        ...(slot.isLinkSlot && slot.blogTopicAndAngle
          ? [`- **Chỉ đạo Bài Blog 700–950 từ & Khớp kỳ vọng 3 giây đầu (Above-the-fold không đặt Ads che màn hình đầu, mỗi đoạn 1 câu ~70 từ/ads, 4 ảnh thật 1280×720 kèm chú thích):** ${slot.blogTopicAndAngle}`]
          : []),
        ...(slot.isLinkSlot && slot.blogReadNextSuggestion
          ? [`- **Vòng lặp giữ chân đọc bài thứ 2 trên Web (Internal Recirculation / Read Next tăng x1.4 RPM):** ${slot.blogReadNextSuggestion}`]
          : []),
        "",
      ];
    }),
    "## 4. Ràng Buộc Kỹ Thuật & Luật Phân Phối Meta Bắt Buộc Khi AI Xuất Bài Vào Thư Mục Page",
    "- Mỗi bài xuất đúng `content.txt` (2 khối `[CAPTION]` và `[COMMENT]`) và `post.json` chuẩn `schemaVersion: 1` (BẮT BUỘC ghi cố định `\"isAiImage\": true` nếu bài dùng Ảnh AI `W1`/`W3`, hoặc `\"isAiImage\": false` nếu dùng Ảnh Thật HD / Status nền màu). Với bài 1 ảnh xuất `media.png` (`1080×1350`, riêng preview Status nền màu là `1080×1080`).",
    "- TỐI ĐA 1 BÀI ALBUM NHIỀU ẢNH RỜI / NGÀY: Trong 3 bài của 1 ngày, chỉ tối đa 1 bài được xuất Album `3–5` file ảnh thật HD riêng lẻ `media_1.jpg .. media_4.jpg` (SẠCH 0 CHỮ, `post.json` trỏ `mediaFile: \"media_1.jpg\"`); 2 bài còn lại trong ngày BẮT BUỘC xuất `1 ảnh đơn` (`media.png`) hoặc Status nền màu để giữ tương phản thị giác và đăng nhanh.",
    "- TUÂN THỦ LUẬT PHÂN PHỐI META (`Meta Content Distribution Guidelines`): (1) Caption bài gắn Link phải **NGẮN GỌN 22–50 TỪ (1–2 đoạn súc tích, không bị cắt `See more`)** theo phong cách báo chí minh bạch của các CLB/Page lớn Mỹ (*Pittsburgh Steelers*); (2) **CẤM `Withholding Information Clickbait`** (cố tình giấu chủ ngữ/sự thật kiểu *\"You won't believe...\"*, *\"shocking move...\"*); (3) **CẤM văn mẫu phóng đại mùi AI** (*\"has the ENTIRE NFL talking\"*, *\"sent shockwaves\"*, *\"left fans speechless\"*, *\"JUST IN\"* tin bịa); (4) **CẤM `Engagement Bait`** (*\"Drop a ❤️ if...\"*, *\"Share with 3 friends\"*, *\"Like = A, Love = B\"*).",
    "- CHỐNG LẶP 4 TẦNG & KIỂM CHỨNG SỰ THẬT 100%: Bắt buộc tra cứu `search_web` xác minh sự kiện, phát ngôn và tình trạng sinh-tử / đội hình thực tế trước khi viết; kiểm tra toàn bộ `posts/<NNN>` (Đã đăng + Chưa đăng) và kho `blog/` để 0% trùng lặp.",
    "- TỐI ĐA 1 BÀI ẢNH AI / NGÀY: Chỉ dùng Ảnh AI cho `W1_HOLDING_SIGN` hoặc `W3_LOYALTY_CHECKIN` (xoay vòng trang phục + bối cảnh + ánh sáng mới, font mềm `Candara Bold` Sentence Case, cấm `Impact` / hộp đen viền vàng, xoay vòng câu hỏi tự nhiên tránh lặp cụm `HIT A BIG YES`).",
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
      const isAiImg = isEffectiveAiImagePost(post);
      const imageOriginBadge = isAiImg
        ? "TAG_NGUỒN_ẢNH:ẢNH_AI"
        : weapon === FB_STRATEGY_CONSTANTS.WEAPON_W4
          ? "TAG_NGUỒN_ẢNH:NỀN_MÀU_GỐC_FB"
          : "TAG_NGUỒN_ẢNH:ẢNH_THẬT_HD";
      const isScannedMetrics = Boolean(post.metrics.fetchedAt) || hasTrackedPostMetrics(post.metrics);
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
        post.assets.length > 1 ? `bố_cục_ảnh:Album_${post.assets.length}_ảnh_rời` : "bố_cục_ảnh:1_ảnh",
        ins?.fbAttachmentType ? `hiển_thị_FB:${ins.fbAttachmentType}` : "",
        ins?.impressions ? `impressions:${ins.impressions}` : "",
        ins?.engagedUsers ? `engaged_users:${ins.engagedUsers}` : "",
        ins?.negativeFeedback ? `negative_feedback:${ins.negativeFeedback}` : "",
      ]
        .filter(Boolean)
        .join(" | ");
      const sampleCmts = ins?.sampleComments?.length ? `\n  Comment thật của fan Mỹ: "${ins.sampleComments.slice(0, 3).join('" ; "')}"` : "";
      const cleanCaption = post.caption.replace(/\s+/g, " ").trim().slice(0, 240);
      const cleanSeedComment = post.comment
        .replace(/read\s+more\s*:\s*https?:\/\/\S+/gi, "")
        .replace(/https?:\/\/\S+/gi, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 160);
      const ctrPart =
        post.metrics.reach > 0 && post.metrics.linkClicks > 0
          ? ` | CTR_click/reach:${((post.metrics.linkClicks / post.metrics.reach) * 100).toFixed(1)}%`
          : "";
      const metricsHeadline = isScannedMetrics
        ? `Thích: ${post.metrics.reactions} | Bình luận: ${post.metrics.comments} | Chia sẻ: ${post.metrics.shares}${post.metrics.reach > 0 ? ` | Reach: ${post.metrics.reach}` : ""}${post.metrics.linkClicks > 0 ? ` | Click_link: ${post.metrics.linkClicks}${ctrPart}` : ""}${breakdownStr ? ` | Phân_rã_cảm_xúc(${breakdownStr})` : ""}`
        : "CHƯA_DÁN_LINK_QUÉT_SỐ_LIỆU (Chỉ đọc để CHỐNG LẶP CHỦ ĐỀ/CÂU HỎI — TUYỆT ĐỐI CẤM chấm bài này là 0 thích hay thất bại!)";
      return [
        `- Bài #${String(post.order).padStart(3, "0")} [${weapon} | ${imageOriginBadge}] | ${metricsHeadline}`,
        velocityParts ? `  Chỉ số sâu: ${velocityParts}` : "",
        `  Caption đã đăng: "${cleanCaption}"`,
        cleanSeedComment ? `  Comment #1 mở bát đã dùng: "${cleanSeedComment}"` : "",
        post.blogTitle.trim() ? `  Tiêu đề Blog đi kèm: "${post.blogTitle.trim()}"` : "",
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

function buildImageOriginDuelForPrompt(report: FacebookPageStrategyReport): string {
  const duel = report.imageOriginDuel;
  if (duel.aiTrackedPosts === 0 && duel.realTrackedPosts === 0) {
    return `- Tổng kho hiện có: ${duel.aiTotalPosts} bài gắn Tag Ảnh AI vs ${duel.realTotalPosts} bài Ảnh Thật HD (chưa có số liệu quét để đối đầu).`;
  }
  const aiLine =
    duel.aiTrackedPosts > 0
      ? `- Nhóm BÀI GẮN TAG ẢNH AI (Holding Sign / AI Check-In): ${duel.aiTrackedPosts} bài đã đo (tổng ${duel.aiTotalPosts} bài, trong đó ${duel.aiExplicitTaggedPosts} bài gắn Tag AI trực tiếp) | TB ${duel.aiAvgReactions} thích (Đỉnh ${duel.aiMaxReactions} thích) | TB ${duel.aiAvgComments} bình luận`
      : `- Nhóm BÀI GẮN TAG ẢNH AI: 0 bài đã đo (đang có ${duel.aiTotalPosts} bài Ảnh AI chờ đăng)`;
  const realLine =
    duel.realTrackedPosts > 0
      ? `- Nhóm BÀI ẢNH THẬT HD (Ghép ảnh thật / Album nhiều ảnh / BE HONEST / Tin nóng / Kể chuyện): ${duel.realTrackedPosts} bài đã đo (tổng ${duel.realTotalPosts} bài) | TB ${duel.realAvgReactions} thích (Đỉnh ${duel.realMaxReactions} thích) | TB ${duel.realAvgComments} bình luận`
      : `- Nhóm BÀI ẢNH THẬT HD: 0 bài đã đo (đang có ${duel.realTotalPosts} bài Ảnh Thật chờ đăng)`;
  return `${aiLine}\n${realLine}`;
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

function buildExistingBlogsCatalogForRecirculation(posts: readonly FacebookPost[]): {
  promptCatalogText: string;
  topBlogReference: string;
} {
  const withBlogs = [...posts]
    .filter((p) => Boolean(p.blogTitle.trim() || p.blogSlug.trim() || p.blogUrl.trim()))
    .sort((a, b) => b.metrics.reactions - a.metrics.reactions || b.order - a.order)
    .slice(0, 80);

  if (withBlogs.length === 0) {
    return {
      promptCatalogText: "- Chưa có bài Blog nào lưu sẵn trong thư mục Page — hãy tự gợi ý 1 chủ đề bài Blog liên quan cùng ngách để đặt thẻ Read Next kéo khách đọc bài thứ 2.",
      topBlogReference: "",
    };
  }

  const lines = withBlogs.map((item) => {
    const title = item.blogTitle.trim() || item.caption.split(/\r?\n/)[0]?.slice(0, 90) || `Bài #${item.order}`;
    const urlOrSlug = item.blogUrl.trim() || item.blogSlug.trim() || "";
    const statusTag = item.status === FB_VIA_UI.STATUS_POSTED ? "ĐÃ_ĐĂNG_FB" : "CHỜ_ĐĂNG_FB";
    const webTag = item.blogStatus === "uploaded" ? "ĐÃ_UP_WEB" : "NHÁP_WEB";
    const likes = item.metrics.reactions > 0 ? ` (${item.metrics.reactions} thích)` : "";
    return `- Bài #${String(item.order).padStart(3, "0")} [${statusTag} · ${webTag}]: "${title}"${urlOrSlug ? ` [${urlOrSlug}]` : ""}${likes}`;
  });

  const top = withBlogs[0];
  const topTitle = top.blogTitle.trim() || `Bài #${String(top.order).padStart(3, "0")}`;
  const topUrl = top.blogUrl.trim() || top.blogSlug.trim();
  return {
    promptCatalogText: lines.join("\n"),
    topBlogReference: topUrl ? `"${topTitle}" (${topUrl})` : `"${topTitle}"`,
  };
}

function buildAntiDuplicationRegistryForPrompt(
  posts: readonly FacebookPost[],
  previousPlan?: FacebookAiMarketingPlan | null,
): string {
  const sections: string[] = [];

  const unpostedQueue = [...posts]
    .filter((post) => post.status !== FB_VIA_UI.STATUS_POSTED && !hasTrackedPostMetrics(post.metrics))
    .sort((a, b) => b.order - a.order)
    .slice(0, 40);

  if (unpostedQueue.length > 0) {
    sections.push(
      `A) CÁC BÀI ĐÃ TẠO SẴN ĐANG CHỜ ĐĂNG TRONG THƯ MỤC PAGE (${unpostedQueue.length} bài — CẤM TUYỆT ĐỐI đề xuất trùng sự kiện, câu chuyện, tiêu đề Blog hoặc câu hỏi tương tác với các bài đang xếp hàng này):`,
      ...unpostedQueue.map((post) => {
        const weapon = classifyFacebookPostWeapon(post);
        const originTag = isEffectiveAiImagePost(post) ? "ẢNH_AI" : "ẢNH_THẬT";
        const captionHead = post.caption.replace(/\s+/g, " ").trim().slice(0, 170);
        const seedHead = post.comment.replace(/https?:\/\/\S+/gi, "").replace(/\s+/g, " ").trim().slice(0, 110);
        const blogPart = post.blogTitle.trim() ? ` | Blog: "${post.blogTitle.trim()}"` : "";
        const cmtPart = seedHead ? ` | Comment #1: "${seedHead}"` : "";
        return `  - Bài chờ đăng #${String(post.order).padStart(3, "0")} [${weapon} · ${originTag}]: "${captionHead}"${cmtPart}${blogPart}`;
      }),
    );
  } else {
    sections.push("A) Hàng đợi bài Chưa đăng: Hiện không có bài nháp/chờ đăng nào đang tồn trong thư mục Page.");
  }

  const olderPublished = [...posts]
    .filter((post) => post.status === FB_VIA_UI.STATUS_POSTED || hasTrackedPostMetrics(post.metrics))
    .sort((a, b) => b.order - a.order)
    .slice(22, 65);

  if (olderPublished.length > 0) {
    sections.push(
      `B) CÁC BÀI ĐÃ ĐĂNG CŨ HƠN TRONG LỊCH SỬ PAGE (${olderPublished.length} bài trước đó — CẤM đào lại y nguyên sự kiện/câu hỏi cũ):`,
      ...olderPublished.map((post) => {
        const captionHead = post.caption.replace(/\s+/g, " ").trim().slice(0, 130);
        const blogPart = post.blogTitle.trim() ? ` | Blog: "${post.blogTitle.trim()}"` : "";
        return `  - Bài cũ #${String(post.order).padStart(3, "0")}: "${captionHead}"${blogPart}`;
      }),
    );
  }

  if (previousPlan && Array.isArray(previousPlan.slots) && previousPlan.slots.length > 0) {
    sections.push(
      "C) KẾ HOẠCH 3 BÀI AI VỪA ĐỀ XUẤT Ở LẦN PHÂN TÍCH TRƯỚC (Người dùng vừa bấm 'AI Phân tích lại' -> BẮT BUỘC đổi sang 3 góc sự kiện / câu chuyện / câu hỏi MỚI TƯƠI, cấm trả lại y nguyên 3 chủ đề cũ này):",
      ...previousPlan.slots.map(
        (slot) =>
          `  - Bản cũ Bài #${slot.slotNumber} [${slot.weaponCode}]: Chủ đề "${slot.topicAndHookAngle.slice(0, 140)}" | Mở đầu mẫu: "${slot.sampleEnglishCaption.replace(/\s+/g, " ").trim().slice(0, 110)}"`,
      ),
    );
  }

  return sections.join("\n");
}

function buildAiMarketingDirectorPrompt(
  page: FacebookPage,
  posts: readonly FacebookPost[],
  report: FacebookPageStrategyReport,
  webWritingRules?: FacebookWebWritingRules | null,
  previousPlan?: FacebookAiMarketingPlan | null,
): string {
  const isLinkUnlocked = report.linkReadiness === FB_STRATEGY_CONSTANTS.READINESS_READY && !report.isReachStalledCooldown;
  const linkDomainHint = resolveLinkDomainHint(page, posts);
  const postedHistoryText = buildPostTelemetrySummaryForPrompt(posts);
  const antiDuplicationRegistryText = buildAntiDuplicationRegistryForPrompt(posts, previousPlan);
  const categoryComparisonText = buildCategoryPerformanceComparison(posts);
  const imageOriginDuelText = buildImageOriginDuelForPrompt(report);
  const funnelKpis = computeBlogFunnelKpis(page, posts);
  const { promptCatalogText } = buildExistingBlogsCatalogForRecirculation(posts);
  const todayIsoDate = new Date().toISOString().slice(0, 10);
  const sortedNewestFirst = [...posts].sort((a, b) => b.order - a.order);
  const latestOverallPost = sortedNewestFirst[0] ?? null;
  const latestPostWeapon = latestOverallPost ? classifyFacebookPostWeapon(latestOverallPost) : null;
  const latestPostIsAi = latestOverallPost ? isEffectiveAiImagePost(latestOverallPost) : false;
  const latestBoundaryDirective = latestOverallPost
    ? `Bài cuối cùng sát trước trên tường Page là Bài #${String(latestOverallPost.order).padStart(3, "0")} [${latestPostWeapon} · ${latestPostIsAi ? "ẢNH_AI" : "ẢNH_THẬT"}] -> BÀI #1 (07:30 NGÀY MAI) BẮT BUỘC PHẢI KHÁC VŨ KHÍ \`${latestPostWeapon}\`${latestPostIsAi ? " VÀ BẮT BUỘC DÙNG ẢNH_THẬT_HD HOẶC NỀN_MÀU_FB (Cấm đặt 2 bài Ảnh AI nằm sát nhau qua đêm 22:30 -> 07:30!)" : ""}!`
    : "Page chưa có bài trước đó.";

  const talkingRatioVerdict =
    funnelKpis.talkingAboutRatioPct >= 200
      ? `${funnelKpis.talkingAboutRatioPct}% (SÓNG ĐỀ XUẤT CỰC NÓNG — gấp ${(funnelKpis.talkingAboutRatioPct / 100).toFixed(1)} lần Follow)`
      : funnelKpis.talkingAboutRatioPct >= 100
        ? `${funnelKpis.talkingAboutRatioPct}% (LUỒNG ĐỀ XUẤT SUGGESTED FOR YOU ĐANG KHỎE > 100%)`
        : funnelKpis.talkingAboutRatioPct > 0
          ? `${funnelKpis.talkingAboutRatioPct}% (DƯỚI NGƯỠNG 100% — CẦN BÀI 0-LINK BƠM THÊM ĐÀ ĐỀ XUẤT)`
          : "Chưa có số liệu Talking About";

  const conversionVerdict =
    funnelKpis.ctrMeasuredPostsCount > 0
      ? `CTR thực tế (Link Clicks / Reach) = ${funnelKpis.avgLinkCtrPct}% trên ${funnelKpis.ctrMeasuredPostsCount} bài Link (Chuẩn tốt Mỹ: 3% – 8%; < 3% là Caption chưa tạo đủ khoảng trống tò mò 70/30; > 8% là phễu quá xuất sắc)`
      : funnelKpis.measuredLinkPostsCount > 0
        ? `Tỷ lệ giữ lửa Reach bài gắn Link = ${funnelKpis.linkRetentionPct}% so với bài 0-Link (TB bài Link: ${funnelKpis.linkPostAvgReactions} thích vs TB bài 0-Link: ${funnelKpis.zeroLinkAvgReactions} thích — chuẩn khỏe ≥ 35%–50%, nếu < 20% cần nâng cấp 12 từ mở đầu + thả Bình luận kép Comment #2 @followers)`
        : "Page chưa có bài gắn Link nào được đo số liệu.";

  return [
    "Bạn là GIÁM ĐỐC MARKETING & CHUYÊN GIA TỐI ƯU PHỄU TRAFFIC FACEBOOK -> BLOG ADSENSE THỊ TRƯỜNG MỸ hàng đầu, nắm vững bí quyết thực chiến từ 35 Fanpage thành công (1.358 bài đầu đời).",
    "Nhiệm vụ của bạn: Phân tích sâu toàn bộ dữ liệu tương tác, chỉ số đề xuất & chuyển đổi phễu từ các bài ĐÃ ĐĂNG của Page dưới đây, tự quyết định CƠ CẤU TỶ LỆ 3 BÀI TỐI ƯU NHẤT (không cố định cứng nhắc 2 tương tác + 1 post!) và lập KẾ HOẠCH SẢN XUẤT 3 BÀI MỚI CHO NGÀY TIẾP THEO ôm trọn từ khâu kéo Reach trên Facebook đến khâu tối đa hóa CTR bấm Link và RPM giữ chân trên Blog.",
    "",
    "=== 1. HỒ SƠ FANPAGE, ĐỘ NÓNG ĐỀ XUẤT & CHỈ SỐ CHUYỂN ĐỔI PHỄU BLOG ===",
    `- Ngày lập kế hoạch thực tế hiện tại (UTC): ${todayIsoDate} (BẮT BUỘC kiểm chứng tình trạng sinh-tử, tuổi tác, kỷ niệm và đội hình nhân vật tính đến đúng năm hiện tại — ví dụ chồng Dolly Parton là ông Carl Dean đã qua đời ngày 03/03/2025 nên cấm tuyệt đối viết câu chúc mừng ở thì hiện tại như ông vẫn còn sống hôm nay!)`,
    `- Tên Page: ${page.name}${page.username ? ` (@${page.username})` : ""}`,
    `- Danh mục: ${page.category || "Fanpage Mỹ"} | Ngách/Chủ đề trọng tâm: ${report.subjectLabel} (Tệp độc giả Mỹ 35–70+ tuổi thích đọc sâu, RPM cao)`,
    `- Bio Page: ${page.bio || "(chưa có)"}`,
    `- Website / Domain rút gọn: ${linkDomainHint}`,
    `- Số người theo dõi (Followers): ${page.followersCount.toLocaleString("en-US")}${page.followersDelta ? ` (Biến động gần nhất: ${page.followersDelta > 0 ? `+${page.followersDelta}` : page.followersDelta})` : ""}`,
    `- Số người đang nói về trang (Talking About This): ${(page.talkingAboutCount ?? 0).toLocaleString("en-US")} -> Tỷ lệ Talking About / Followers: ${talkingRatioVerdict}`,
    `- Chẩn đoán định lượng Phễu chuyển đổi Blog & CTR hiện tại: ${conversionVerdict}`,
    `- Thống kê bài đã đo: ${report.trackedPostsCount}/${report.postedCount} bài đã đăng | TB lượt thích: ${report.avgReactions}/bài | Cao nhất: ${report.maxReactions} thích | TB bình luận: ${report.avgComments}/bài | TB chia sẻ: ${report.avgShares}/bài`,
    `- Số bài đạt ≥ 500 thích tích lũy trong 7 ngày gần nhất: ${report.breakoutPostsCount} bài (Tổng lịch sử: ${report.allTimeBreakoutPostsCount} bài) | Đang bị chững Reach < 100 thích 2 ngày liền: ${report.isReachStalledCooldown ? "CÓ (BẮT BUỘC NGẮT LINK HỒI REACH)" : "KHÔNG"}`,
    `- Quyền gắn Link Web ngày mai: ${isLinkUnlocked ? "ĐÃ ĐỦ CHUẨN MỞ KHÓA LINK WEB -> Bạn được toàn quyền quyết định gắn Link Blog ở Comment #1 cho 0, 1, 2 hoặc cả 3 bài tùy sức khỏe Reach & độ giữ lửa bài Link thực tế của Page!" : "CHƯA MỞ LINK WEB (GIỮ 100% 0-LINK CẢ 3 BÀI; mọi Bài Post phải dùng STORY_0LINK thay vì gắn Link để luyện thói quen đọc chữ và bảo vệ Page không bị bóp Reach sớm)"}`,
    `- Chốt chặn chuyển ngày trên tường Page: ${latestBoundaryDirective}`,
    "So sánh trực tiếp hiệu quả giữa Bài Tương Tác vs Bài Post trên Page này:",
    categoryComparisonText,
    "Đối đầu trực tiếp hiệu suất theo TAG NGUỒN ẢNH (`Ảnh AI` vs `Ảnh Thật HD`) trên Page này:",
    imageOriginDuelText,
    "-> YÊU CẦU PHÂN TÍCH TAG ẢNH AI: Bạn BẮT BUỘC đọc kỹ số liệu đối đầu `Ảnh AI` vs `Ảnh Thật HD` ở trên! Nếu Ảnh AI trên Page đang kéo tương tác vượt trội hơn hẳn Ảnh Thật thì giữ 1 bài Ảnh AI/ngày ở khung mồi Reach; ngược lại nếu Ảnh AI đang tụt tương tác thấp hơn Ảnh Thật (dấu hiệu fan Mỹ ngán AI / AI Fatigue) hoặc hàng đợi chờ đăng vừa có bài `ẢNH_AI`, hãy mạnh dạn giảm về **0 bài Ảnh AI (dùng 100% Ảnh Thật HD / Nền màu cho cả 3 bài ngày mai)** và nêu rõ nhận định này trong `executiveDiagnosis` & `weaknessAndFixes`!",
    "",
    "Kho bài viết Blog Web đã có sẵn của Page (dùng để: [1] CẤM đề xuất trùng lại chủ đề Blog đã viết, và [2] Chọn bài cũ phù hợp chèn thẻ 'Read Next / Bài đọc tiếp' giữ chân khách đọc bài thứ 2 trên Web):",
    promptCatalogText,
    "",
    "=== 2. DỮ LIỆU ĐÃ QUÉT CỦA TỪNG BÀI VIẾT TRƯỚC ===",
    postedHistoryText,
    "",
    "=== 2B. SỔ ĐĂNG KÝ CHỐNG LẶP 100% (BÀI CHỜ ĐĂNG + LỊCH SỬ CŨ + BẢN ĐỀ XUẤT TRƯỚC) ===",
    antiDuplicationRegistryText,
    "QUY TẮC CHỐNG LẶP 4 TẦNG BẮT BUỘC:",
    "- Tầng 1 (Cấm trùng sự kiện/tiêu đề): Khi thấy 1 bài cũ nổ cao ở Mục 2, bạn CHỈ ĐƯỢC KẾ THỪA 'CÔNG THỨC CẢM XÚC / LOẠI VŨ KHÍ', TUYỆT ĐỐI CẤM xào lại cùng sự kiện, cùng giai thoại hay cùng tiêu đề Blog với bất kỳ bài nào trong Mục 1, Mục 2 và Mục 2B!",
    "- Tầng 2 (Cấm trùng nhân vật phụ / mối quan hệ gần): Nếu trong 10 bài gần nhất hoặc hàng đợi chờ đăng đã có bài khai thác một nhân vật phụ / người bạn đời / cửa hàng / vụ va chạm cụ thể (VD: đã có bài viết về cuộc hôn nhân với người chồng/vợ, hoặc đã có bài về cửa hàng Las Vegas), CẤM đề xuất lại chủ đề xoay quanh nhân vật phụ/địa điểm đó trong ngày mai!",
    "- Tầng 3 (Cấm lặp câu hỏi & bài hát/trận đấu mở bát Comment #1): Đọc kỹ dòng `Comment #1 mở bát đã dùng` ở Mục 2 & 2B — nếu bài trước vừa hỏi bài hát kỷ niệm và mở bát bằng bài 'Coat of Many Colors', thì ngày mai TUYỆT ĐỐI CẤM hỏi lại câu hỏi đó và CẤM nhắc lại 'Coat of Many Colors' trong Comment #1!",
    "- Tầng 4 (Kiểm chứng sinh-tử & sự thật 100%): Tuyệt đối kiểm tra nhân vật được nhắc đến còn sống hay đã qua đời tính đến " + todayIsoDate + " (cấm viết lời chúc ở thì hiện tại cho người đã mất; với thể thao cấm bịa tin chuyển nhượng/chấn thương giả).",
    "",
    "=== 3. QUYỀN QUYẾT ĐỊNH CƠ CẤU 3 BÀI LINH HOẠT THEO PHÂN TÍCH (KHÔNG CỐ ĐỊNH 2 TƯƠNG TÁC + 1 POST!) ===",
    "Bạn PHẢI dựa vào dữ liệu thực tế ở mục 1 & 2 để chọn 1 trong các cơ cấu 3 bài dưới đây cho ngày mai và sắp xếp thứ tự đăng (07:30 -> 20:00 -> 22:30) thông minh nhất:",
    "- Phương án A — `3 Bài Tương Tác (0 Post)`: Áp dụng khi Page mới / TB thích còn yếu (< 100–120 thích) / đang chững Reach < 100 thích 2 ngày liền / hoặc Talking About / Followers < 30% cần dồn 3 vũ khí Tương tác 0-Link khác nhau hoàn toàn để bơm lại Reach cấp tốc.",
    "- Phương án B — `2 Bài Tương Tác + 1 Bài Post`: Công thức bọc lót Reach khi đang nuôi thói quen đọc (2 Tương tác + 1 STORY_0LINK — cây cầu vàng luyện tệp fan quen đọc chữ dài trên tường Page) hoặc mới lên Mốc 2 mở khóa Link / bài Link đang bị lệch pha Reach so với bài 0-Link (cần 2 bài Tương tác làm xe kéo bảo vệ tổng Reach cho 1 bài BLOG_LINK_POST đặt ở khung giờ vàng).",
    "- Phương án C — `1 Bài Tương Tác + 2 Bài Post (2 Post + 1 Tương tác)`: Áp dụng khi Page có đà đề xuất khỏe (Mốc 3: ≥ 3 bài ≥ 500 thích, Talking About / Followers > 100%, hoặc fan Mỹ trên Page đọc bài Post rất tốt). Dùng 1 Bài Tương tác giữ lửa + 2 Bài Post khai thác sâu.",
    "- Phương án D — `3 Bài Post (0 Tương tác thuần)`: Áp dụng khi Page đang ở đỉnh sóng viral bùng nổ (Talking About / Followers cực nóng ≥ 200%, nhiều bài nổ lớn, bài Post / bài Link giữ lửa tốt không tụt Reach, hoặc ngách đang có sự kiện chấn động). Đánh cả 3 Bài Post ở 3 góc nhân vật/sự kiện hoàn toàn khác nhau!",
    "",
    "=== 4. BỘ QUY TẮC VIẾT BÀI SKILL 35 PAGE, LUẬT PHÂN PHỐI META & 4 ĐÒN BẨY PHỄU BLOG (BẮT BUỘC TUÂN THỦ) ===",
    "1) Quy tắc chung & LUẬT PHÂN PHỐI META (`Meta Content Distribution Guidelines`):",
    "   - Đúng 3 bài/ngày ở 3 khung giờ vàng cố định (Bài #1: 07:30 VN = 18:30 tối Mỹ, UTC 00:30Z | Bài #2: 20:00 VN = 07:00 sáng Mỹ, UTC 13:00Z | Bài #3: 22:30 VN = 09:30 sáng Mỹ, UTC 15:30Z). 0% Video/Reel.",
    "   - **LUẬT CHỐNG GIẢM PHÂN PHỐI CỦA META (BẮT BUỘC CHO CẢ 3 BÀI):** Meta chính thức bóp Reach (*Feed Demotion*) và tước đề xuất *Suggested for you* đối với 3 hành vi sau — BẠN CẤM TUYỆT ĐỐI VI PHẠM:",
    "     (a) *Withholding Information Clickbait (Giấu thông tin câu mồi):* Cấm viết kiểu úp mở giấu tên/giấu sự kiện (*\"You won't believe what he just did...\"*, *\"A shocking roster move nobody saw coming...\"*). Phải nêu rõ ràng, minh bạch Ai + Đã làm gì ngay từ câu đầu (*Set Clear Expectations*).",
    "     (b) *Exaggeration & AI Slop Clichés (Phóng đại giật gân & văn mẫu AI):* Cấm tuyệt đối các cụm sặc mùi AI (*\"has the ENTIRE NFL talking\"*, *\"sent shockwaves through...\"*, *\"left fans speechless\"*, *\"broke the internet\"*) và cấm gắn mác `JUST IN / BREAKING` cho tin chưa xác thực.",
    "     (c) *Engagement Bait (Câu kéo tương tác lộ liễu):* Cấm dụ thả biểu tượng cảm xúc/share/tag (*\"Drop a ❤️ if...\"*, *\"Like = A, Love = B\"*, *\"Share this with 3 friends\"*). Meta chỉ ưu tiên **Câu hỏi thảo luận tự nhiên (*Authentic Discussion*)**.",
    "2) QUY TẮC TRẦN TỐI ĐA `1 BÀI ẢNH AI / NGÀY` & TỐI ĐA `1 BÀI ALBUM NHIỀU ẢNH / NGÀY` (BẮT BUỘC):",
    "   - **TỐI ĐA 1 BÀI ẢNH AI / NGÀY:** Cấm xếp cả `W1_HOLDING_SIGN` và `W3_LOYALTY_CHECKIN` trong cùng 1 ngày!",
    "   - **TỐI ĐA 1 BÀI ALBUM NHIỀU ẢNH RỜI (`photoCountSuggestion = 3..5`) / NGÀY:** Trong 3 bài của 1 ngày, **CHỈ ĐƯỢC CHỌN TỐI ĐA 1 BÀI DUY NHẤT** dùng Album 3–5 ảnh thật rời (ưu tiên dành suất Album này cho bài `BLOG_LINK_POST` hoặc `STORY_0LINK` để lấy `Photo Clicks` bảo vệ Reach); **2 bài còn lại trong ngày BẮT BUỘC đặt `photoCountSuggestion = 1`** (1 ảnh đơn hoặc Status nền màu) để tường Page tương phản đẹp mắt và không bắt người vận hành đăng nhiều Album liền nhau!",
    `   - Điều tiết Ảnh AI theo giai đoạn Page: ${isLinkUnlocked ? "Page ĐÃ MỞ LINK BLOG -> Ưu tiên 80% các vũ khí 100% ẢNH THẬT HD thảo luận tự nhiên (`W5_NEWS_DEBATE`, `W2_TRIPLE_COLLAGE`), chỉ chêm Ảnh AI cách ngày (2–3 bài/tuần) như liều giữ nhiệt." : "Page ĐANG NUÔI MỞ ĐỀ XUẤT / CỨU REACH -> Được dùng tối đa 1 bài Ảnh AI/ngày kết hợp 2 bài Ảnh Thật HD / Nền màu."}`,
    "   - Khi dùng `W1_HOLDING_SIGN`: KHÔNG đóng khung lặp cụm `HIT A BIG YES` mỗi ngày. Xoay vòng câu chữ trên bảng đời thường tự nhiên (`\"Be honest — do you still believe in us this season?\"`, `\"Where are you tuning in from today?\"`, `\"Describe his legacy in ONE word!\"`).",
    "3) Khi một vị trí dùng BÀI TƯƠNG TÁC (`postCategory = \"ENGAGEMENT\"`, `isLinkSlot = false`) — Chọn 1 trong 5 vũ khí (CẤM lặp vũ khí trong cùng ngày & cấm trùng bài cuối hôm trước):",
    "   - `W1_HOLDING_SIGN` (`imageSourceMode = \"AI_GENERATED\"`, `photoCountSuggestion = 1`): AI vẽ nhân vật cầm bảng câu hỏi xoay vòng tự nhiên + Trang phục/Bối cảnh/Ánh sáng MỚI. Caption: siêu ngắn 1 câu hỏi đời thường (`6–14 từ`). Comment #1: `@followers` + mở bát.",
    "   - `W2_TRIPLE_COLLAGE` (`imageSourceMode = \"REAL_HD\"`): 100% ẢNH THẬT HD SẠCH 0 CHỮ, 0 watermark. Nếu trong ngày chưa có bài nào dùng Album nhiều ảnh thì có thể chọn Photo Dump `photoCountSuggestion = 3..4`; nếu bài Post trong ngày đã dùng Album thì BẮT BUỘC đặt `photoCountSuggestion = 1` (ghép 3 khung: 1 lớn trái 56% + 2 nhỏ phải 44%, viền trắng 6–8px). **CAPTION SIÊU NGẮN 1 DÒNG (`4–18 từ`, chuẩn Steelers `\"Back to work 🫡\"`)** — cấm viết dài! Comment #1: `@followers` + mở bát.",
    "   - `W3_LOYALTY_CHECKIN` (`imageSourceMode = \"AI_GENERATED\"`, `photoCountSuggestion = 1`): AI vẽ chân dung điện ảnh nửa dưới tối sâu, chữ `Candara Bold` Sentence Case (CẤM Impact / hộp đen viền vàng). Caption: 2–3 `#Hashtag` hoặc 2–3 dòng khẩu hiệu siêu ngắn. Comment #1: `@followers Checking in from...`",
    "   - `W4_COLORED_STATUS` (`imageSourceMode = \"FB_NATIVE_COLOR\"`, `photoCountSuggestion = 1`): 0% đăng ảnh `.png`, chọn Nền Màu gốc FB ≤ 115 ký tự, công thức 2 vế cài đúng 1 `#Hashtag` giữa câu. Comment #1: `@followers` + chọn phe.",
    "   - `W5_NEWS_DEBATE` (`imageSourceMode = \"REAL_HD\"`, `photoCountSuggestion = 1`): 100% ẢNH THẬT HD 4:5 (Thẻ `BE HONEST` 62%/38% đáy trắng chữ đỏ; HOẶC Tin nóng tràn viền `Candara Bold` Sentence Case chọn phe; HOẶC Lưới `3×3` `A–I`). Caption ngắn 1–2 câu (`12–28 từ`) mở thảo luận thật sự (tránh Comment Bait máy móc).",
    "4) Khi một vị trí dùng BÀI POST (`postCategory = \"POST\"`) — Áp dụng CAPTION NGẮN GỌN CHUẨN LUẬT META (`PITTSBURGH STEELERS` STYLE) & LÁ CHẮN BẢO VỆ LINK:",
    "   - Nếu là `STORY_0LINK` (`isLinkSlot = false`, `imageSourceMode = \"REAL_HD\"`): Nếu là suất Album duy nhất trong ngày thì đặt `photoCountSuggestion = 3..4`, ngược lại đặt `photoCountSuggestion = 1` (ghép đôi 2 ảnh thật HD SẠCH 0 CHỮ). Vì bài này **không có Link Blog**, kể câu chuyện có thật súc tích trên FB trong `45–85 từ` (2–3 đoạn ngắn rõ ràng, 0% giật tít phóng đại) + 1 câu hỏi cảm xúc cuối bài + Comment #1 `@followers` mở bát (xóa thư mục `blog/`).",
    `   - Nếu là \`BLOG_LINK_POST\` (\`isLinkSlot = true\`, \`imageSourceMode = "REAL_HD"\`, CHỈ DÙNG KHI ĐÃ MỞ KHÓA LINK): Ưu tiên dành suất **Album 3–5 ảnh thật HD rời duy nhất trong ngày (\`photoCountSuggestion = 4\`)** cho bài này để bơm Photo Clicks bảo vệ Reach (hoặc \`1\` nếu tin 1 khoảnh khắc):`,
    "     * Đòn bẩy 1 — **CẤU TRÚC CAPTION NGẮN GỌN `22 – 50 TỪ` CHUẨN LUẬT META & CÔNG THỨC `PITTSBURGH STEELERS` (KHÔNG BỊ CẮT `SEE MORE`!):**",
    "       + Nghiên cứu từ các bài Page lớn Mỹ (*Pittsburgh Steelers*: 25–32 từ/bài) và *Meta Content Distribution Guidelines*: Caption bài gắn Link **TUYỆT ĐỐI KHÔNG VIẾT DÀI 4 ĐOẠN** và **KHÔNG GIẤU MỒI CLICKBAIT**!",
    "       + **Đoạn 1 (`1–2 câu sự thật sắc gọn · 18–34 từ`):** Tóm tắt thẳng, minh bạch, ấm áp hoặc sắc nét **Ai + Đã làm hành động/phát ngôn thật gì + Ở đâu/Khi nào** (VD chuẩn Steelers: `\"On Tuesday, Alex Highsmith donated winter coats and beanies to youth from Urban Impact Foundation to make sure they are prepared for the cold months ahead.\"`). Nhờ ngắn gọn 2–3 dòng không bị cắt `See more`, toàn bộ ảnh/Album hiện trọn trên điện thoại và **khung Bình luận chứa Link nằm ngay sát dưới ảnh**!",
    "       + **Đoạn 2 (`1 câu hỏi thảo luận tự nhiên · 8–14 từ`, ghi vào `debateClosingQuestion`):** Đặt 1 câu hỏi quan điểm thật sự (*Authentic Discussion*, không phạm luật Engagement Bait) để fan bình luận ngay trong 15 phút đầu.",
    "       + Trong `curiosityGapHook`: Ghi rõ **Sự phân vai minh bạch FB vs Blog** (Caption FB 22–50 từ nêu trọn sự kiện chính để vượt chuẩn minh bạch của Meta -> Bài Blog 750–950 từ cung cấp chi tiết hậu trường, trích dẫn đầy đủ, số liệu & 4 ảnh thật HD cho người muốn đọc sâu). **CẤM 100% từ khóa nhắc đến link/comments/👇👇👇 và CẤM đặt `bit.ly` trên Caption.**",
    `     * Đòn bẩy 2 — Kỹ thuật Thả Link 'Trễ 10–15 phút' + Bình luận kép: Tại Phút 0 lúc vừa đăng bài, thả trước bình luận mở bát \`sampleSecondComment\` (gắn \`@followers\` đặt câu hỏi thảo luận tự nhiên, 0% URL) để bài qua vòng xét duyệt 15 phút đầu như bài 0-Link! Sau 10–15 phút có tương tác đầu mới thả \`sampleFirstComment\` sạch đúng 2 dòng: "Read more:\\n${linkDomainHint}".`,
    "     * Đòn bẩy 3 — Bảo vệ điểm uy tín Domain 3 giây đầu trên Blog (Above-the-fold & Mobile Scroll): Trong `blogTopicAndAngle`, chỉ đạo rõ: (a) Tiêu đề H1 + ảnh mở bài khớp 100% với sự kiện ở Caption FB (0% giật tít lệch nội dung phạm luật Meta), (b) **3 câu đầu tiên (Above-the-fold) đi thẳng vào chi tiết đắt giá nhất của câu chuyện, không đặt quảng cáo/pop-up che màn hình đầu trên Mobile** để chống thoát trang < 3s, (c) Dàn ý 750–950 từ tách mỗi đoạn 1 câu ngắn (~70 từ/ads) + 4 ảnh sự kiện thật HD 1280×720 kèm chú thích.",
    "     * Đòn bẩy 4 — Vòng lặp đọc bài thứ 2 (Internal Recirculation / Read Next tăng +35% RPM): Trong `blogReadNextSuggestion`, chọn 1 bài Blog phù hợp từ kho Blog có sẵn ở mục 1 để chèn thẻ 'Read Next'.",
    ...(webWritingRules?.rulesText ? [`5) Quy cách viết Web bắt buộc cho mọi bài BLOG_LINK_POST: ${webWritingRules.rulesText.replace(/\s+/g, " ").trim()}`] : []),
    "",
    "=== 5. ĐỊNH DẠNG JSON TRẢ VỀ BẮT BUỘC (CHỈ TRẢ VỀ DUY NHẤT 1 OBJECT JSON HỢP LỆ, KHÔNG BỌC GIẢI THÍCH NGOÀI JSON) ===",
    "Toàn bộ phần phân tích/chỉ đạo viết bằng TIẾNG VIỆT sắc sảo như Giám đốc Marketing thực chiến; riêng `sampleEnglishCaption`, `sampleFirstComment` và `sampleSecondComment` viết bằng TIẾNG ANH chuẩn bản xứ Mỹ thu hút cực mạnh và dùng ngay được.",
    stringifyJson(
      {
        dailyMixSummary:
          "Tóm tắt ngắn gọn cơ cấu 3 bài đã chọn (VD: '2 Tương tác · 1 Bài Post (1 Link)', '1 Tương tác · 2 Bài Post (2 Link)', '3 Bài Post (3 Link)', hoặc '3 Tương tác (0-Link)')",
        dailyMixRationale:
          "Giải thích 2–3 câu vì sao dựa trên tỷ lệ Talking About/Follow, tốc độ thích/giờ và độ giữ lửa bài Link lại chọn cơ cấu này.",
        executiveDiagnosis:
          "Chẩn đoán sâu 3–4 câu về sức khỏe Reach đề xuất (Talking About/Follow, tốc độ thích/giờ, tỷ lệ bình luận/thích, nhân vật/cảm xúc fan Mỹ đang cuồng nhất).",
        conversionDiagnosis:
          "Chẩn đoán chuyên sâu 2–3 câu về Phễu chuyển đổi sang Blog (bắt bệnh CTR / độ lệch Reach bài Link, cách dùng Caption ngắn 22–50 từ chuẩn Luật Meta đẩy khung Bình luận sát dưới ảnh + Bình luận kép trễ 10–15p + Read Next để tăng click & RPM).",
        winningPatterns: [
          "Điểm thắng #1 rút ra từ bài có số liệu cao nhất trên Page (nêu rõ mã bài, con số, nhân vật/góc đánh)",
          "Điểm thắng #2 về khung giờ / tỷ lệ bình luận / điểm chạm cảm xúc của tệp fan Mỹ 35–70+ tuổi",
        ],
        weaknessAndFixes: [
          "Điểm yếu hoặc rủi ro #1 (VD: lý do bài gắn Link bị tụt Reach hoặc Caption kể lộ 100% làm mất click) + cách khắc phục cụ thể",
          "Điểm cần tránh #2 để không lặp nhân vật/định dạng hoặc làm loãng tệp độc giả đọc chữ",
        ],
        linkStrategyDecision:
          "Kết luận dứt khoát số lượng bài gắn Link ngày mai (0, 1, 2 hay 3 bài) dựa trên mốc tích lũy 3–7 ngày và độ giữ lửa của bài Link.",
        freeTrafficHijackTip:
          "Nếu có bài 0-Link vừa nổ ≥ 300–500 thích, chỉ rõ mã bài đó, chủ đề bài Blog cần viết và câu bình luận tiếng Anh mẫu thả dưới bài nổ đó để hứng Traffic miễn phí 0% rủi ro bóp Reach.",
        orderStrategyRationale:
          "Giải thích chiến thuật cơ cấu & thứ tự tung 3 bài (07:30 -> 20:00 -> 22:30): bài nào làm 'xe kéo' bọc lót Reach, bài nào thu hoạch click Blog.",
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
            photoCountSuggestion: 1,
            topicAndHookAngle: "Nhân vật cụ thể + chủ đề/câu chuyện/câu hỏi đánh trúng tâm lý fan Mỹ (100% KHÔNG TRÙNG bài cũ/chờ đăng)",
            whyOrderAndTiming: "Vì sao chọn dạng bài này và đặt ở vị trí mở màn 07:30 VN (18:30 tối Mỹ)",
            visualDirection: "Chỉ đạo chi tiết làm ảnh 1080×1350 đúng quy chuẩn của weaponCode đã chọn",
            captionDirection: "Chỉ đạo cách viết Caption tuân thủ Luật Phân Phối Meta (ngắn gọn, minh bạch, 0% clickbait/văn mẫu AI)",
            curiosityGapHook: "Nếu isLinkSlot = true: ghi rõ phân vai Caption FB ngắn 22–50 từ nêu sự kiện chính -> Bài Blog 750–950 từ mở rộng chiều sâu nào; nếu false thì để rỗng",
            debateClosingQuestion: "Nếu isLinkSlot = true: 1 câu hỏi thảo luận tự nhiên (8–14 từ, không phạm luật Engagement Bait) ở cuối Caption; nếu false để rỗng",
            sampleEnglishCaption: "Bản Caption tiếng Anh hoàn chỉnh chuẩn Luật Meta (nếu isLinkSlot = true: NGẮN GỌN 22–50 TỪ chuẩn Pittsburgh Steelers, minh bạch, 0% giật tít mùi AI, 0% nhắc link/comments)",
            firstCommentDirection: "Chỉ đạo cách thả bình luận (nếu isLinkSlot = true: Phút 0 thả @followers mở bát giữ 0-Link -> Sau 10–15p mới thả Link sạch 2 dòng)",
            sampleFirstComment: "Comment tiếng Anh (hoặc Read more:\\nURL sạch 2 dòng thả sau 10–15 phút nếu isLinkSlot = true)",
            sampleSecondComment: "Nếu isLinkSlot = true: bình luận mở bát Phút 0 tiếng Anh gắn @followers mồi tranh luận (0% URL) để vượt vòng kiểm duyệt 15 phút đầu; nếu false để rỗng",
            blogTopicAndAngle:
              "Nếu isLinkSlot = true: Tiêu đề H1 + 3 câu mở đầu Above-the-fold giải đáp ngay điểm neo 30% + dàn ý 750–950 từ (~70 từ/ads) + gợi ý 4 ảnh thật 1280×720 kèm chú thích; nếu false để rỗng",
            blogReadNextSuggestion:
              "Nếu isLinkSlot = true: Gợi ý thẻ Read Next trỏ về bài Blog có sẵn của Page (hoặc chủ đề bài thứ 2 sát sườn) để giữ chân khách đọc thêm bài nữa; nếu false để rỗng",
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
            photoCountSuggestion: 1,
            topicAndHookAngle: "Nhân vật / câu chuyện có thật / góc tương tác cụ thể (khác hẳn Bài #1 và 100% không trùng kho cũ/chờ đăng; đặt photoCountSuggestion = 3..5 nếu dùng Album nhiều ảnh thật rời, hoặc 1 nếu 1 ảnh)",
            whyOrderAndTiming: "Vì sao đặt bài này ở khung 20:00 VN (07:00 sáng Mỹ uống cà phê đọc báo)",
            visualDirection: "Nếu photoCountSuggestion >= 3: mô tả cụ thể từng ảnh trong Album 3–5 file ảnh thật HD rời (media_1.jpg..media_4.jpg, 0 chữ đè); nếu = 1: chỉ đạo 1 ảnh 1080×1350",
            captionDirection: "Chỉ đạo cách viết Caption ngắn súc tích chuẩn Luật Meta (0% giấu thông tin, 0% văn mẫu AI)",
            curiosityGapHook: isLinkUnlocked
              ? "Caption FB ngắn 22–50 từ tóm tắt minh bạch sự kiện chính -> Bài Blog 750–950 từ khai thác sâu chi tiết hậu trường, trích dẫn & số liệu"
              : "",
            debateClosingQuestion: isLinkUnlocked
              ? "1 câu hỏi thảo luận tự nhiên (8–14 từ) khơi gợi quan điểm fan ở cuối Caption"
              : "",
            sampleEnglishCaption: "Bản Caption tiếng Anh hoàn chỉnh chuẩn Luật Meta (nếu isLinkSlot = true: NGẮN GỌN 22–50 TỪ kiểu Pittsburgh Steelers, không bị cắt See more, 0% từ khóa nhắc link/comments)",
            firstCommentDirection: isLinkUnlocked
              ? "Phút 0 thả bình luận @followers mở bát giữ bài ở dạng 0-Link -> Sau 10–15 phút có tương tác đầu mới thả bình luận Link sạch 2 dòng (nếu lên lịch tự động thì kèm cả 2 bình luận)."
              : "Chỉ đạo cách thả Comment #1 mở bát",
            sampleFirstComment: isLinkUnlocked ? `Read more:\n${linkDomainHint}` : "@followers ...",
            sampleSecondComment: isLinkUnlocked
              ? "@followers ... (bình luận mở bát Phút 0 không chứa URL, đặt câu hỏi tranh luận sắc bén để bài vượt vòng kiểm duyệt 15 phút đầu)"
              : "",
            blogTopicAndAngle:
              "Điền Tiêu đề H1 + Mở đầu Above-the-fold 3 giây + dàn ý 750–950 từ + 4 ảnh thật 1280×720 nếu isLinkSlot = true; để rỗng nếu false",
            blogReadNextSuggestion:
              "Điền bài đọc tiếp (Read Next) từ kho Blog có sẵn của Page để nhân x1.4 doanh thu nếu isLinkSlot = true; để rỗng nếu false",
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
            photoCountSuggestion: 1,
            topicAndHookAngle: "Nhân vật / chủ đề / câu chuyện hoàn toàn mới khác Bài #1, Bài #2 và 100% không trùng bài cũ/chờ đăng",
            whyOrderAndTiming: "Vì sao đặt bài này ở khung khóa sổ 22:30 VN (09:30 sáng Mỹ)",
            visualDirection: "Chỉ đạo hình ảnh chi tiết đúng quy chuẩn của weaponCode đã chọn",
            captionDirection: "Chỉ đạo cách viết Caption ngắn gọn chuẩn Luật Meta (tối đa 1 bài Album nhiều ảnh trong cả ngày)",
            curiosityGapHook: "Điền phân vai Caption ngắn FB -> Chiều sâu Blog nếu isLinkSlot = true; để rỗng nếu false",
            debateClosingQuestion: "Điền 1 câu hỏi thảo luận tự nhiên nếu isLinkSlot = true; để rỗng nếu false",
            sampleEnglishCaption: "Bản Caption tiếng Anh hoàn chỉnh chuẩn Luật Meta (ngắn gọn, 0% văn mẫu AI, 0% từ khóa câu link)",
            firstCommentDirection: "Chỉ đạo Comment đúng chuẩn Skill",
            sampleFirstComment: "@followers ...",
            sampleSecondComment: "Điền bình luận mở bát Phút 0 @followers nếu isLinkSlot = true; để rỗng nếu false",
            blogTopicAndAngle: "Điền cấu trúc Blog Above-the-fold + 750–950 từ nếu isLinkSlot = true; để rỗng nếu false",
            blogReadNextSuggestion: "Điền thẻ Read Next nếu isLinkSlot = true; để rỗng nếu false",
          },
        ],
      },
      null,
      2,
    ),
  ].join("\n");
}

const LINK_BAIT_TAIL_REGEX =
  /\s*(?:\b(?:(?:read\s+(?:the\s+)?(?:full\s+)?)?(?:analysis|story|article|details|report|more|link)\s+in\s+(?:the\s+)?(?:first\s+)?comments?|check\s+(?:out\s+)?(?:the\s+)?(?:first\s+)?comments?|see\s+(?:the\s+)?first\s+comment|read\s+more\s+below|full\s+story\s+below|click\s+(?:the\s+)?link(?:\s+below)?|link\s+below)\b)[.!?👇\s]*/gi;

function sanitizeLinkPostCaption(caption: string): string {
  const cleaned = caption
    .replace(LINK_BAIT_TAIL_REGEX, " ")
    .replace(/👇\s*👇+/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
  return cleaned || caption.trim();
}

function extractClosingQuestionFromCaption(caption: string): string {
  const lines = caption
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const lastLine = lines[lines.length - 1] || "";
  if (!lastLine.includes("?")) return "";
  const sentences = lastLine.match(/[^.!?]*\?/g);
  return sentences && sentences.length > 0 ? sentences[sentences.length - 1].trim() : "";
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

function normalizeSecondBoosterComment(rawComment: string, subjectLabel: string): string {
  const withoutUrls = rawComment.replace(/https?:\/\/\S+/gi, "").replace(/\bread\s+more\s*:/gi, "").trim();
  if (!withoutUrls) {
    return `@followers Where do you honestly stand on this ${subjectLabel} story? Drop your take below! 👇`;
  }
  return /^@(?:followers|everyone)\b/i.test(withoutUrls) ? withoutUrls : `@followers ${withoutUrls}`;
}

export function normalizeAiMarketingSlots(
  rawSlots: ReadonlyArray<Record<string, unknown>>,
  fallbackSlots: FacebookPageStrategyReport["nextDaySlots"],
  options: {
    allowLinkSlots: boolean;
    lastPostedEngagementWeapon?: string | null;
    lastPostUsedAiImage?: boolean;
    linkDomainHint?: string;
    subjectLabel?: string;
    topBlogReference?: string;
  },
): FacebookAiMarketingSlotPlan[] {
  const {
    allowLinkSlots,
    lastPostedEngagementWeapon = null,
    lastPostUsedAiImage = false,
    linkDomainHint = "https://feji.in/<slug>",
    subjectLabel = "Page",
    topBlogReference = "",
  } = options;
  const usedEngagementCodes = new Set<string>();
  let aiGeneratedSlotsCount = 0;

  const prelimSlots: FacebookAiMarketingSlotPlan[] = fallbackSlots.map((fallbackSlot) => {
    const matchedRaw =
      rawSlots.find((candidate) => Number(candidate?.slotNumber) === fallbackSlot.slotNumber) ??
      rawSlots[fallbackSlot.slotNumber - 1];

    const resolved = resolveRequestedWeaponCode(matchedRaw, fallbackSlot.weaponCode, allowLinkSlots);
    let effectiveWeaponCode = resolved.weaponCode;
    const isLinkSlot = resolved.isLinkSlot;
    const postCategory = resolved.postCategory;
    let rotatedEngagementTitle = "";

    if (postCategory === "ENGAGEMENT") {
      const candidateIsAi = IMAGE_MODE_BY_WEAPON[effectiveWeaponCode] === "AI_GENERATED";
      const violatesMaxOneAiPerDay = candidateIsAi && aiGeneratedSlotsCount >= 1;
      const violatesLastWeaponAdjacency =
        fallbackSlot.slotNumber === 1 &&
        Boolean(lastPostedEngagementWeapon) &&
        effectiveWeaponCode === lastPostedEngagementWeapon;
      const violatesBackToBackAiAcrossDay =
        fallbackSlot.slotNumber === 1 && lastPostUsedAiImage && candidateIsAi;
      const disallowAiOnThisSlot =
        aiGeneratedSlotsCount >= 1 || (fallbackSlot.slotNumber === 1 && lastPostUsedAiImage);

      if (
        usedEngagementCodes.has(effectiveWeaponCode) ||
        violatesMaxOneAiPerDay ||
        violatesLastWeaponAdjacency ||
        violatesBackToBackAiAcrossDay
      ) {
        const replacement =
          ENGAGEMENT_ROTATION_ORDER.find(
            (item) =>
              !usedEngagementCodes.has(item.code) &&
              item.code !== lastPostedEngagementWeapon &&
              (!disallowAiOnThisSlot || item.mode !== "AI_GENERATED"),
          ) ??
          ENGAGEMENT_ROTATION_ORDER.find(
            (item) =>
              !usedEngagementCodes.has(item.code) &&
              (!disallowAiOnThisSlot || item.mode !== "AI_GENERATED"),
          ) ??
          ENGAGEMENT_ROTATION_ORDER.find((item) => !usedEngagementCodes.has(item.code)) ??
          ENGAGEMENT_ROTATION_ORDER[0];
        effectiveWeaponCode = replacement.code;
        rotatedEngagementTitle = replacement.title;
      }
      usedEngagementCodes.add(effectiveWeaponCode);
      if (IMAGE_MODE_BY_WEAPON[effectiveWeaponCode] === "AI_GENERATED") {
        aiGeneratedSlotsCount += 1;
      }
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
    const rawSecondComment = cleanStr(matchedRaw?.sampleSecondComment);
    const resolvedLinkPair = isLinkSlot
      ? resolveLinkSlotCommentPair(
          { sampleFirstComment: rawFirstComment, sampleSecondComment: rawSecondComment },
          { fallbackDomainHint: linkDomainHint, subjectLabel },
        )
      : null;

    const sampleFirstComment = isLinkSlot && resolvedLinkPair
      ? resolvedLinkPair.delayedLinkComment
      : resolved.downgradedFromLink && /^read more:/i.test(rawFirstComment)
        ? `@followers What are your honest thoughts on this ${subjectLabel} story? Drop your take below! 👇`
        : rawFirstComment || fallbackSlot.comment1Spec;

    const firstCommentDirection = resolved.downgradedFromLink
      ? "Page đang khóa Link để bảo vệ Reach: dùng bình luận @followers mở bát thảo luận 0-Link (xóa thư mục blog/)."
      : isLinkSlot
        ? cleanStr(
            matchedRaw?.firstCommentDirection,
            "Bước 1 (Phút 0): Thả bình luận @followers mở bát thảo luận để bài vượt vòng kiểm duyệt 15 phút đầu như bài 0-Link. Bước 2 (Sau 10–15p): Thả bình luận Link sạch 2 dòng (nếu lên lịch tự động thì kèm cả 2 bình luận).",
          )
        : cleanStr(matchedRaw?.firstCommentDirection, fallbackSlot.comment1Spec);

    const blogTopicAndAngle = isLinkSlot
      ? cleanStr(
          matchedRaw?.blogTopicAndAngle,
          `Mở đầu Above-the-fold (3 câu đầu, không đặt Ads che màn hình đầu trên Mobile) khớp 100% với sự kiện ở Caption FB; triển khai bài Blog 750–950 từ mở rộng chi tiết hậu trường, trích dẫn và số liệu của Bài #${fallbackSlot.slotNumber} (tách mỗi đoạn đúng 1 câu ~70 từ/ads, chèn 4 ảnh sự kiện thật HD 1280×720 kèm chú thích).`,
        )
      : undefined;

    const curiosityGapHook = isLinkSlot
      ? cleanStr(
          matchedRaw?.curiosityGapHook,
          "Caption FB viết ngắn gọn 22–50 từ (1–2 câu sự thật minh bạch chuẩn Luật Meta để không bị cắt See more và giữ khung Bình luận sát dưới ảnh) -> Bài Blog 750–950 từ mở rộng toàn bộ chi tiết hậu trường & trích dẫn sâu.",
        )
      : undefined;

    const debateClosingQuestion = isLinkSlot
      ? cleanStr(
          matchedRaw?.debateClosingQuestion,
          extractClosingQuestionFromCaption(sampleEnglishCaption) ||
            `Kết bài bằng 1 câu hỏi thảo luận tự nhiên (8–14 từ) về ${subjectLabel} để mở luồng bình luận 15 phút đầu.`,
        )
      : undefined;

    const sampleSecondComment = isLinkSlot && resolvedLinkPair
      ? normalizeSecondBoosterComment(resolvedLinkPair.minuteZeroSeedComment, subjectLabel)
      : undefined;

    const blogReadNextSuggestion = isLinkSlot
      ? cleanStr(
          matchedRaw?.blogReadNextSuggestion,
          topBlogReference
            ? `Chèn thẻ Read Next giữa/cuối bài dẫn sang bài Blog sẵn có: ${topBlogReference} để giữ chân khách đọc bài thứ 2.`
            : `Chèn thẻ Read Next ở giữa và cuối bài dẫn sang 1 bài Blog liên quan cùng chủ đề ${subjectLabel} để tăng tỷ lệ đọc bài thứ 2 (+35% RPM).`,
        )
      : undefined;

    const supportsMultiPhotoAlbum =
      enforcedMode === "REAL_HD" &&
      (effectiveWeaponCode === FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK ||
        effectiveWeaponCode === FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK ||
        effectiveWeaponCode === FB_STRATEGY_CONSTANTS.WEAPON_W2);
    const rawPhotoCount = Number(matchedRaw?.photoCountSuggestion);
    const visualMentionsAlbum = /\balbum\s*[3-6]\s*(?:ảnh|file)|media_1\.jpg.*media_3\.jpg/i.test(
      cleanStr(matchedRaw?.visualDirection),
    );
    const photoCountSuggestion = supportsMultiPhotoAlbum
      ? Number.isFinite(rawPhotoCount) && rawPhotoCount >= 3
        ? Math.min(6, Math.round(rawPhotoCount))
        : visualMentionsAlbum
          ? 4
          : 1
      : 1;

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
      photoCountSuggestion,
      topicAndHookAngle: cleanStr(matchedRaw?.topicAndHookAngle, fallbackSlot.rationale),
      whyOrderAndTiming: cleanStr(matchedRaw?.whyOrderAndTiming, fallbackSlot.rationale),
      visualDirection: cleanStr(matchedRaw?.visualDirection, fallbackSlot.visualSpec),
      captionDirection: cleanStr(matchedRaw?.captionDirection, fallbackSlot.captionSpec),
      ...(isLinkSlot && curiosityGapHook ? { curiosityGapHook } : {}),
      ...(isLinkSlot && debateClosingQuestion ? { debateClosingQuestion } : {}),
      sampleEnglishCaption,
      firstCommentDirection,
      sampleFirstComment,
      ...(isLinkSlot && sampleSecondComment ? { sampleSecondComment } : {}),
      ...(isLinkSlot && blogTopicAndAngle ? { blogTopicAndAngle } : {}),
      ...(isLinkSlot && blogReadNextSuggestion ? { blogReadNextSuggestion } : {}),
    };
  });

  // Enforce hard daily cap: at most 1 Multi-Photo Album (3..6 separate Real HD photos) per day, prioritizing BLOG_LINK_POST > STORY_0LINK > W2_TRIPLE_COLLAGE.
  const albumCandidateSlots = prelimSlots.filter((slot) => (slot.photoCountSuggestion ?? 1) >= 3);
  if (albumCandidateSlots.length <= 1) {
    return prelimSlots;
  }
  const albumPriorityRank = (weaponCode: string): number =>
    weaponCode === FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK
      ? 1
      : weaponCode === FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK
        ? 2
        : 3;
  const winningAlbumSlotNumber = [...albumCandidateSlots].sort(
    (a, b) => albumPriorityRank(a.weaponCode) - albumPriorityRank(b.weaponCode) || a.slotNumber - b.slotNumber,
  )[0].slotNumber;

  return prelimSlots.map((slot) =>
    slot.slotNumber === winningAlbumSlotNumber || (slot.photoCountSuggestion ?? 1) < 3
      ? slot
      : { ...slot, photoCountSuggestion: 1 },
  );
}

const extractRawTextFromApiResult = (aiResponse: unknown): string => {
  if (!aiResponse || typeof aiResponse !== "object") return "";
  const record = aiResponse as {
    text?: unknown;
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  if (typeof record.text === "string") return record.text;
  const parts = record.candidates?.[0]?.content?.parts;
  return Array.isArray(parts) ? parts.map((part) => part?.text || "").join("") : "";
};

export interface FacebookMarketingAiExecutionDeps {
  runChromeChat?: (request: Parameters<typeof generatePlanningWithChatUi>[0]) => Promise<{ text: string; provider: AiPlanningFallbackProvider }>;
  closeChromeRoom?: (request: Parameters<typeof closeChatPlanningRoom>[0], requireClosed?: boolean) => Promise<void>;
  runApiFallback?: (params: Parameters<typeof generateContentWithRetry>[0]) => Promise<any>;
  maxRetries?: number;
  retryDelayMs?: number;
}

export interface FacebookMarketingAiExecutionOptions {
  prompt: string;
  pageFolder: string;
  workerId: string;
  maxOutputTokens: number;
  promptVersion: string;
  validateParsed?: (obj: Record<string, unknown>) => boolean;
  deps?: FacebookMarketingAiExecutionDeps;
}

const FATAL_CHROME_CHAT_ERROR_PATTERN =
  /gemini_login_required|gemini_user_verification_required|gemini_thinking_unavailable|gemini_flash_quota_exhausted|gemini_quota|accounts\.google\.com|chromeBackupFailure|chưa đăng nhập|hãy đăng nhập lại|xác minh bạn là người/iu;

const CHROME_CHAT_SCHEMA_RETRY_DIRECTIVE =
  "\n\nIMPORTANT RETRY REQUIREMENT: Your previous response was incomplete or missed required JSON fields. Return ONLY one complete, valid JSON object matching every requested field in the schema.";

const isFatalNonRetryableChromeChatError = (error: unknown): boolean => {
  if (isAiExhausted(error)) return true;
  const message = error instanceof Error ? error.message : String(error || "");
  return FATAL_CHROME_CHAT_ERROR_PATTERN.test(message);
};

/**
 * Executes a JSON-contract marketing prompt by prioritizing background Chrome Chat
 * on Gemini Ultra (Neon :: Medium, headless mode) with up to 2 fresh-room retries
 * (3 total attempts), falling back to the Gemini API only if all retries fail or
 * a fatal authentication/quota error is detected.
 */
export async function executeFacebookMarketingJsonPrompt(
  options: FacebookMarketingAiExecutionOptions,
): Promise<{ parsedObj: Record<string, unknown>; providerLabel: string; usedChromeChat: boolean; attemptsUsed: number }> {
  const { prompt, pageFolder, workerId, maxOutputTokens, promptVersion, validateParsed, deps } = options;
  const runChromeChat = deps?.runChromeChat ?? generatePlanningWithChatUi;
  const closeChromeRoom = deps?.closeChromeRoom ?? closeChatPlanningRoom;
  const runApiFallback = deps?.runApiFallback ?? generateContentWithRetry;
  const maxRetries = Math.max(0, deps?.maxRetries ?? FB_STRATEGY_CONSTANTS.CHROME_CHAT_MAX_RETRIES);
  const retryDelayMs = Math.max(0, deps?.retryDelayMs ?? FB_STRATEGY_CONSTANTS.CHROME_CHAT_RETRY_DELAY_MS);
  const totalMaxAttempts = maxRetries + 1;

  const targetChatModel = encodeGeminiChatModel(
    AiPlanningChatModel.GeminiNeon,
    FB_STRATEGY_CONSTANTS.CHROME_CHAT_THINKING_LEVEL,
  );
  const safeFolderKey = String(pageFolder || "default").replace(/[^a-zA-Z0-9_-]/g, "_");
  const projectId = `${FB_STRATEGY_CONSTANTS.CHROME_CHAT_PROJECT_ID}-${safeFolderKey}`;

  let chromeChatFailureReason = "";
  let schemaFailedLastAttempt = false;
  let chromeAttemptsUsed = 0;

  for (let attemptIndex = 0; attemptIndex < totalMaxAttempts; attemptIndex++) {
    chromeAttemptsUsed = attemptIndex + 1;
    const attemptWorkerId = attemptIndex === 0 ? workerId : `${workerId}-retry${attemptIndex}`;
    const effectivePrompt =
      attemptIndex > 0 && schemaFailedLastAttempt ? `${prompt}${CHROME_CHAT_SCHEMA_RETRY_DIRECTIVE}` : prompt;
    try {
      const roomResult = await runChromeChat({
        provider: AiPlanningFallbackProvider.GeminiChat,
        model: targetChatModel,
        prompt: effectivePrompt,
        projectId,
        workerId: attemptWorkerId,
        chromeHeadless: true,
        allowFallback: false,
        waitOnExhausted: false,
        closeRoomOnComplete: true,
        promptMessageLimit: CINEMATIC_CHAT_PLANNING_CONFIG.PROMPT_MESSAGE_MAX,
      });
      const parsedFromChat = extractJsonObjectFromText(roomResult.text);
      if (parsedFromChat && (!validateParsed || validateParsed(parsedFromChat))) {
        appLog(
          `[FB AI Marketing] Completed ${workerId} via background Chrome Chat (${targetChatModel}) on attempt ${attemptIndex + 1}/${totalMaxAttempts} for ${pageFolder}.`,
        );
        return {
          parsedObj: parsedFromChat,
          providerLabel: FB_STRATEGY_CONSTANTS.CHROME_CHAT_PROVIDER_LABEL,
          usedChromeChat: true,
          attemptsUsed: chromeAttemptsUsed,
        };
      }
      schemaFailedLastAttempt = true;
      chromeChatFailureReason = "Chrome Chat response did not match the expected JSON contract";
      await closeChromeRoom(
        { provider: AiPlanningFallbackProvider.GeminiChat, projectId, workerId: attemptWorkerId },
        true,
      ).catch(() => undefined);
      if (attemptIndex < maxRetries) {
        appWarn(
          `[FB AI Marketing] ${chromeChatFailureReason} on attempt ${attemptIndex + 1}/${totalMaxAttempts} (${workerId}); retrying in a fresh Chrome Chat room (${attemptIndex + 1}/${maxRetries})...`,
        );
        if (retryDelayMs > 0) await delayAsync(retryDelayMs);
        continue;
      }
      appWarn(`[FB AI Marketing] ${chromeChatFailureReason} after ${totalMaxAttempts} attempts (${workerId}); falling back to Gemini API.`);
    } catch (chatError) {
      schemaFailedLastAttempt = false;
      chromeChatFailureReason = chatError instanceof Error ? chatError.message : String(chatError);
      await closeChromeRoom(
        { provider: AiPlanningFallbackProvider.GeminiChat, projectId, workerId: attemptWorkerId },
        true,
      ).catch(() => undefined);
      if (isFatalNonRetryableChromeChatError(chatError)) {
        appWarn(
          `[FB AI Marketing] Non-retryable Chrome Chat error on attempt ${attemptIndex + 1}/${totalMaxAttempts} (${chromeChatFailureReason}); skipping remaining retries and falling back to Gemini API.`,
        );
        break;
      }
      if (attemptIndex < maxRetries) {
        appWarn(
          `[FB AI Marketing] Chrome Chat attempt ${attemptIndex + 1}/${totalMaxAttempts} failed for ${workerId} (${chromeChatFailureReason}); opening a fresh room to retry (${attemptIndex + 1}/${maxRetries})...`,
        );
        if (retryDelayMs > 0) await delayAsync(retryDelayMs);
        continue;
      }
      appWarn(
        `[FB AI Marketing] Background Chrome Chat (${targetChatModel}) failed after ${totalMaxAttempts} attempts for ${workerId} (${chromeChatFailureReason}); falling back to Gemini API.`,
      );
    }
  }

  try {
    const aiResponse = await runApiFallback({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        maxOutputTokens,
      },
      task: {
        capability: AiTaskCapability.TextPlanning,
        promptVersion,
      },
    });
    const rawText = extractRawTextFromApiResult(aiResponse);
    const parsedFromApi = extractJsonObjectFromText(rawText);
    if (!parsedFromApi || (validateParsed && !validateParsed(parsedFromApi))) {
      throw new Error(FB_VIA_ERRORS.AI_MARKETING_PLAN_FAILED);
    }
    const apiModelPart =
      [aiResponse?.aiMetadata?.provider, aiResponse?.aiMetadata?.model].filter(Boolean).join(" / ") || "Gemini API";
    return {
      parsedObj: parsedFromApi,
      providerLabel: `${FB_STRATEGY_CONSTANTS.API_FALLBACK_PROVIDER_PREFIX} · ${apiModelPart}`,
      usedChromeChat: false,
      attemptsUsed: chromeAttemptsUsed,
    };
  } catch (apiError) {
    const apiMsg = apiError instanceof Error && apiError.message ? apiError.message : FB_VIA_ERRORS.AI_MARKETING_PLAN_FAILED;
    const combinedReason = chromeChatFailureReason ? `Chrome Chat: ${chromeChatFailureReason} | API: ${apiMsg}` : apiMsg;
    throw new Error(`${FB_VIA_ERRORS.AI_MARKETING_PLAN_FAILED} (${combinedReason})`);
  }
}

export async function readSavedFacebookAiMarketingPlan(pageFolderPath: string): Promise<FacebookAiMarketingPlan | null> {
  const planPath = path.join(pageFolderPath, FB_VIA_SCAN.AI_MARKETING_PLAN_FILE);
  const raw = await fs.promises.readFile(planPath, FB_VIA_STORE.UTF8).catch(() => "");
  if (!raw.trim()) return null;
  try {
    const parsed = parseJson<FacebookAiMarketingPlan>(raw);
    if (!parsed || !Array.isArray(parsed.slots) || parsed.slots.length === 0 || !parsed.productionBriefMarkdown) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function generateAndSaveFacebookAiMarketingPlan(options: {
  pageFolderPath: string;
  page: FacebookPage;
  posts: readonly FacebookPost[];
  webWritingRules?: FacebookWebWritingRules | null;
  aiDeps?: FacebookMarketingAiExecutionDeps;
}): Promise<FacebookAiMarketingPlan> {
  const { pageFolderPath, page, posts, webWritingRules, aiDeps } = options;
  const previousPlan = await readSavedFacebookAiMarketingPlan(pageFolderPath).catch(() => null);
  const report = analyzeFacebookPageStrategy(page, posts);
  const prompt = buildAiMarketingDirectorPrompt(page, posts, report, webWritingRules, previousPlan);

  const { parsedObj, providerLabel } = await executeFacebookMarketingJsonPrompt({
    prompt,
    pageFolder: page.folderName,
    workerId: FB_STRATEGY_CONSTANTS.CHROME_CHAT_WORKER_PLAN,
    maxOutputTokens: 16384,
    promptVersion: "fb-marketing-director-35pages-v8-meta-short-caption-1album",
    validateParsed: (obj) => Array.isArray(obj.slots) && obj.slots.length > 0,
    deps: aiDeps,
  });

  const rawSlots = Array.isArray(parsedObj.slots) ? (parsedObj.slots as Array<Record<string, unknown>>) : [];
  const allowLinkSlots = report.linkReadiness === FB_STRATEGY_CONSTANTS.READINESS_READY && !report.isReachStalledCooldown;
  const linkDomainHint = resolveLinkDomainHint(page, posts);
  const funnelKpis = computeBlogFunnelKpis(page, posts);
  const { topBlogReference } = buildExistingBlogsCatalogForRecirculation(posts);
  // Consider all posts ordered newest-first (including queued unposted drafts) so consecutive daily batches never repeat adjacent engagement weapons or place 2 AI images back-to-back across midnight.
  const sortedNewestPosts = [...posts].sort((a, b) => b.order - a.order);
  const lastPostedEngagementWeapon =
    sortedNewestPosts
      .map((p) => classifyFacebookPostWeapon(p))
      .find((code) => ENGAGEMENT_WEAPON_SET.has(code)) ?? null;
  const lastPostUsedAiImage = sortedNewestPosts[0] ? isEffectiveAiImagePost(sortedNewestPosts[0]) : false;

  const normalizedSlots = normalizeAiMarketingSlots(rawSlots, report.nextDaySlots, {
    allowLinkSlots,
    lastPostedEngagementWeapon,
    lastPostUsedAiImage,
    linkDomainHint,
    subjectLabel: report.subjectLabel,
    topBlogReference,
  });

  const computedMixSummary = summarizeDailySlotsMix(normalizedSlots).label;
  const dailyMixRationale = cleanStr(parsedObj.dailyMixRationale);
  const conversionDiagnosis = cleanStr(parsedObj.conversionDiagnosis);
  const generatedAt = new Date().toISOString();
  const basePlan: Omit<FacebookAiMarketingPlan, "productionBriefMarkdown"> = {
    generatedAt,
    providerModel: providerLabel,
    basedOnTrackedPosts: report.trackedPostsCount,
    followersSnapshot: report.followersCount,
    talkingAboutSnapshot: Math.max(0, page.talkingAboutCount ?? 0),
    talkingAboutRatioPct: funnelKpis.talkingAboutRatioPct,
    avgLinkCtrPct: funnelKpis.avgLinkCtrPct,
    linkRetentionPct: funnelKpis.linkRetentionPct,
    dailyMixSummary: computedMixSummary,
    ...(dailyMixRationale ? { dailyMixRationale } : {}),
    executiveDiagnosis: cleanStr(parsedObj.executiveDiagnosis, report.linkReadinessSummary),
    ...(conversionDiagnosis ? { conversionDiagnosis } : {}),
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

function toSafeSlug(rawTitleOrSlug: string, fallbackOrder: number): string {
  const cleaned = rawTitleOrSlug
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 72)
    .replace(/^-|-$/g, "");
  return cleaned || `post-${String(fallbackOrder).padStart(3, "0")}-full-story`;
}

export function buildStandaloneHijackBlogProductionMarkdown(options: {
  page: FacebookPage;
  targetPost: FacebookPost;
  proposedTitleEn: string;
  proposedSlug: string;
  aboveTheFoldHookVi: string;
  angleAndOutlineVi: string;
  proposedCommentTemplateEn: string;
  webWritingRules?: FacebookWebWritingRules | null;
}): string {
  const {
    page,
    targetPost,
    proposedTitleEn,
    proposedSlug,
    aboveTheFoldHookVi,
    angleAndOutlineVi,
    proposedCommentTemplateEn,
    webWritingRules,
  } = options;
  const codeStr = String(targetPost.order).padStart(3, "0");
  const fanCmts = targetPost.metrics.insights?.sampleComments ?? [];
  const lines: string[] = [
    `# LỆNH SẢN XUẤT BÀI BLOG BẮT SÓNG CHO BÀI FACEBOOK #${codeStr} — ${page.name}`,
    `> Mục tiêu: Viết riêng 1 bài Blog chuẩn AdSense (700–950 từ + 4 ảnh thật HD 1280×720) ăn khớp 100% với luồng thảo luận đang nổ của Bài #${codeStr} để đăng lên Web lấy Link thả vào bình luận.`,
    "",
    "## 1. Bối Cảnh Bài Facebook Đang Nổ Cần Hứng Traffic",
    `- **Fanpage:** ${page.name}${page.username ? ` (@${page.username})` : ""} · **Ngách:** ${page.niche || page.category || page.name}`,
    `- **Mã bài gốc:** Bài #${codeStr} · **Lượt thích hiện tại:** ${targetPost.metrics.reactions.toLocaleString("en-US")} · **Bình luận:** ${targetPost.metrics.comments.toLocaleString("en-US")} · **Chia sẻ:** ${targetPost.metrics.shares.toLocaleString("en-US")}`,
    ...(targetPost.postUrl ? [`- **Link bài Facebook:** ${targetPost.postUrl}`] : []),
    `- **Nội dung Caption của Bài #${codeStr}:**`,
    "```text",
    targetPost.caption.trim() || "(Bài ảnh tương tác)",
    "```",
    ...(fanCmts.length > 0
      ? [
          `- **Bình luận thực tế của fan Mỹ dưới Bài #${codeStr}:**`,
          ...fanCmts.slice(0, 5).map((cmt) => `  - "${cmt}"`),
        ]
      : []),
    "",
    "## 2. Đề Xuất Bài Blog Mới Sát Chủ Đề Nhất (Tối Ưu CTR & Giữ Chân 3 Giây Đầu)",
    `- **Tiêu đề tiếng Anh (H1):** ${proposedTitleEn}`,
    `- **Slug gợi ý:** \`${proposedSlug}\``,
    `- **Mở bài 3 giây đầu (Above-the-fold chống thoát trang):** ${aboveTheFoldHookVi}`,
    `- **Góc khai thác & Dàn ý chi tiết (700–950 từ):**`,
    angleAndOutlineVi,
    "",
    "## 3. Bình Luận Tiếng Anh Sẵn Sàng Thả Dưới Bài Facebook #" + codeStr,
    "```text",
    proposedCommentTemplateEn,
    "```",
    "",
    "## 4. Quy Chuẩn Xuất Bản Lên Web Bắt Buộc",
    "- Bài viết dài **700–950 từ** tiếng Anh chuẩn bản xứ Mỹ, thông tin và sự kiện **đúng sự thật 100%** (cấm bịa tin giả).",
    "- **Mỗi đoạn đúng 1 câu ngắn** cách nhau 1 dòng trống (~70 từ hệ thống tự chèn 1 quảng cáo AdSense).",
    "- **3 câu đầu tiên (Above-the-fold)** phải trả lời trực diện ngay câu hỏi/cuộc tranh luận của fan ở Bài #" + codeStr + ", không rào đón lan man.",
    "- Đính kèm **4 ảnh sự kiện thật HD `1280×720`** (`featured_cover.jpg`, `inline_1.jpg`, `inline_2.jpg`, `inline_3.jpg`) rõ nét, 0% ảnh AI, 0 watermark, kèm chú thích ảnh ngắn dưới mỗi hình.",
    ...(webWritingRules?.rulesText
      ? [
          "",
          `## 5. ${webWritingRules.title || "Quy Cách Viết Bài Ở Web"}`,
          webWritingRules.rulesText.trim(),
        ]
      : []),
  ];
  return `${lines.join("\n").trim()}\n`;
}

export async function generatePostLinkHijackAiPlan(options: {
  page: FacebookPage;
  targetPost: FacebookPost;
  allPagePosts: readonly FacebookPost[];
  webWritingRules?: FacebookWebWritingRules | null;
  rescannedBeforeAi: boolean;
  aiDeps?: FacebookMarketingAiExecutionDeps;
}): Promise<FacebookPostLinkHijackPlan> {
  const { page, targetPost, allPagePosts, webWritingRules, rescannedBeforeAi, aiDeps } = options;
  const linkDomainHint = resolveLinkDomainHint(page, allPagePosts);
  const subjectLabel = page.niche?.trim() || page.name.trim() || "Fanpage";
  const targetCode = String(targetPost.order).padStart(3, "0");

  const candidateBlogPosts = [...allPagePosts]
    .filter(
      (item) =>
        item.id !== targetPost.id &&
        Boolean(item.blogTitle.trim() || item.blogBody.trim() || item.blogSlug.trim() || item.blogUrl.trim()),
    )
    .sort((a, b) => b.order - a.order);

  const catalogLines =
    candidateBlogPosts.length === 0
      ? "HIỆN TẠI KHO BÀI VIẾT WEB CỦA PAGE ĐANG TRỐNG (0 BÀI) -> Bắt buộc trả `matchedOrder = null`, `recommendedMode = \"propose_new\"` và tập trung đề xuất bài Blog mới sát nhất!"
      : candidateBlogPosts
          .slice(0, 80)
          .map((item) => {
            const code = String(item.order).padStart(3, "0");
            const title = item.blogTitle.trim() || item.caption.split(/\r?\n/)[0]?.slice(0, 100) || `Blog #${code}`;
            const excerpt = item.blogBody
              .replace(/^#.*$/gm, "")
              .replace(/\*\*Slug:\*\*.*$/im, "")
              .replace(/\*\*Meta Description:\*\*.*$/im, "")
              .replace(/\s+/g, " ")
              .trim()
              .slice(0, 220);
            const statusTag = item.blogStatus === "uploaded" ? "ĐÃ_UP_WEB" : "CHƯA_UP_WEB";
            const urlPart = item.blogUrl.trim() ? ` | URL: ${item.blogUrl.trim()}` : item.blogSlug.trim() ? ` | Slug: ${item.blogSlug.trim()}` : "";
            return `- [order=${item.order} | #${code} | ${statusTag}${urlPart}] Tiêu đề: "${title}"${item.blogMeta ? ` | Meta: "${item.blogMeta.slice(0, 140)}"` : ""}${excerpt ? ` | Tóm tắt: "${excerpt}"` : ""}`;
          })
          .join("\n");

  const fanComments = targetPost.metrics.insights?.sampleComments ?? [];
  const breakdownStr = targetPost.metrics.insights?.reactionBreakdown
    ? Object.entries(targetPost.metrics.insights.reactionBreakdown)
        .filter(([, v]) => Number(v) > 0)
        .map(([k, v]) => `${k}:${v}`)
        .join(", ")
    : "";

  const prompt = [
    "Bạn là GIÁM ĐỐC NỘI DUNG & CHUYÊN GIA CHUYỂN ĐỔI TRAFFIC FACEBOOK -> BLOG ADSENSE THỊ TRƯỜNG MỸ.",
    `Người dùng muốn thả 1 bình luận phụ gắn Link Blog ('Free Traffic Hijack') bên dưới Bài Facebook #${targetCode} (vốn là bài 0-Link đang thu hút tương tác trên Page "${page.name}") để hứng lượng click tự nhiên với CTR cao nhất.`,
    "",
    "=== 1. THÔNG TIN BÀI FACEBOOK MỤC TIÊU CẦN GẮN LINK ===",
    `- Fanpage: ${page.name} | Chủ đề/Ngách: ${subjectLabel}`,
    `- Mã bài: #${targetCode} | Lượt thích: ${targetPost.metrics.reactions} | Bình luận: ${targetPost.metrics.comments} | Chia sẻ: ${targetPost.metrics.shares}${breakdownStr ? ` | Sắc thái cảm xúc: ${breakdownStr}` : ""}`,
    ...(targetPost.metrics.insights?.fbPublishedAt ? [`- Thời điểm đăng trên FB: ${targetPost.metrics.insights.fbPublishedAt}`] : []),
    `- Caption Bài #${targetCode}: "${targetPost.caption.replace(/\s+/g, " ").trim()}"`,
    ...(targetPost.comment ? [`- Bình luận mở bát hiện tại: "${targetPost.comment.replace(/\s+/g, " ").trim()}"`] : []),
    fanComments.length > 0
      ? `- Bình luận thật của fan Mỹ vừa quét trên Bài #${targetCode}:\n${fanComments.map((c) => `  * "${c}"`).join("\n")}`
      : "- Chưa có mẫu chữ bình luận chi tiết — hãy suy luận luồng tâm lý fan Mỹ từ Caption và số lượng tương tác.",
    "",
    "=== 2. DANH SÁCH TOÀN BỘ BÀI VIẾT WEB HIỆN CÓ TRONG KHO CỦA PAGE ===",
    catalogLines,
    "",
    "=== 3. QUY TẮC ĐỐI SÁNH KHẮT KHE & ĐỀ XUẤT NỘI DUNG ===",
    "1) Đối sánh kho Bài viết Web có sẵn:",
    "   - CHỈ chọn một bài trong danh sách mục 2 (`matchedOrder` = số `order` nguyên, `matchScorePct` từ 65 đến 100) KHI bài Web đó thực sự nói về **ĐÚNG NHÂN VẬT / SỰ KIỆN / CÂU CHUYỆN CẢM XÚC TƯƠNG THÍCH** mà fan đang quan tâm ở Bài #" + targetCode + " (ưu tiên bài `ĐÃ_UP_WEB` có URL sẵn nếu độ khớp ngang nhau).",
    "   - Nếu các bài trong kho nói về sự kiện/nhân vật lệch pha hoặc kho trống -> BẮT BUỘC đặt `matchedOrder = null`, `matchScorePct = 0`, `recommendedMode = \"propose_new\"` (TUYỆT ĐỐI không ép ghép gượng gạo làm tụt CTR và tăng thoát trang < 3s!).",
    "2) Luôn luôn sinh ĐỒNG THỜI phần `proposedNewBlog` (Đề xuất 1 bài Blog mới 'đo ni đóng giày' ăn khớp 100% với Caption + bình luận thật của fan ở Bài #" + targetCode + ") để kể cả khi có bài cũ tạm khớp, người dùng vẫn có phương án viết bài mới sát hơn.",
    "3) Câu bình luận tiếng Anh thả dưới Bài #" + targetCode + " (`matchedCommentTemplateEn` và `proposedCommentTemplateEn`):",
    "   - Viết bằng TIẾNG ANH tự nhiên như chủ Page trò chuyện với fan đang bình luận (VD: `For everyone debating ... in the comments, here's the full locker room story behind it:\\n<URL>`), ngắn gọn 1–2 câu dẫn gợi tò mò cực mạnh + xuống dòng đặt URL.",
    "   - Nếu bài khớp đã có URL thật, đặt thẳng URL thật đó vào cuối `matchedCommentTemplateEn`; nếu chưa có URL thì đặt placeholder `<URL>` ở dòng cuối.",
    "",
    "=== 4. ĐỊNH DẠNG JSON TRẢ VỀ BẮT BUỘC (CHỈ TRẢ DUY NHẤT 1 OBJECT JSON HỢP LỆ) ===",
    stringifyJson(
      {
        recommendedMode: "matched_existing | propose_new",
        postInsightSummaryVi:
          "1–2 câu tiếng Việt sắc gọn nhận định fan Mỹ đang cảm xúc/tranh luận điểm gì ở bài này và góc chuyển đổi sang Blog nào hút click mạnh nhất.",
        matchedOrder: 10,
        matchScorePct: 88,
        matchReasonVi:
          "Nếu có bài khớp (matchScorePct >= 65): giải thích ngắn 1–2 câu vì sao bài Web này hợp để thả Link dưới Bài #" + targetCode + "; nếu không có bài khớp để rỗng.",
        matchedCommentTemplateEn:
          "Nếu có bài khớp: câu bình luận tiếng Anh tự nhiên dẫn sang bài Web đó + xuống dòng URL thật (hoặc <URL> nếu bài Web chưa có link); nếu không có để rỗng.",
        proposedTitleEn:
          "Tiêu đề tiếng Anh (H1) cực cuốn, đúng sự thật 100%, đánh trúng tâm điểm thảo luận dưới Bài #" + targetCode,
        proposedSlug: "slug-bai-blog-goi-y",
        aboveTheFoldHookVi:
          "Chỉ đạo 3 câu mở đầu bài Blog (Above-the-fold) bằng tiếng Việt để giữ chân độc giả quá 3 giây đầu khi bấm từ bình luận sang.",
        angleAndOutlineVi:
          "Dàn ý chi tiết 4 phần (700–950 từ, mỗi đoạn 1 câu ~70 từ/ads) + gợi ý 4 ảnh sự kiện thật HD 1280×720 cần tìm.",
        proposedCommentTemplateEn:
          "Câu bình luận tiếng Anh tự nhiên dẫn thẳng vào bài Blog đề xuất mới + dòng cuối để <URL>",
      },
      null,
      2,
    ),
  ].join("\n");

  const { parsedObj, providerLabel } = await executeFacebookMarketingJsonPrompt({
    prompt,
    pageFolder: page.folderName,
    workerId: `${FB_STRATEGY_CONSTANTS.CHROME_CHAT_WORKER_HIJACK}-${targetPost.folderName}`,
    maxOutputTokens: 8192,
    promptVersion: "fb-post-link-hijack-matcher-v1",
    validateParsed: (obj) =>
      typeof obj.recommendedMode === "string" ||
      typeof obj.proposedTitleEn === "string" ||
      obj.matchedOrder !== undefined,
    deps: aiDeps,
  });

  const rawMatchedOrder = parsedObj.matchedOrder !== null && parsedObj.matchedOrder !== undefined ? Number(parsedObj.matchedOrder) : NaN;
  const rawMatchScore = Math.max(0, Math.min(100, Math.round(Number(parsedObj.matchScorePct) || 0)));
  const foundBlogPost =
    Number.isFinite(rawMatchedOrder) && rawMatchScore >= 65
      ? candidateBlogPosts.find((item) => item.order === rawMatchedOrder) ?? null
      : null;

  const matchedBlog: FacebookMatchedExistingBlogInfo | null = foundBlogPost
    ? {
        postOrder: foundBlogPost.order,
        postFolder: foundBlogPost.folderName,
        codeLabel: String(foundBlogPost.order).padStart(3, "0"),
        blogTitle: foundBlogPost.blogTitle.trim() || foundBlogPost.caption.split(/\r?\n/)[0]?.slice(0, 110) || `Bài #${String(foundBlogPost.order).padStart(3, "0")}`,
        blogSlug: foundBlogPost.blogSlug.trim(),
        blogUrl: foundBlogPost.blogUrl.trim(),
        blogStatus: foundBlogPost.blogStatus,
        matchScorePct: rawMatchScore,
        matchReasonVi: cleanStr(
          parsedObj.matchReasonVi,
          `Cùng chủ đề nhân vật ${subjectLabel} và khớp mạch cảm xúc với Bài #${targetCode}.`,
        ),
      }
    : null;

  const effectiveMatchedUrl = matchedBlog?.blogUrl || (matchedBlog?.blogSlug ? `${linkDomainHint.replace(/\/<slug>$/, "")}/${matchedBlog.blogSlug}` : "<URL>");
  const rawMatchedComment = cleanStr(parsedObj.matchedCommentTemplateEn);
  const matchedCommentTemplateEn = matchedBlog
    ? rawMatchedComment
      ? /https?:\/\/\S+|<URL>/i.test(rawMatchedComment)
        ? rawMatchedComment.replace(/<URL>/gi, effectiveMatchedUrl)
        : `${rawMatchedComment}\n${effectiveMatchedUrl}`
      : `For everyone talking about ${subjectLabel} in the comments, here is the full story behind it:\n${effectiveMatchedUrl}`
    : "";

  const proposedTitleEn = cleanStr(
    parsedObj.proposedTitleEn,
    `The Untold Story Behind ${subjectLabel} That Has Fans Talking All Week`,
  );
  const proposedSlug = toSafeSlug(cleanStr(parsedObj.proposedSlug) || proposedTitleEn, targetPost.order);
  const aboveTheFoldHookVi = cleanStr(
    parsedObj.aboveTheFoldHookVi,
    `3 câu đầu tiên đi thẳng vào tâm điểm cuộc thảo luận dưới Bài #${targetCode} về ${subjectLabel}, giải đáp ngay chi tiết hậu trường đắt giá nhất để giữ độc giả đọc quá 3 giây đầu.`,
  );
  const angleAndOutlineVi = cleanStr(
    parsedObj.angleAndOutlineVi,
    `1. Khoảnh khắc/phát ngôn tâm điểm từ Bài #${targetCode}.\n2. Bối cảnh hậu trường và con số thống kê thật về ${subjectLabel}.\n3. Phản ứng trái chiều từ người trong cuộc và cộng đồng fan Mỹ.\n4. Điều gì chờ đợi ${subjectLabel} ở chặng tiếp theo (kèm 4 ảnh sự kiện thật HD 1280×720).`,
  );
  const rawProposedCmt = cleanStr(parsedObj.proposedCommentTemplateEn);
  const proposedCommentTemplateEn = rawProposedCmt
    ? /https?:\/\/\S+|<URL>/i.test(rawProposedCmt)
      ? rawProposedCmt
      : `${rawProposedCmt}\n<URL>`
    : `For everyone debating this ${subjectLabel} moment in the comments, here is the full breakdown:\n<URL>`;

  const proposedNewBlog: FacebookProposedNewBlogInfo = {
    proposedTitleEn,
    proposedSlug,
    aboveTheFoldHookVi,
    angleAndOutlineVi,
    productionPromptMarkdown: buildStandaloneHijackBlogProductionMarkdown({
      page,
      targetPost,
      proposedTitleEn,
      proposedSlug,
      aboveTheFoldHookVi,
      angleAndOutlineVi,
      proposedCommentTemplateEn,
      webWritingRules,
    }),
  };

  const recommendedMode: FacebookLinkHijackMode = matchedBlog ? "matched_existing" : "propose_new";

  return {
    generatedAt: new Date().toISOString(),
    providerModel: providerLabel,
    rescannedBeforeAi,
    basedOnReactions: targetPost.metrics.reactions,
    basedOnComments: targetPost.metrics.comments,
    recommendedMode,
    postInsightSummaryVi: cleanStr(
      parsedObj.postInsightSummaryVi,
      `Bài #${targetCode} đang thu hút sự chú ý về ${subjectLabel} — thả bình luận dẫn thẳng vào câu chuyện hậu trường sẽ đón trọn luồng fan đang mở khung bình luận.`,
    ),
    matchedBlog,
    matchedCommentTemplateEn,
    proposedNewBlog,
    proposedCommentTemplateEn,
  };
}
