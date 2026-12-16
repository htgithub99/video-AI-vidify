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
  FacebookWebWritingRules,
} from "../../../../types/facebookVia";
import {
  analyzeFacebookPageStrategy,
  buildSingleAiSlotBriefMarkdown,
  classifyFacebookPostWeapon,
  hasTrackedPostMetrics,
  type FacebookPageStrategyReport,
} from "../../lib/facebookPageStrategyEngine.js";
import { performAtomicDiskWrite } from "./facebookViaStore.js";

const VALID_IMAGE_MODES = new Set<FacebookAiImageSourceMode>(["REAL_HD", "AI_GENERATED", "FB_NATIVE_COLOR"]);

const IMAGE_MODE_BY_WEAPON: Record<string, FacebookAiImageSourceMode> = {
  [FB_STRATEGY_CONSTANTS.WEAPON_W1]: "AI_GENERATED",
  [FB_STRATEGY_CONSTANTS.WEAPON_W3]: "AI_GENERATED",
  [FB_STRATEGY_CONSTANTS.WEAPON_W2]: "REAL_HD",
  [FB_STRATEGY_CONSTANTS.WEAPON_W5]: "REAL_HD",
  [FB_STRATEGY_CONSTANTS.WEAPON_W4]: "FB_NATIVE_COLOR",
  [FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK]: "REAL_HD",
  [FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK]: "REAL_HD",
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
  const lines: string[] = [
    `# KẾ HOẠCH MARKETING & LỆNH SẢN XUẤT 3 BÀI NGÀY TIẾP THEO — ${page.name}`,
    `> Chuẩn Skill Vận Hành 35 Page (1-Day Fresh Rule · Cuốn chiếu đúng 3 bài cho 1 ngày duy nhất · 0% Reel)`,
    "",
    "## 1. Bối Cảnh Kênh & Chẩn Đoán Từ Giám Đốc Marketing AI",
    `- **Tên Page:** ${page.name}${page.username ? ` (@${page.username})` : ""} · **Ngách/Chủ đề:** ${report.subjectLabel}`,
    `- **Người theo dõi:** ${plan.followersSnapshot.toLocaleString("en-US")}${talkingNote}`,
    `- **Số bài đã đo số liệu:** ${plan.basedOnTrackedPosts} bài · **TB lượt thích:** ${report.avgReactions.toLocaleString("en-US")}/bài (Đỉnh nhất: ${report.maxReactions.toLocaleString("en-US")} thích) · **Bài ≥ 500 thích (7 ngày gần nhất):** ${report.breakoutPostsCount} bài`,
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
    "## 2. Chiến Lược Thứ Tự Tung Bài Trong Ngày (Bài Nào Đăng Trước → Bài Nào Đăng Sau)",
    plan.orderStrategyRationale,
    "",
    "## 3. Lệnh Sản Xuất Chi Tiết 3 Bài Ngày Tiếp Theo (Giao AI Viết Bài Thực Thi 100%)",
    ...plan.slots.flatMap((slot) => [
      `### BÀI #${slot.slotNumber} — ${slot.timeVn} VN (${slot.timeUtc}) · [${slot.postSequenceRole}]`,
      `- **Chế độ Link:** ${slot.isLinkSlot ? "MỞ LINK BLOG Ở COMMENT #1 (Cấm tuyệt đối viết 'link in comments' / 'read more below' / 👇👇👇 trên Caption)" : "100% 0-LINK (Không tạo thư mục blog/, đặt blog.status = \"none\")"}`,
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
    ]),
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

function buildAiMarketingDirectorPrompt(
  page: FacebookPage,
  posts: readonly FacebookPost[],
  report: FacebookPageStrategyReport,
  webWritingRules?: FacebookWebWritingRules | null,
): string {
  const isLinkUnlocked = report.linkReadiness === FB_STRATEGY_CONSTANTS.READINESS_READY;
  const latestShortLink = posts
    .map((p) => p.blogUrl.trim() || (/https?:\/\/\S+/i.exec(p.comment)?.[0] ?? ""))
    .find((u) => /feji\.in/i.test(u));
  const linkDomainHint = latestShortLink
    ? `${latestShortLink.replace(/\/[^/]*$/, "")}/<slug>`
    : page.websiteUrl
      ? `${page.websiteUrl.replace(/\/+$/, "")}/<slug>`
      : "https://feji.in/<slug>";

  const postedHistoryText = buildPostTelemetrySummaryForPrompt(posts);

  return [
    "Bạn là GIÁM ĐỐC MARKETING & TRƯỞNG BỘ PHẬN NỘI DUNG FANPAGE FACEBOOK THỊ TRƯỜNG MỸ chuyên nghiệp, nắm vững bí quyết thực chiến từ 35 Fanpage thành công (1.358 bài đầu đời).",
    "Nhiệm vụ của bạn: Phân tích sâu toàn bộ dữ liệu tương tác & chỉ số ngầm từ các bài ĐÃ ĐĂNG của Page dưới đây, sau đó ôm trọn mọi khâu lập KẾ HOẠCH SẢN XUẤT 3 BÀI MỚI CHO NGÀY TIẾP THEO (không quan tâm bài nháp tương lai nào đang tồn tại, chỉ lên kế hoạch 3 bài mới xuất sắc nhất cho ngày mai để người dùng copy giao AI viết bài).",
    "",
    "=== 1. HỒ SƠ FANPAGE & ĐỘ NÓNG HIỆN TẠI ===",
    `- Tên Page: ${page.name}${page.username ? ` (@${page.username})` : ""}`,
    `- Danh mục: ${page.category || "Fanpage Mỹ"} | Ngách/Chủ đề trọng tâm: ${report.subjectLabel}`,
    `- Bio Page: ${page.bio || "(chưa có)"}`,
    `- Website / Domain rút gọn: ${linkDomainHint}`,
    `- Số người theo dõi (Followers): ${page.followersCount.toLocaleString("en-US")}${page.followersDelta ? ` (Biến động gần nhất: ${page.followersDelta > 0 ? `+${page.followersDelta}` : page.followersDelta})` : ""}`,
    `- Số người đang nói về trang (Talking About This - độ nóng đề xuất 7 ngày của FB): ${(page.talkingAboutCount ?? 0).toLocaleString("en-US")}`,
    `- Thống kê bài đã đo: ${report.trackedPostsCount}/${report.postedCount} bài đã đăng | TB lượt thích: ${report.avgReactions}/bài | Cao nhất: ${report.maxReactions} thích | TB bình luận: ${report.avgComments}/bài | TB chia sẻ: ${report.avgShares}/bài`,
    `- Số bài đạt ≥ 500 thích tích lũy trong 7 ngày gần nhất: ${report.breakoutPostsCount} bài (Tổng lịch sử: ${report.allTimeBreakoutPostsCount} bài) | Đang bị chững Reach < 100 thích 2 ngày liền: ${report.isReachStalledCooldown ? "CÓ (BẮT BUỘC NGẮT LINK HỒI REACH)" : "KHÔNG"}`,
    `- Kết luận khóa/mở Link bắt buộc cho ngày mai: ${isLinkUnlocked ? "ĐÃ ĐỦ CHUẨN MỞ LINK (Mốc 2/3) -> Ca 1 (07:30) 0-Link, Ca 2 (20:00) MỞ 1 LINK BLOG Ở COMMENT #1, Ca 3 (22:30) 0-Link" : "CHƯA MỞ LINK (GIỮ 100% 0-LINK CẢ 3 BÀI để nuôi nổ đề xuất hoặc hồi Reach)"}`,
    "",
    "=== 2. DỮ LIỆU ĐÃ QUÉT CỦA CÁC BÀI VIẾT TRƯỚC ===",
    postedHistoryText,
    "",
    "=== 3. BỘ QUY TẮC VÀNG BẮT BUỘC TUÂN THỦ 100% (SKILL 35 PAGE) ===",
    "1) Quy tắc 1 Ngày Duy Nhất (1-Day Fresh Rule): Lên kế hoạch đúng 3 bài/ngày, 0% Video/Reel (tập trung 100% bài Ảnh 4:5 và Status nền màu gốc FB).",
    "2) Chiến lược Thứ tự tung bài trong ngày (Bài nào đăng trước -> Bài nào đăng sau theo sinh học Giờ Mỹ):",
    "   - BÀI #1 (ĐĂNG TRƯỚC MỞ MÀN · 07:30 sáng VN = 18:30 tối Mỹ, UTC 00:30:00.000Z): Luôn là 0-Link Kéo tương tác cực mạnh phản xạ 1 giây (fan Mỹ nghỉ tối lướt nhanh gõ YES / trả lời bảng hỏi / 1.000 comments) để kích nổ luồng tương tác đầu ngày và mồi đà Reach cho bài 20:00.",
    `   - BÀI #2 (ĐĂNG GIỮA NGÀY ĐÓN SÓNG ĐỌC · 20:00 tối VN = 07:00 sáng Mỹ uống cà phê đọc tin, UTC 13:00:00.000Z): ${isLinkUnlocked ? "Bài Kể chuyện gắn Link Blog ở Comment #1 (isLinkSlot = true, weaponCode = \"BLOG_LINK_POST\")." : "Bài Nội dung Kể chuyện trọn vẹn 0-Link (isLinkSlot = false, weaponCode = \"STORY_0LINK\")."}`,
    "   - BÀI #3 (ĐĂNG SAU KHÓA SỔ GIỮ LỬA · 22:30 tối VN = 09:30 sáng Mỹ thảo luận đầu ngày, UTC 15:30:00.000Z): Luôn là 0-Link Kéo tương tác cực mạnh #2 (Check-In điểm danh / Status nền màu tranh luận / Lưới A–I / Tin nóng) — BẮT BUỘC KHÁC HOÀN TOÀN vũ khí Bài #1 và KHÔNG LẶP vũ khí bài cuối cùng vừa đăng trên Page!",
    "3) Danh sách 5 Vũ khí Kéo tương tác (cho Bài #1 và Bài #3) & Quy tắc Ảnh Thật vs Ảnh AI:",
    "   - W1_HOLDING_SIGN (imageSourceMode = \"AI_GENERATED\"): AI vẽ nhân vật chính của ngách cầm bảng trắng/màu đội ghi câu hỏi/khẩu hiệu sắc nét. Phải chỉ định rõ Trang phục + Bối cảnh + Ánh sáng MỚI không lặp bài trước. Caption: 1 dòng Unicode đậm (6–12 từ) hoặc 1 câu hỏi ký ức. Comment #1: @followers + mở bát.",
    "   - W2_TRIPLE_COLLAGE (imageSourceMode = \"REAL_HD\"): 100% ẢNH THẬT HD 1080×1350 ghép 1 ảnh lớn trái (56%) + 2 ảnh nhỏ phải (44%), viền trắng 6–8px, SẠCH 0 CHỮ, 0 watermark. Caption: đúng 1 dòng Unicode đậm (𝗛𝗜𝗧 𝗔 𝗕𝗜𝗚 𝗬𝗘𝗦 𝗜𝗙 𝗬𝗢𝗨’𝗥𝗘 𝗦𝗧𝗜𝗟𝗟 𝗔 𝗙𝗔𝗡 𝗢𝗙...). Comment #1: @followers YES!!",
    "   - W3_LOYALTY_CHECKIN (imageSourceMode = \"AI_GENERATED\"): AI vẽ chân dung điện ảnh nửa dưới tối sâu tự nhiên, đặt chữ điểm danh bằng font mềm Candara Bold Sentence Case + bóng Gaussian + huy hiệu tròn đáy (CẤM font Impact cứng hay hộp đen viền vàng). Caption: cực ngắn 2–3 #Hashtag hoặc 3–4 dòng khẩu hiệu ngắn. Comment #1: @followers Checking in from...",
    "   - W4_COLORED_STATUS (imageSourceMode = \"FB_NATIVE_COLOR\"): 0% đăng ảnh .png, chọn trực tiếp Nền Màu gốc FB, tối đa 115 ký tự, công thức 2 vế: \"[2–3 từ cảm thán]. [Câu hỏi trực diện cài đúng 1 #Hashtag giữa câu]?\". Comment #1: @followers + chọn trước 1 đáp án gây tranh luận.",
    "   - W5_NEWS_DEBATE (imageSourceMode = \"REAL_HD\"): 100% ẢNH THẬT HD 4:5 (Thẻ BE HONEST 62% ảnh thật + 38% đáy trắng chữ cuối đỏ + Caption \"Can we get 1,000 comments saying '...' Let's make it happen! 👇\" không lặp chữ BE HONEST; HOẶC Tin nóng tràn viền font Candara Bold Sentence Case 0 hộp viền; HOẶC Lưới 3×3 A–I).",
    "4) Quy chuẩn Bài #2 (20:00 VN):",
    "   - Nếu STORY_0LINK (isLinkSlot = false, imageSourceMode = \"REAL_HD\"): Ghép đôi 2 ảnh thật HD sáng rõ, SẠCH 0 CHỮ. Caption mở 10 từ đầu bằng CON SỐ hoặc TRÍCH DẪN THẬT (100% sự thật, cấm bịa tin giả), kể trọn vẹn 4–5 đoạn ngắn tách dòng, kết bằng câu hỏi cảm xúc. Comment #1: @followers mở bát không link.",
    `   - Nếu BLOG_LINK_POST (isLinkSlot = true, imageSourceMode = "REAL_HD"): 100% Ảnh sự kiện thật HD sắc nét (0% AI, cấm Link Card). Caption: 12 từ đầu dòng 1 BẮT BUỘC đánh thẳng TÊN NHÂN VẬT + CẢM XÚC / TRÍCH DẪN SỐC CÓ CON SỐ THẬT; CẤM TUYỆT ĐỐI viết "link in comments", "read more below", "click below" hay 👇👇👇. Comment #1 sạch đúng 2 dòng: "Read more:\\n${linkDomainHint}". Bài Blog đi kèm 700–950 từ, tách mỗi đoạn đúng 1 câu (~70 từ/ads), đủ 4 ảnh thật 1280×720.`,
    ...(webWritingRules?.rulesText ? [`5) Quy cách viết Web bắt buộc: ${webWritingRules.rulesText.replace(/\s+/g, " ").trim()}`] : []),
    "",
    "=== 4. ĐỊNH DẠNG JSON TRẢ VỀ BẮT BUỘC (CHỈ TRẢ VỀ DUY NHẤT 1 OBJECT JSON HỢP LỆ, KHÔNG BỌC GIẢI THÍCH NGOÀI JSON) ===",
    "Toàn bộ phần phân tích/chỉ đạo viết bằng TIẾNG VIỆT sắc sảo, chuyên sâu như Giám đốc Marketing thực chiến; riêng `sampleEnglishCaption` và `sampleFirstComment` viết bằng TIẾNG ANH chuẩn bản xứ Mỹ thu hút cực mạnh và sẵn sàng sử dụng.",
    stringifyJson(
      {
        executiveDiagnosis:
          "Chẩn đoán sâu 3–5 câu từ số liệu thật của Page (tốc độ thích/giờ, phân rã cảm xúc, tỷ lệ bình luận/thích, độ nóng Talking About, vì sao bài đỉnh nhất vừa nổ và mạch cảm xúc fan Mỹ đang mê nhất).",
        winningPatterns: [
          "Điểm thắng #1 rút ra từ bài có số liệu cao nhất trên Page (nêu rõ mã bài, con số, nhân vật/góc đánh)",
          "Điểm thắng #2 về khung giờ / kiểu câu hỏi / cảm xúc kích fan Mỹ bình luận mạnh",
        ],
        weaknessAndFixes: [
          "Điểm yếu hoặc rủi ro #1 từ các bài có tương tác thấp hơn + cách khắc phục cụ thể cho ngày mai",
          "Điểm cần tránh #2 để không lặp định dạng hoặc bị thuật toán giảm phân phối",
        ],
        linkStrategyDecision:
          "Kết luận dứt khoát chế độ gắn Link ngày mai theo 3 mốc tích lũy 3–7 ngày và giải thích lý do bảo vệ/tối ưu Reach.",
        freeTrafficHijackTip:
          "Nếu có bài 0-Link vừa nổ ≥ 300–500 thích, chỉ rõ mã bài đó và gợi ý chủ đề bài Blog liên quan để thả thêm link dưới comment hứng click miễn phí; nếu chưa có thì hướng dẫn mục tiêu kích nổ bài 0-Link ngày mai để áp dụng.",
        orderStrategyRationale:
          "Giải thích chiến thuật sắp xếp thứ tự 3 bài ngày mai: Vì sao Bài #1 phải tung ra ĐĂNG TRƯỚC lúc 07:30 mồi sóng, Bài #2 đón sóng lúc 20:00, và Bài #3 ĐĂNG SAU khóa sổ lúc 22:30.",
        slots: [
          {
            slotNumber: 1,
            postSequenceRole: "Đăng trước mở màn · 07:30 VN (18:30 tối Mỹ)",
            timeVn: "07:30",
            timeUtc: "00:30Z",
            isLinkSlot: false,
            weaponCode: "W1_HOLDING_SIGN | W2_TRIPLE_COLLAGE | W5_NEWS_DEBATE | W3_LOYALTY_CHECKIN | W4_COLORED_STATUS",
            weaponTitle: "Tên tiếng Việt rõ ràng của vũ khí được chọn",
            imageSourceMode: "REAL_HD | AI_GENERATED | FB_NATIVE_COLOR",
            topicAndHookAngle: "Nhân vật cụ thể + chủ đề/câu hỏi đánh trúng tim đen fan Mỹ của Page này (cụ thể, thu hút, không chung chung)",
            whyOrderAndTiming: "Vì sao bài này phải được đăng trước mở màn đầu ngày dựa trên số liệu bài trước",
            visualDirection: "Chỉ đạo chi tiết làm ảnh 1080×1350 (cảnh thật nào cần lấy hoặc trang phục/bối cảnh/ánh sáng/chữ in trên bảng nếu là AI, font chữ, bố cục)",
            captionDirection: "Chỉ đạo cách viết Caption thu hút đúng chuẩn vũ khí này",
            sampleEnglishCaption: "Bản Caption tiếng Anh hoàn chỉnh cực cuốn đúng chuẩn Skill (dùng luôn được)",
            firstCommentDirection: "Chỉ đạo cách thả Comment #1 mở bát kéo tranh luận",
            sampleFirstComment: "@followers ... (bình luận mở bát tiếng Anh hoàn chỉnh)",
            blogTopicAndAngle: "",
          },
          {
            slotNumber: 2,
            postSequenceRole: "Đăng giữa ngày đón sóng đọc · 20:00 VN (07:00 sáng Mỹ)",
            timeVn: "20:00",
            timeUtc: "13:00Z",
            isLinkSlot: isLinkUnlocked,
            weaponCode: isLinkUnlocked ? "BLOG_LINK_POST" : "STORY_0LINK",
            weaponTitle: isLinkUnlocked ? "Bài kể chuyện + gắn Link Blog ở Comment #1" : "Bài kể chuyện trọn vẹn 0-Link",
            imageSourceMode: "REAL_HD",
            topicAndHookAngle: "Câu chuyện / sự kiện CÓ THẬT 100% có con số hoặc trích dẫn đắt giá về nhân vật/đội bóng/nghệ sĩ của Page",
            whyOrderAndTiming: "Vì sao đặt câu chuyện này ở giữa ngày lúc 07:00 sáng Mỹ để đón đà Reach từ Bài #1",
            visualDirection: "Chỉ đạo ghép 2 ảnh thật HD hoặc ảnh sự kiện thật sắc nét 1080×1350 (0% AI, sạch 0 chữ)",
            captionDirection: "Chỉ đạo mở 10–12 từ đầu bằng Tên nhân vật + Con số/Trích dẫn thật, tách 4–5 đoạn ngắn (0% từ khóa câu link)",
            sampleEnglishCaption: "Bản Caption kể chuyện tiếng Anh hoàn chỉnh 4–5 đoạn ngắn tách dòng cực cuốn",
            firstCommentDirection: isLinkUnlocked ? "Đặt sạch đúng 2 dòng Read more + URL rút gọn (có thể kèm 1 comment mồi thảo luận riêng)" : "Bình luận @followers chia sẻ cảm xúc mở đầu thảo luận (0-Link)",
            sampleFirstComment: isLinkUnlocked ? `Read more:\n${linkDomainHint}` : "@followers ...",
            blogTopicAndAngle: isLinkUnlocked ? "Tiêu đề tiếng Anh hấp dẫn + dàn ý 4 phần cho bài Blog 700–950 từ (mỗi đoạn 1 câu ~70 từ/ads, gợi ý 4 ảnh thật 1280×720)" : "",
          },
          {
            slotNumber: 3,
            postSequenceRole: "Đăng sau khóa sổ giữ lửa · 22:30 VN (09:30 sáng Mỹ)",
            timeVn: "22:30",
            timeUtc: "15:30Z",
            isLinkSlot: false,
            weaponCode: "Vũ khí kéo tương tác KHÁC HẲN Bài #1 và không lặp bài cuối hôm qua",
            weaponTitle: "Tên tiếng Việt của vũ khí khóa sổ",
            imageSourceMode: "REAL_HD | AI_GENERATED | FB_NATIVE_COLOR",
            topicAndHookAngle: "Chủ đề điểm danh / bình chọn / tranh luận sôi nổi khác chủ đề Bài #1 để nuôi bình luận xuyên đêm",
            whyOrderAndTiming: "Vì sao bài này phải đăng sau lúc 22:30 để kéo chuỗi comment dài giữ lửa đề xuất sang ngày hôm sau",
            visualDirection: "Chỉ đạo hình ảnh chi tiết đúng quy chuẩn vũ khí được chọn",
            captionDirection: "Chỉ đạo cách viết Caption thu hút đúng quy chuẩn",
            sampleEnglishCaption: "Bản Caption tiếng Anh hoàn chỉnh đúng chuẩn vũ khí",
            firstCommentDirection: "Chỉ đạo Comment #1 @followers mồi fan điểm danh / chọn phe",
            sampleFirstComment: "@followers ...",
            blogTopicAndAngle: "",
          },
        ],
      },
      null,
      2,
    ),
  ].join("\n");
}

function normalizeAiSlotPlan(
  rawSlot: Record<string, unknown> | undefined,
  fallbackSlot: FacebookPageStrategyReport["nextDaySlots"][number],
  forceLinkState: boolean,
): FacebookAiMarketingSlotPlan {
  const slotNumber = fallbackSlot.slotNumber;
  const isLinkSlot = slotNumber === 2 ? forceLinkState : false;
  const rawWeaponCode = cleanStr(rawSlot?.weaponCode, fallbackSlot.weaponCode);
  const effectiveWeaponCode =
    slotNumber === 2
      ? isLinkSlot
        ? FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK
        : FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK
      : IMAGE_MODE_BY_WEAPON[rawWeaponCode]
        ? rawWeaponCode
        : fallbackSlot.weaponCode;
  const rawMode = cleanStr(rawSlot?.imageSourceMode) as FacebookAiImageSourceMode;
  const enforcedMode: FacebookAiImageSourceMode =
    IMAGE_MODE_BY_WEAPON[effectiveWeaponCode] ??
    (VALID_IMAGE_MODES.has(rawMode) ? rawMode : fallbackSlot.imageSourceMode);

  return {
    slotNumber,
    postSequenceRole: cleanStr(rawSlot?.postSequenceRole, fallbackSlot.postSequenceRole),
    timeVn: fallbackSlot.timeVn,
    timeUtc: fallbackSlot.timeUtc,
    isLinkSlot,
    weaponCode: effectiveWeaponCode,
    weaponTitle: cleanStr(rawSlot?.weaponTitle, fallbackSlot.weaponTitle),
    imageSourceMode: enforcedMode,
    topicAndHookAngle: cleanStr(rawSlot?.topicAndHookAngle, fallbackSlot.rationale),
    whyOrderAndTiming: cleanStr(rawSlot?.whyOrderAndTiming, fallbackSlot.rationale),
    visualDirection: cleanStr(rawSlot?.visualDirection, fallbackSlot.visualSpec),
    captionDirection: cleanStr(rawSlot?.captionDirection, fallbackSlot.captionSpec),
    sampleEnglishCaption: cleanStr(rawSlot?.sampleEnglishCaption, fallbackSlot.captionSpec),
    firstCommentDirection: cleanStr(rawSlot?.firstCommentDirection, fallbackSlot.comment1Spec),
    sampleFirstComment: cleanStr(rawSlot?.sampleFirstComment, fallbackSlot.comment1Spec),
    ...(isLinkSlot ? { blogTopicAndAngle: cleanStr(rawSlot?.blogTopicAndAngle) } : {}),
  };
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
        promptVersion: "fb-marketing-director-35pages-v1",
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
  const isLinkReady = report.linkReadiness === FB_STRATEGY_CONSTANTS.READINESS_READY;
  const normalizedSlots: FacebookAiMarketingSlotPlan[] = report.nextDaySlots.map((fallbackSlot) => {
    const matchedRaw =
      rawSlots.find((candidate) => Number(candidate?.slotNumber) === fallbackSlot.slotNumber) ??
      rawSlots[fallbackSlot.slotNumber - 1];
    return normalizeAiSlotPlan(matchedRaw, fallbackSlot, isLinkReady);
  });

  if (
    normalizedSlots.length === 3 &&
    normalizedSlots[0].weaponCode === normalizedSlots[2].weaponCode &&
    report.nextDaySlots[2].weaponCode !== normalizedSlots[0].weaponCode
  ) {
    const fallback3 = report.nextDaySlots[2];
    normalizedSlots[2] = {
      ...normalizedSlots[2],
      weaponCode: fallback3.weaponCode,
      weaponTitle: fallback3.weaponTitle,
      imageSourceMode: fallback3.imageSourceMode,
    };
  }

  const providerLabel = [aiResponse?.aiMetadata?.provider, aiResponse?.aiMetadata?.model].filter(Boolean).join(" / ") || "AI Strategist";
  const generatedAt = new Date().toISOString();
  const basePlan: Omit<FacebookAiMarketingPlan, "productionBriefMarkdown"> = {
    generatedAt,
    providerModel: providerLabel,
    basedOnTrackedPosts: report.trackedPostsCount,
    followersSnapshot: report.followersCount,
    talkingAboutSnapshot: Math.max(0, page.talkingAboutCount ?? 0),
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
      "Bài #1 (07:30) tung ra mở màn kích tương tác phản xạ nhanh mồi đà Reach -> Bài #2 (20:00) đón sóng fan Mỹ đọc sáng sớm -> Bài #3 (22:30) khóa sổ kéo thảo luận xuyên đêm.",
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
