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
  computeBlogFunnelKpis,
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
      return [
        `### BÀI #${slot.slotNumber} — ${slot.timeVn} VN (${slot.timeUtc}) · [${catLabel} · ${slot.postSequenceRole}]`,
        `- **Phân loại & Chế độ Link:** ${slot.isLinkSlot ? "BÀI POST MỞ LINK BLOG Ở COMMENT #1 (Cấm tuyệt đối viết 'link in comments' / 'read more below' / 👇👇👇 trên Caption)" : `${catLabel} 100% 0-LINK (Không tạo thư mục blog/, đặt blog.status = "none")`}`,
        `- **Vũ khí bắt buộc:** ${slot.weaponTitle} (\`${slot.weaponCode}\`)`,
        `- **Nguồn ảnh bắt buộc:** **${IMAGE_MODE_VI_LABEL[slot.imageSourceMode]}**`,
        `- **Chủ đề, Nhân vật & Góc thu hút (Hook):** ${slot.topicAndHookAngle}`,
        `- **Vì sao xếp ở vị trí Bài #${slot.slotNumber}:** ${slot.whyOrderAndTiming}`,
        `- **Chỉ đạo Hình ảnh chi tiết (4:5 · 1080×1350):** ${slot.visualDirection}`,
        `- **Chỉ đạo Caption & Câu mở đầu sát thủ:** ${slot.captionDirection}`,
        ...(slot.curiosityGapHook
          ? [`- **Cầu nối Khoảng trống tò mò 70/30 (Curiosity Gap kéo CTR sang Blog):** ${slot.curiosityGapHook}`]
          : []),
        `- **Caption tiếng Anh mẫu gợi ý:**`,
        "```text",
        slot.sampleEnglishCaption,
        "```",
        `- **Chỉ đạo Comment #1${slot.isLinkSlot ? " (Link Blog sạch đúng 2 dòng)" : " mở bát"}:** ${slot.firstCommentDirection}`,
        `- **Comment #1 mẫu:**`,
        "```text",
        slot.sampleFirstComment,
        "```",
        ...(slot.isLinkSlot && slot.sampleSecondComment
          ? [
              `- **Comment #2 mẫu (Bình luận kép @followers thả bồi ngay dưới Comment #1 để kéo bình luận & bảo vệ Reach bài Link):**`,
              "```text",
              slot.sampleSecondComment,
              "```",
            ]
          : []),
        ...(slot.isLinkSlot && slot.blogTopicAndAngle
          ? [`- **Chỉ đạo Bài Blog 700–950 từ & Khớp kỳ vọng 3 giây đầu (Above-the-fold, mỗi đoạn 1 câu ~70 từ/ads, 4 ảnh thật 1280×720 kèm chú thích):** ${slot.blogTopicAndAngle}`]
          : []),
        ...(slot.isLinkSlot && slot.blogReadNextSuggestion
          ? [`- **Vòng lặp giữ chân đọc bài thứ 2 trên Web (Internal Recirculation / Read Next tăng x1.4 RPM):** ${slot.blogReadNextSuggestion}`]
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
      const ctrPart =
        post.metrics.reach > 0 && post.metrics.linkClicks > 0
          ? ` | CTR_click/reach:${((post.metrics.linkClicks / post.metrics.reach) * 100).toFixed(1)}%`
          : "";
      return [
        `- Bài #${String(post.order).padStart(3, "0")} [${weapon}] | Thích: ${post.metrics.reactions} | Bình luận: ${post.metrics.comments} | Chia sẻ: ${post.metrics.shares}${post.metrics.reach > 0 ? ` | Reach: ${post.metrics.reach}` : ""}${post.metrics.linkClicks > 0 ? ` | Click_link: ${post.metrics.linkClicks}${ctrPart}` : ""}${breakdownStr ? ` | Phân_rã_cảm_xúc(${breakdownStr})` : ""}`,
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

function buildExistingBlogsCatalogForRecirculation(posts: readonly FacebookPost[]): {
  promptCatalogText: string;
  topBlogReference: string;
} {
  const withBlogs = [...posts]
    .filter((p) => Boolean(p.blogTitle.trim() || p.blogSlug.trim() || p.blogUrl.trim()))
    .sort((a, b) => b.metrics.reactions - a.metrics.reactions || b.order - a.order)
    .slice(0, 10);

  if (withBlogs.length === 0) {
    return {
      promptCatalogText: "- Chưa có bài Blog nào lưu sẵn trong thư mục Page — hãy tự gợi ý 1 chủ đề bài Blog liên quan cùng ngách để đặt thẻ Read Next kéo khách đọc bài thứ 2.",
      topBlogReference: "",
    };
  }

  const lines = withBlogs.map((item) => {
    const title = item.blogTitle.trim() || item.caption.split(/\r?\n/)[0]?.slice(0, 90) || `Bài #${item.order}`;
    const urlOrSlug = item.blogUrl.trim() || item.blogSlug.trim() || "";
    const likes = item.metrics.reactions > 0 ? ` (${item.metrics.reactions} thích)` : "";
    return `- Bài #${String(item.order).padStart(3, "0")}: "${title}"${urlOrSlug ? ` [${urlOrSlug}]` : ""}${likes}`;
  });

  const top = withBlogs[0];
  const topTitle = top.blogTitle.trim() || `Bài #${String(top.order).padStart(3, "0")}`;
  const topUrl = top.blogUrl.trim() || top.blogSlug.trim();
  return {
    promptCatalogText: lines.join("\n"),
    topBlogReference: topUrl ? `"${topTitle}" (${topUrl})` : `"${topTitle}"`,
  };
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
  const funnelKpis = computeBlogFunnelKpis(page, posts);
  const { promptCatalogText } = buildExistingBlogsCatalogForRecirculation(posts);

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
    "So sánh trực tiếp hiệu quả giữa Bài Tương Tác vs Bài Post trên Page này:",
    categoryComparisonText,
    "",
    "Kho bài viết Blog Web đã có sẵn của Page (dùng để chèn thẻ 'Read Next / Bài đọc tiếp' giữ chân khách đọc bài thứ 2 trên Web):",
    promptCatalogText,
    "",
    "=== 2. DỮ LIỆU ĐÃ QUÉT CỦA TỪNG BÀI VIẾT TRƯỚC ===",
    postedHistoryText,
    "",
    "=== 3. QUYỀN QUYẾT ĐỊNH CƠ CẤU 3 BÀI LINH HOẠT THEO PHÂN TÍCH (KHÔNG CỐ ĐỊNH 2 TƯƠNG TÁC + 1 POST!) ===",
    "Bạn PHẢI dựa vào dữ liệu thực tế ở mục 1 & 2 để chọn 1 trong các cơ cấu 3 bài dưới đây cho ngày mai và sắp xếp thứ tự đăng (07:30 -> 20:00 -> 22:30) thông minh nhất:",
    "- Phương án A — `3 Bài Tương Tác (0 Post)`: Áp dụng khi Page mới / TB thích còn yếu (< 100–120 thích) / đang chững Reach < 100 thích 2 ngày liền / hoặc Talking About / Followers < 30% cần dồn 3 vũ khí Tương tác 0-Link khác nhau hoàn toàn để bơm lại Reach cấp tốc.",
    "- Phương án B — `2 Bài Tương Tác + 1 Bài Post`: Công thức bọc lót Reach khi đang nuôi thói quen đọc (2 Tương tác + 1 STORY_0LINK — cây cầu vàng luyện tệp fan quen đọc chữ dài trên tường Page) hoặc mới lên Mốc 2 mở khóa Link / bài Link đang bị lệch pha Reach so với bài 0-Link (cần 2 bài Tương tác làm xe kéo bảo vệ tổng Reach cho 1 bài BLOG_LINK_POST đặt ở khung giờ vàng).",
    "- Phương án C — `1 Bài Tương Tác + 2 Bài Post (2 Post + 1 Tương tác)`: Áp dụng khi Page có đà đề xuất khỏe (Mốc 3: ≥ 3 bài ≥ 500 thích, Talking About / Followers > 100%, hoặc fan Mỹ trên Page đọc bài Post rất tốt). Dùng 1 Bài Tương tác giữ lửa + 2 Bài Post khai thác sâu.",
    "- Phương án D — `3 Bài Post (0 Tương tác thuần)`: Áp dụng khi Page đang ở đỉnh sóng viral bùng nổ (Talking About / Followers cực nóng ≥ 200%, nhiều bài nổ lớn, bài Post / bài Link giữ lửa tốt không tụt Reach, hoặc ngách đang có sự kiện chấn động). Đánh cả 3 Bài Post ở 3 góc nhân vật/sự kiện hoàn toàn khác nhau!",
    "",
    "=== 4. BỘ QUY TẮC VIẾT BÀI SKILL 35 PAGE & 4 ĐÒN BẨY TỐI ĐA HÓA CTR + BLOG RPM (BẮT BUỘC TUÂN THỦ) ===",
    "1) Quy tắc chung: Đúng 3 bài/ngày ở 3 khung giờ vàng cố định (Bài #1: 07:30 VN = 18:30 tối Mỹ, UTC 00:30Z | Bài #2: 20:00 VN = 07:00 sáng Mỹ, UTC 13:00Z | Bài #3: 22:30 VN = 09:30 sáng Mỹ, UTC 15:30Z). 0% Video/Reel để khóa chặt tệp độc giả thích đọc chữ.",
    "2) Khi một vị trí dùng BÀI TƯƠNG TÁC (`postCategory = \"ENGAGEMENT\"`, `isLinkSlot = false`) — Chọn 1 trong 5 vũ khí (CẤM lặp cùng 1 vũ khí tương tác trong cùng 1 ngày & tránh lặp bài cuối hôm qua):",
    "   - `W1_HOLDING_SIGN` (`imageSourceMode = \"AI_GENERATED\"`): AI vẽ nhân vật chính cầm bảng trắng/màu đội ghi chữ sắc nét. Chỉ định rõ Trang phục + Bối cảnh + Ánh sáng MỚI. Caption: 1 dòng Unicode đậm (6–12 từ) hoặc 1 câu hỏi ký ức. Comment #1: `@followers` + mở bát.",
    "   - `W2_TRIPLE_COLLAGE` (`imageSourceMode = \"REAL_HD\"`): 100% ẢNH THẬT HD 1080×1350 ghép 1 lớn trái (56%) + 2 nhỏ phải (44%), viền trắng 6–8px, SẠCH 0 CHỮ, 0 watermark. Caption: 1 dòng Unicode đậm (`𝗛𝗜𝗧 𝗔 𝗕𝗜𝗚 𝗬𝗘𝗦...`). Comment #1: `@followers YES!!`",
    "   - `W3_LOYALTY_CHECKIN` (`imageSourceMode = \"AI_GENERATED\"`): AI vẽ chân dung điện ảnh nửa dưới tối sâu, đặt chữ bằng font mềm `Candara Bold` Sentence Case + bóng Gaussian + huy hiệu đáy (CẤM font Impact / hộp đen viền vàng). Caption: 2–3 `#Hashtag` hoặc 3–4 dòng khẩu hiệu ngắn. Comment #1: `@followers Checking in from...`",
    "   - `W4_COLORED_STATUS` (`imageSourceMode = \"FB_NATIVE_COLOR\"`): 0% đăng ảnh `.png`, chọn Nền Màu gốc FB ≤ 115 ký tự, công thức 2 vế cài đúng 1 `#Hashtag` giữa câu. Comment #1: `@followers` + chọn phe.",
    "   - `W5_NEWS_DEBATE` (`imageSourceMode = \"REAL_HD\"`): 100% ẢNH THẬT HD 4:5 (Thẻ `BE HONEST` 62%/38% đáy trắng chữ đỏ + Caption `\"Can we get 1,000 comments saying '...'\"` không lặp chữ BE HONEST; HOẶC Tin nóng tràn viền `Candara Bold` Sentence Case; HOẶC Lưới `3×3` `A–I`).",
    "3) Khi một vị trí dùng BÀI POST (`postCategory = \"POST\"`) — Áp dụng 4 ĐÒN BẨY CHUYỂN ĐỔI SANG BLOG:",
    "   - Nếu là `STORY_0LINK` (`isLinkSlot = false`, `imageSourceMode = \"REAL_HD\"`): Ghép đôi 2 ảnh thật HD 1080×1350 SẠCH 0 CHỮ. Mở 10 từ đầu bằng CON SỐ / TRÍCH DẪN THẬT (100% sự thật), kể trọn vẹn 4–5 đoạn ngắn luyện thói quen đọc chữ sâu trên tường Page, kết bằng câu hỏi cảm xúc + Comment #1 `@followers` mở bát (xóa thư mục `blog/`).",
    `   - Nếu là \`BLOG_LINK_POST\` (\`isLinkSlot = true\`, \`imageSourceMode = "REAL_HD"\`, CHỈ DÙNG KHI ĐÃ MỞ KHÓA LINK):`,
    "     * Đòn bẩy 1 — Công thức Khoảng trống tò mò 70%–30% (Curiosity Gap tăng x3 CTR): 12 từ đầu trước `See more` BẮT BUỘC đánh thẳng TÊN NHÂN VẬT + TRÍCH DẪN SỐC / CON SỐ THẬT. Thân Caption 4 đoạn ngắn cung cấp **70% bối cảnh cảm xúc thật**, nhưng **TUYỆT ĐỐI KHÔNG kể toạc hết 100% kết cục** — phải **giữ lại 30% tình tiết đắt giá nhất** (điều khoản ngầm, lời đáp trả cuối cùng, con số/lý do thật phía sau) ở điểm kết gợi mở tự nhiên. CẤM TUYỆT ĐỐI mọi từ câu link (`link in comments`, `read more below`, `👇👇👇`). Ghi rõ chiến thuật 70/30 này vào trường `curiosityGapHook`.",
    `     * Đòn bẩy 2 — Chiến thuật Bình luận kép (Dual-Comment): \`sampleFirstComment\` (Comment #1) chỉ để sạch đúng 2 dòng: "Read more:\\n${linkDomainHint}". ĐỒNG THỜI bắt buộc viết thêm \`sampleSecondComment\` (Comment #2 gắn \`@followers\` đặt câu hỏi chia phe/tranh luận nóng về câu chuyện, KHÔNG chứa URL) để chủ Page thả bồi ngay bên dưới giúp kéo hàng loạt comment đẩy Reach cho bài gắn Link!`,
    "     * Đòn bẩy 3 — Tối ưu trang đích Blog 3 giây đầu (Above-the-fold & Mobile Scroll): Trong `blogTopicAndAngle`, chỉ đạo rõ: (a) Tiêu đề H1 khớp 100% kỳ vọng bài FB, (b) **3 câu mở đầu bài Blog (Above-the-fold) phải giải đáp trực diện ngay 30% tình tiết bỏ ngỏ ở cuối Caption FB** để chống thoát trang 3 giây đầu bảo vệ giá thầu AdSense, (c) Dàn ý 750–950 từ tách mỗi đoạn đúng 1–2 câu ngắn (~70 từ/ads) + gợi ý 4 ảnh sự kiện thật HD 1280×720 kèm chú thích ảnh giữ nhịp cuộn hết bài.",
    "     * Đòn bẩy 4 — Vòng lặp đọc bài thứ 2 (Internal Recirculation / Read Next tăng +35% RPM): Trong `blogReadNextSuggestion`, chọn 1 bài Blog phù hợp nhất từ 'Kho bài viết Blog Web đã có sẵn của Page' ở mục 1 (ghi rõ Tiêu đề + Slug/URL thật nếu có; nếu kho chưa có thì đề xuất 1 bài liên quan sát sườn) để chèn thẻ 'Read Next' ở giữa/cuối bài Blog.",
    ...(webWritingRules?.rulesText ? [`4) Quy cách viết Web bắt buộc cho mọi bài BLOG_LINK_POST: ${webWritingRules.rulesText.replace(/\s+/g, " ").trim()}`] : []),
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
          "Chẩn đoán chuyên sâu 2–3 câu về Phễu chuyển đổi sang Blog (bắt bệnh CTR / độ lệch Reach giữa bài Link và bài 0-Link, cách dùng Curiosity Gap 70/30 + Bình luận kép + Read Next để tăng click & RPM).",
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
            topicAndHookAngle: "Nhân vật cụ thể + chủ đề/câu chuyện/câu hỏi đánh trúng tâm lý fan Mỹ",
            whyOrderAndTiming: "Vì sao chọn dạng bài này và đặt ở vị trí mở màn 07:30 VN (18:30 tối Mỹ)",
            visualDirection: "Chỉ đạo chi tiết làm ảnh 1080×1350 đúng quy chuẩn của weaponCode đã chọn",
            captionDirection: "Chỉ đạo cách viết Caption thu hút đúng chuẩn Skill",
            curiosityGapHook: "Nếu isLinkSlot = true: ghi rõ 70% kể gì trên FB -> 30% tình tiết đắt giá nào neo lại cho Blog; nếu false thì để rỗng",
            sampleEnglishCaption: "Bản Caption tiếng Anh hoàn chỉnh đúng chuẩn Skill (nếu isLinkSlot = true phải áp dụng 70/30 Curiosity Gap, 0% câu link)",
            firstCommentDirection: "Chỉ đạo cách thả Comment #1 đúng chuẩn Skill",
            sampleFirstComment: "Comment #1 tiếng Anh hoàn chỉnh (hoặc Read more:\\nURL sạch 2 dòng nếu isLinkSlot = true)",
            sampleSecondComment: "Nếu isLinkSlot = true: câu Comment #2 tiếng Anh gắn @followers mồi tranh luận (không URL) để đẩy Reach bài Link; nếu false để rỗng",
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
            topicAndHookAngle: "Nhân vật / câu chuyện có thật / góc tương tác cụ thể (khác hẳn Bài #1)",
            whyOrderAndTiming: "Vì sao đặt bài này ở khung 20:00 VN (07:00 sáng Mỹ uống cà phê đọc báo)",
            visualDirection: "Chỉ đạo chi tiết làm ảnh 1080×1350 đúng quy chuẩn của weaponCode đã chọn",
            captionDirection: "Chỉ đạo cách viết Caption thu hút đúng chuẩn Skill",
            curiosityGapHook: isLinkUnlocked
              ? "70% bối cảnh cảm xúc trên FB -> 30% tình tiết đắt giá neo lại ở đoạn kết để kéo độc giả bấm Read more"
              : "",
            sampleEnglishCaption: "Bản Caption tiếng Anh hoàn chỉnh đúng chuẩn Skill (0% từ khóa câu link)",
            firstCommentDirection: "Chỉ đạo cách thả Comment #1 (& Comment #2 nếu có Link)",
            sampleFirstComment: isLinkUnlocked ? `Read more:\n${linkDomainHint}` : "@followers ...",
            sampleSecondComment: isLinkUnlocked
              ? "@followers ... (bình luận thứ 2 không chứa URL, đặt câu hỏi tranh luận sắc bén để đẩy bình luận cho bài Link)"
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
            topicAndHookAngle: "Nhân vật / chủ đề / câu chuyện hoàn toàn mới khác Bài #1 và Bài #2",
            whyOrderAndTiming: "Vì sao đặt bài này ở khung khóa sổ 22:30 VN (09:30 sáng Mỹ)",
            visualDirection: "Chỉ đạo hình ảnh chi tiết đúng quy chuẩn của weaponCode đã chọn",
            captionDirection: "Chỉ đạo cách viết Caption thu hút đúng quy chuẩn Skill",
            curiosityGapHook: "Điền cầu nối 70/30 nếu isLinkSlot = true; để rỗng nếu false",
            sampleEnglishCaption: "Bản Caption tiếng Anh hoàn chỉnh đúng chuẩn Skill (0% từ khóa câu link)",
            firstCommentDirection: "Chỉ đạo Comment #1 đúng chuẩn Skill",
            sampleFirstComment: "@followers ...",
            sampleSecondComment: "Điền Comment #2 @followers mồi tranh luận nếu isLinkSlot = true; để rỗng nếu false",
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
    linkDomainHint?: string;
    subjectLabel?: string;
    topBlogReference?: string;
  },
): FacebookAiMarketingSlotPlan[] {
  const {
    allowLinkSlots,
    lastPostedEngagementWeapon = null,
    linkDomainHint = "https://feji.in/<slug>",
    subjectLabel = "Page",
    topBlogReference = "",
  } = options;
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
          `Mở đầu Above-the-fold (3 câu đầu) giải đáp trực diện ngay điểm neo 30% ở cuối Caption FB; triển khai bài Blog 750–950 từ mở rộng câu chuyện của Bài #${fallbackSlot.slotNumber} (tách mỗi đoạn đúng 1 câu ~70 từ/ads, chèn 4 ảnh sự kiện thật HD 1280×720 kèm chú thích giữ nhịp cuộn).`,
        )
      : undefined;

    const curiosityGapHook = isLinkSlot
      ? cleanStr(
          matchedRaw?.curiosityGapHook,
          "Caption FB cho 70% bối cảnh cảm xúc thật và giữ lại 30% chi tiết quyết định ở câu kết để kéo độc giả tự bấm Read more dưới bình luận.",
        )
      : undefined;

    const sampleSecondComment = isLinkSlot
      ? normalizeSecondBoosterComment(cleanStr(matchedRaw?.sampleSecondComment), subjectLabel)
      : undefined;

    const blogReadNextSuggestion = isLinkSlot
      ? cleanStr(
          matchedRaw?.blogReadNextSuggestion,
          topBlogReference
            ? `Chèn thẻ Read Next giữa/cuối bài dẫn sang bài Blog sẵn có: ${topBlogReference} để giữ chân khách đọc bài thứ 2.`
            : `Chèn thẻ Read Next ở giữa và cuối bài dẫn sang 1 bài Blog liên quan cùng chủ đề ${subjectLabel} để tăng tỷ lệ đọc bài thứ 2 (+35% RPM).`,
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
      ...(isLinkSlot && curiosityGapHook ? { curiosityGapHook } : {}),
      sampleEnglishCaption,
      firstCommentDirection,
      sampleFirstComment,
      ...(isLinkSlot && sampleSecondComment ? { sampleSecondComment } : {}),
      ...(isLinkSlot && blogTopicAndAngle ? { blogTopicAndAngle } : {}),
      ...(isLinkSlot && blogReadNextSuggestion ? { blogReadNextSuggestion } : {}),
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
        promptVersion: "fb-marketing-director-35pages-v3-blog-conversion",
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
  const funnelKpis = computeBlogFunnelKpis(page, posts);
  const { topBlogReference } = buildExistingBlogsCatalogForRecirculation(posts);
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
    topBlogReference,
  });

  const computedMixSummary = summarizeDailySlotsMix(normalizedSlots).label;
  const dailyMixRationale = cleanStr(parsedObj.dailyMixRationale);
  const conversionDiagnosis = cleanStr(parsedObj.conversionDiagnosis);
  const providerLabel = [aiResponse?.aiMetadata?.provider, aiResponse?.aiMetadata?.model].filter(Boolean).join(" / ") || "AI Strategist";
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
