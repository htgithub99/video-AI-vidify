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
    title: "Ghép 3 ảnh thật HD sạch 0 chữ (1 lớn trái + 2 nhỏ phải)",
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
  [FB_STRATEGY_CONSTANTS.WEAPON_W2]: "Ghép 3 ảnh thật HD sạch 0 chữ (1 lớn trái + 2 nhỏ phải)",
  [FB_STRATEGY_CONSTANTS.WEAPON_W3]: "AI Chân dung điện ảnh điểm danh fan trung thành (Loyalty Check-In)",
  [FB_STRATEGY_CONSTANTS.WEAPON_W4]: "Status Nền Màu Gốc Facebook (Native Text ≤ 115 ký tự)",
  [FB_STRATEGY_CONSTANTS.WEAPON_W5]: "Ảnh thật 4:5 Tin nóng tranh luận / Thẻ BE HONEST / Lưới 3×3 A–I",
  [FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK]: "Bài Post kể chuyện trọn vẹn 0-Link",
  [FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK]: "Bài Post kể chuyện + gắn Link Blog ở Comment #1",
};

const IMAGE_MODE_VI_LABEL: Record<FacebookAiImageSourceMode, string> = {
  REAL_HD: "100% ẢNH THẬT HD (Cấm dùng AI, 0 watermark)",
  AI_GENERATED: "ẢNH AI 4:5 (Tối đa 1 bài AI/ngày · Xoay vòng câu hỏi tự nhiên tránh lặp HIT A BIG YES · Font Candara Bold Sentence Case)",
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
      const linkPair = slot.isLinkSlot
        ? resolveLinkSlotCommentPair(slot, {
            fallbackDomainHint: page.websiteUrl ? `${page.websiteUrl.replace(/\/+$/, "")}/<slug>` : "https://feji.in/<slug>",
            subjectLabel: report.subjectLabel,
          })
        : null;
      return [
        `### BÀI #${slot.slotNumber} — ${slot.timeVn} VN (${slot.timeUtc}) · [${catLabel} · ${slot.postSequenceRole}]`,
        `- **Phân loại & Chế độ Link:** ${slot.isLinkSlot ? "BÀI POST GẮN LINK TRỄ 10–15 PHÚT + BÌNH LUẬN KÉP (Phút 0 thả @followers mở bát giữ 0-Link -> Sau 10–15 phút mới thả Link sạch 2 dòng; Cấm tuyệt đối mọi từ nhắc đến link/comments hay 👇👇👇 trên Caption)" : `${catLabel} 100% 0-LINK (Không tạo thư mục blog/, đặt blog.status = "none")`}`,
        `- **Vũ khí bắt buộc:** ${slot.weaponTitle} (\`${slot.weaponCode}\`)`,
        `- **Nguồn ảnh bắt buộc:** **${IMAGE_MODE_VI_LABEL[slot.imageSourceMode]}**`,
        `- **Chủ đề, Nhân vật & Góc thu hút (Hook):** ${slot.topicAndHookAngle}`,
        `- **Vì sao xếp ở vị trí Bài #${slot.slotNumber}:** ${slot.whyOrderAndTiming}`,
        `- **Chỉ đạo Hình ảnh chi tiết (4:5 · 1080×1350):** ${slot.visualDirection}`,
        `- **Chỉ đạo Caption & Câu mở đầu sát thủ:** ${slot.captionDirection}`,
        ...(slot.curiosityGapHook
          ? [`- **Cầu nối Khoảng trống tò mò 70/30 (Curiosity Gap kéo CTR sang Blog):** ${slot.curiosityGapHook}`]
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
    "## 4. Ràng Buộc Kỹ Thuật Bắt Buộc Khi AI Xuất Bài Vào Thư Mục Page",
    "- Mỗi bài xuất đúng `content.txt` (2 khối `[CAPTION]` và `[COMMENT]`), `media.png` (`1080×1350`, riêng preview Status nền màu là `1080×1080`) và `post.json` chuẩn `schemaVersion: 1`.",
    "- TỐI ĐA 1 BÀI ẢNH AI / NGÀY: Chỉ dùng Ảnh AI cho `W1_HOLDING_SIGN` hoặc `W3_LOYALTY_CHECKIN` (xoay vòng trang phục + bối cảnh + ánh sáng mới, font mềm `Candara Bold` Sentence Case, cấm `Impact` / hộp đen viền vàng, xoay vòng câu hỏi tự nhiên tránh lặp cụm `HIT A BIG YES`). Khi Page đã mở Link ổn định, ưu tiên 80% Ảnh Thật HD thảo luận sâu (`W5_NEWS_DEBATE`, `W2_TRIPLE_COLLAGE`) để thu hút đúng tệp đọc chữ.",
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
    "2) QUY TẮC ĐIỀU TIẾT ẢNH AI & CHỐNG LẠM DỤNG `HIT A BIG YES` (BẮT BUỘC):",
    "   - TỐI ĐA 1 BÀI ẢNH AI TRONG CÙNG 1 NGÀY: Cấm tuyệt đối xếp cả `W1_HOLDING_SIGN` và `W3_LOYALTY_CHECKIN` trong cùng 1 ngày! Nếu đã có 1 bài Ảnh AI thì các bài còn lại bắt buộc dùng `REAL_HD` hoặc `FB_NATIVE_COLOR`.",
    `   - Điều tiết theo giai đoạn Page: ${isLinkUnlocked ? "Page ĐÃ MỞ LINK BLOG -> Hãy ưu tiên 80% các vũ khí 100% ẢNH THẬT HD có chiều sâu thảo luận (`W5_NEWS_DEBATE` — Thẻ BE HONEST / Tin nóng chọn phe / Lưới A–I, và `W2_TRIPLE_COLLAGE` — Ghép 3 ảnh thật) vì tệp fan tranh luận dưới Ảnh Thật có tỷ lệ bấm Link đọc Blog cao gấp 3–4 lần tệp chỉ gõ chữ YES; chỉ chêm Ảnh AI cách ngày (2–3 bài/tuần) như liều giữ nhiệt." : "Page ĐANG NUÔI MỞ ĐỀ XUẤT / CỨU REACH -> Được dùng tối đa 1 bài Ảnh AI/ngày để bơm Talking About This, kết hợp 2 bài Ảnh Thật HD / Nền màu."}`,
    "   - Khi dùng `W1_HOLDING_SIGN`: KHÔNG đóng khung lặp cụm `HIT A BIG YES` mỗi ngày (tránh dính Repetitive Engagement Bait & AI Fatigue). Hãy xoay vòng câu chữ trên bảng tự nhiên như người thật hỏi (`\"Be honest — do you still believe in us this season?\"`, `\"If this popped up on your feed, drop your city!\"`, `\"Describe his legacy in ONE word!\"`).",
    "3) Khi một vị trí dùng BÀI TƯƠNG TÁC (`postCategory = \"ENGAGEMENT\"`, `isLinkSlot = false`) — Chọn 1 trong 5 vũ khí (CẤM lặp cùng 1 vũ khí tương tác trong cùng 1 ngày & tránh lặp bài cuối hôm qua):",
    "   - `W1_HOLDING_SIGN` (`imageSourceMode = \"AI_GENERATED\"`): AI vẽ nhân vật chính cầm bảng trắng/màu đội ghi câu hỏi xoay vòng tự nhiên (tránh đóng khung HIT A BIG YES). Chỉ định rõ Trang phục + Bối cảnh + Ánh sáng MỚI. Caption: 1 câu hỏi ký ức ngắn gọn hoặc 1 dòng Unicode đậm (6–12 từ). Comment #1: `@followers` + mở bát.",
    "   - `W2_TRIPLE_COLLAGE` (`imageSourceMode = \"REAL_HD\"`): 100% ẢNH THẬT HD 1080×1350 ghép 1 lớn trái (56%) + 2 nhỏ phải (44%), viền trắng 6–8px, SẠCH 0 CHỮ, 0 watermark. Caption: 1 dòng cảm xúc mạnh / câu hỏi fan trung thành. Comment #1: `@followers` + mở bát.",
    "   - `W3_LOYALTY_CHECKIN` (`imageSourceMode = \"AI_GENERATED\"`): AI vẽ chân dung điện ảnh nửa dưới tối sâu, đặt chữ bằng font mềm `Candara Bold` Sentence Case + bóng Gaussian + huy hiệu đáy (CẤM font Impact / hộp đen viền vàng). Caption: 2–3 `#Hashtag` hoặc 3–4 dòng khẩu hiệu ngắn. Comment #1: `@followers Checking in from...`",
    "   - `W4_COLORED_STATUS` (`imageSourceMode = \"FB_NATIVE_COLOR\"`): 0% đăng ảnh `.png`, chọn Nền Màu gốc FB ≤ 115 ký tự, công thức 2 vế cài đúng 1 `#Hashtag` giữa câu. Comment #1: `@followers` + chọn phe.",
    "   - `W5_NEWS_DEBATE` (`imageSourceMode = \"REAL_HD\"`): 100% ẢNH THẬT HD 4:5 (Thẻ `BE HONEST` 62%/38% đáy trắng chữ đỏ + Caption `\"Can we get 1,000 comments saying '...'\"` không lặp chữ BE HONEST; HOẶC Tin nóng tràn viền `Candara Bold` Sentence Case chọn phe; HOẶC Lưới `3×3` `A–I`).",
    "4) Khi một vị trí dùng BÀI POST (`postCategory = \"POST\"`) — Áp dụng BỘ QUY TẮC CHỐNG BÓP REACH KHI GẮN LINK:",
    "   - Nếu là `STORY_0LINK` (`isLinkSlot = false`, `imageSourceMode = \"REAL_HD\"`): Ghép đôi 2 ảnh thật HD 1080×1350 SẠCH 0 CHỮ. Mở 10 từ đầu bằng CON SỐ / TRÍCH DẪN THẬT (100% sự thật), kể trọn vẹn 4–5 đoạn ngắn luyện thói quen đọc chữ sâu trên tường Page, kết bằng câu hỏi cảm xúc + Comment #1 `@followers` mở bát (xóa thư mục `blog/`).",
    `   - Nếu là \`BLOG_LINK_POST\` (\`isLinkSlot = true\`, \`imageSourceMode = "REAL_HD"\`, CHỈ DÙNG KHI ĐÃ MỞ KHÓA LINK):`,
    "     * Đòn bẩy 1 — Cấu trúc Caption 'Vừa kéo Bình luận 15 phút đầu – Vừa kéo Click Blog': (a) 12 từ đầu trước `See more` BẮT BUỘC đánh thẳng TÊN NHÂN VẬT + TRÍCH DẪN SỐC / CON SỐ THẬT; (b) Thân Caption 4 đoạn ngắn (1–2 câu/đoạn) kể **70% bối cảnh cảm xúc thật** và **giữ lại 30% tình tiết đắt giá nhất** cho Blog (ghi rõ vào `curiosityGapHook`); (c) **Dòng cuối cùng của `sampleEnglishCaption` BẮT BUỘC kết bằng 1 câu hỏi chia phe đúng/sai** (ghi câu hỏi này vào `debateClosingQuestion`) để fan bình luận ngay trên Facebook chống tụt Velocity 15 phút đầu; (d) **CẤM TUYỆT ĐỐI 100% từ khóa nhắc đến link/comments** (`read the full analysis in the comments`, `link in comments`, `read more below`, `check comments`, `👇👇👇`).",
    `     * Đòn bẩy 2 — Kỹ thuật Thả Link 'Trễ 10–15 phút' + Bình luận kép: Tại Phút 0 lúc vừa đăng bài, CHƯA thả URL ngay mà thả trước bình luận mở bát \`sampleSecondComment\` (gắn \`@followers\` đặt câu hỏi tranh luận nóng về câu chuyện, 0% URL) để bài lọt qua vòng kiểm duyệt 15 phút đầu như bài 0-Link thuần! Sau 10–15 phút khi đã có tương tác đầu mới thả \`sampleFirstComment\` sạch đúng 2 dòng: "Read more:\\n${linkDomainHint}" (ghi rõ quy trình Phút 0 -> Sau 10–15p và lưu ý kèm cả 2 bình luận nếu lên lịch tự động vào \`firstCommentDirection\`).`,
    "     * Đòn bẩy 3 — Bảo vệ điểm uy tín Domain 3 giây đầu trên Blog (Above-the-fold & Mobile Scroll): Trong `blogTopicAndAngle`, chỉ đạo rõ: (a) Tiêu đề H1 + ảnh mở bài khớp 100% kỳ vọng bài FB, (b) **3 câu đầu tiên (Above-the-fold) phải giải đáp trực diện ngay 30% tình tiết bỏ ngỏ ở Caption FB** và **không đặt quảng cáo/pop-up che màn hình đầu tiên trên Mobile** để chống khách bấm Back dưới 3 giây làm Facebook hạ điểm Domain, (c) Dàn ý 750–950 từ tách mỗi đoạn đúng 1 câu ngắn (~70 từ/ads) + gợi ý 4 ảnh sự kiện thật HD 1280×720 kèm chú thích.",
    "     * Đòn bẩy 4 — Vòng lặp đọc bài thứ 2 (Internal Recirculation / Read Next tăng +35% RPM): Trong `blogReadNextSuggestion`, chọn 1 bài Blog phù hợp nhất từ 'Kho bài viết Blog Web đã có sẵn của Page' ở mục 1 (ghi rõ Tiêu đề + Slug/URL thật nếu có; nếu kho chưa có thì đề xuất 1 bài liên quan sát sườn) để chèn thẻ 'Read Next' ở giữa/cuối bài Blog.",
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
            debateClosingQuestion: "Nếu isLinkSlot = true: câu hỏi chia phe đúng/sai ở dòng cuối Caption để giữ bình luận 15 phút đầu; nếu false để rỗng",
            sampleEnglishCaption: "Bản Caption tiếng Anh hoàn chỉnh đúng chuẩn Skill (nếu isLinkSlot = true phải áp dụng 70/30 Curiosity Gap + kết bằng câu hỏi chia phe, 0% từ nhắc đến link/comments)",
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
            topicAndHookAngle: "Nhân vật / câu chuyện có thật / góc tương tác cụ thể (khác hẳn Bài #1)",
            whyOrderAndTiming: "Vì sao đặt bài này ở khung 20:00 VN (07:00 sáng Mỹ uống cà phê đọc báo)",
            visualDirection: "Chỉ đạo chi tiết làm ảnh 1080×1350 đúng quy chuẩn của weaponCode đã chọn",
            captionDirection: "Chỉ đạo cách viết Caption thu hút đúng chuẩn Skill",
            curiosityGapHook: isLinkUnlocked
              ? "70% bối cảnh cảm xúc trên FB -> 30% tình tiết đắt giá neo lại ở đoạn kết để kéo độc giả bấm Read more"
              : "",
            debateClosingQuestion: isLinkUnlocked
              ? "Câu hỏi chia phe đúng/sai ở cuối Caption để kéo fan bình luận ngay trong 15 phút đầu"
              : "",
            sampleEnglishCaption: "Bản Caption tiếng Anh hoàn chỉnh đúng chuẩn Skill (0% từ khóa nhắc đến link/comments)",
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
            topicAndHookAngle: "Nhân vật / chủ đề / câu chuyện hoàn toàn mới khác Bài #1 và Bài #2",
            whyOrderAndTiming: "Vì sao đặt bài này ở khung khóa sổ 22:30 VN (09:30 sáng Mỹ)",
            visualDirection: "Chỉ đạo hình ảnh chi tiết đúng quy chuẩn của weaponCode đã chọn",
            captionDirection: "Chỉ đạo cách viết Caption thu hút đúng quy chuẩn Skill",
            curiosityGapHook: "Điền cầu nối 70/30 nếu isLinkSlot = true; để rỗng nếu false",
            debateClosingQuestion: "Điền câu hỏi chia phe cuối bài nếu isLinkSlot = true; để rỗng nếu false",
            sampleEnglishCaption: "Bản Caption tiếng Anh hoàn chỉnh đúng chuẩn Skill (0% từ khóa câu link)",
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
  let aiGeneratedSlotsCount = 0;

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
      const candidateIsAi = IMAGE_MODE_BY_WEAPON[effectiveWeaponCode] === "AI_GENERATED";
      const violatesMaxOneAiPerDay = candidateIsAi && aiGeneratedSlotsCount >= 1;
      if (usedEngagementCodes.has(effectiveWeaponCode) || violatesMaxOneAiPerDay) {
        const replacement =
          ENGAGEMENT_ROTATION_ORDER.find(
            (item) =>
              !usedEngagementCodes.has(item.code) &&
              item.code !== lastPostedEngagementWeapon &&
              (aiGeneratedSlotsCount === 0 || item.mode !== "AI_GENERATED"),
          ) ??
          ENGAGEMENT_ROTATION_ORDER.find(
            (item) =>
              !usedEngagementCodes.has(item.code) &&
              (aiGeneratedSlotsCount === 0 || item.mode !== "AI_GENERATED"),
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
          `Mở đầu Above-the-fold (3 câu đầu, không đặt Ads che màn hình đầu trên Mobile) giải đáp trực diện ngay điểm neo 30% ở cuối Caption FB; triển khai bài Blog 750–950 từ mở rộng câu chuyện của Bài #${fallbackSlot.slotNumber} (tách mỗi đoạn đúng 1 câu ~70 từ/ads, chèn 4 ảnh sự kiện thật HD 1280×720 kèm chú thích giữ nhịp cuộn).`,
        )
      : undefined;

    const curiosityGapHook = isLinkSlot
      ? cleanStr(
          matchedRaw?.curiosityGapHook,
          "Caption FB cho 70% bối cảnh cảm xúc thật và giữ lại 30% chi tiết quyết định ở câu kết để kéo độc giả tự mở bình luận bấm Read more.",
        )
      : undefined;

    const debateClosingQuestion = isLinkSlot
      ? cleanStr(
          matchedRaw?.debateClosingQuestion,
          extractClosingQuestionFromCaption(sampleEnglishCaption) ||
            `Kết bài bằng câu hỏi chia phe đúng/sai về ${subjectLabel} để fan bình luận ngay trong 15 phút đầu.`,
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
      ...(isLinkSlot && debateClosingQuestion ? { debateClosingQuestion } : {}),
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
        promptVersion: "fb-marketing-director-35pages-v4-delayed-link-ai-pacing",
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
}): Promise<FacebookPostLinkHijackPlan> {
  const { page, targetPost, allPagePosts, webWritingRules, rescannedBeforeAi } = options;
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
          .slice(0, 30)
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

  let aiResponse: any;
  try {
    aiResponse = await generateContentWithRetry({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        maxOutputTokens: 8192,
      },
      task: {
        capability: AiTaskCapability.TextPlanning,
        promptVersion: "fb-post-link-hijack-matcher-v1",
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
  const providerLabel = [aiResponse?.aiMetadata?.provider, aiResponse?.aiMetadata?.model].filter(Boolean).join(" / ") || "AI Strategist";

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
