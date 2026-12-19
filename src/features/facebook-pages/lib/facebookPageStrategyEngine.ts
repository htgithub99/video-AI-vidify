import { captionRange, editorialGoals, pageTimes, preferContext } from "./pageEditorial.js";
import {scanKey} from "./smartScan.js";
import { developmentSchedule } from "./pageDevelopment.js";
import { audienceBrief, belongsToPage, pageAudience, type PageAudience } from "./pageAudience.js";
import { hashtagRule } from "./pageHashtags.js";
import { captionSourceRule, readyPageCaption } from "./pageCaption.js";
import type { PageAnalysisOptions, PageDevelopment } from "../../../types/facebookVia.js";
import { sourceLine, displayPlanDate, vnPlanDate } from "./pageAnalysisOptions.js";
import { slotWebBrief } from "./webEditorial.js";
import { layoutHistory, layoutBrief, recommendLayouts, type LayoutId } from "./photoLayouts.js";
import { measured, stats, isLink, linkType, decision } from "./marketingAnalytics.js";
import { FB_STRATEGY_CONSTANTS, FB_VIA_SCAN, FB_VIA_UI } from "../../../constants/facebookVia.js";
import type {
  FacebookAiImageSourceMode,
  FacebookAiMarketingSlotPlan,
  FacebookMetricsScanRange,
  FacebookPage,
  FacebookPost,
  FacebookPostMetrics,
  FacebookPostRoleCategory,
} from "../../../types/facebookVia";

export type FacebookLinkReadinessState =
  | typeof FB_STRATEGY_CONSTANTS.READINESS_LOCKED
  | typeof FB_STRATEGY_CONSTANTS.READINESS_WARMING
  | typeof FB_STRATEGY_CONSTANTS.READINESS_READY;

export type FacebookWeaponCode =
  | typeof FB_STRATEGY_CONSTANTS.WEAPON_W1
  | typeof FB_STRATEGY_CONSTANTS.WEAPON_W2
  | typeof FB_STRATEGY_CONSTANTS.WEAPON_W3
  | typeof FB_STRATEGY_CONSTANTS.WEAPON_W4
  | typeof FB_STRATEGY_CONSTANTS.WEAPON_W5
  | typeof FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK
  | typeof FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK
  | typeof FB_STRATEGY_CONSTANTS.WEAPON_REEL;

export interface FacebookWeaponPerformanceRow {
  code: FacebookWeaponCode;
  shortTag: string;
  name: string;
  benchmarkLabel: string;
  isEngagementWeapon: boolean;
  totalPosts: number;
  trackedPosts: number;
  avgReactions: number;
  maxReactions: number;
  avgComments: number;
  avgShares: number;
  engagementRatePct: number;
}

export interface FacebookStrategyAuditFinding {
  id: string;
  severity: "critical" | "warn" | "ok";
  title: string;
  detail: string;
  actionPostId?: string;
  actionCodeLabel?: string;
  actionCopyText?: string;
  actionPostUrl?: string;
}

export interface FacebookHijackCandidate {
  postId: string;
  order: number;
  codeLabel: string;
  reactions: number;
  comments: number;
  postUrl: string;
  hasVerifiedHijackPlan: boolean;
  suggestedComment: string;
}

export interface FacebookLinkSlotCommentPair {
  minuteZeroSeedComment: string;
  delayedLinkComment: string;
  openableLinkUrl: string;
}

export interface FacebookNextDaySlotPlan {
  targetDate?: string;
  engagementFormat?: string;
  slotNumber: 1 | 2 | 3 | 4;
  strategy?: string;
  postCategory: FacebookPostRoleCategory;
  postSequenceRole: string;
  timeVn: string;
  timeUtc: string;
  isLinkSlot: boolean;
  weaponCode: FacebookWeaponCode;
  weaponTitle: string;
  imageSourceMode: FacebookAiImageSourceMode;
  visualSpec: string;
  layoutChoices?: LayoutId[];
  layoutReason?: string;
  wordRange?: [number,number];
  captionSpec: string;
  comment1Spec: string;
  rationale: string;
}

export interface FacebookDailySlotsMixSummary {
  engagementCount: number;
  postCount: number;
  linkCount: number;
  label: string;
}

export interface FacebookImageOriginDuelSummary {
  aiTotalPosts: number;
  aiExplicitTaggedPosts: number;
  aiTrackedPosts: number;
  aiAvgReactions: number;
  aiMaxReactions: number;
  aiAvgComments: number;
  realTotalPosts: number;
  realTrackedPosts: number;
  realAvgReactions: number;
  realMaxReactions: number;
  realAvgComments: number;
}

export function resolveWeaponRoleCategory(weaponCode: string, isLinkSlot?: boolean): FacebookPostRoleCategory {
  if (
    isLinkSlot === true ||
    weaponCode === FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK ||
    weaponCode === FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK
  ) {
    return "POST";
  }
  return "ENGAGEMENT";
}

export function summarizeDailySlotsMix(
  slots: ReadonlyArray<{ weaponCode: string; isLinkSlot: boolean; postCategory?: FacebookPostRoleCategory }>,
  labels?: { engagementUnit?: string; postUnit?: string; linkUnit?: string; zeroLinkTag?: string },
): FacebookDailySlotsMixSummary {
  const engageWord = labels?.engagementUnit || "Tương tác";
  const postWord = labels?.postUnit || "Bài Post";
  const linkWord = labels?.linkUnit || "Link";
  const zeroLinkWord = labels?.zeroLinkTag || "0-Link";

  let engagementCount = 0;
  let postCount = 0;
  let linkCount = 0;
  slots.forEach((slot) => {
    const category = slot.postCategory ?? resolveWeaponRoleCategory(slot.weaponCode, slot.isLinkSlot);
    if (category === "POST") {
      postCount += 1;
    } else {
      engagementCount += 1;
    }
    if (slot.isLinkSlot) {
      linkCount += 1;
    }
  });

  const linkSuffix = linkCount > 0 ? `${linkCount} ${linkWord}` : zeroLinkWord;
  const label =
    postCount === 0
      ? `${engagementCount} ${engageWord} (${zeroLinkWord})`
      : engagementCount === 0
        ? `${postCount} ${postWord} (${linkSuffix})`
        : `${engagementCount} ${engageWord} · ${postCount} ${postWord} (${linkSuffix})`;

  return { engagementCount, postCount, linkCount, label };
}

export const CAPTION_LINK_BAIT_REGEX =
  /\b(?:(?:read\s+(?:the\s+)?(?:full\s+)?)?(?:analysis|story|article|details|report|more|link)\s+in\s+(?:the\s+)?(?:first\s+)?comments?|check\s+(?:out\s+)?(?:the\s+)?(?:first\s+)?comments?|see\s+(?:the\s+)?first\s+comment|read\s+more\s+below|full\s+story\s+below|click\s+(?:the\s+)?link(?:\s+below)?|link\s+below)\b|👇\s*👇+/i;

// Meta Content Distribution Guidelines demotion triggers: Withholding-info clickbait, sensational AI clichés, and explicit react/share/tag bait.
export const META_DEMOTION_PHRASE_REGEX =
  /\b(?:you\s+won['’]?t\s+believe|will\s+leave\s+you\s+speechless|left\s+(?:everyone|fans)\s+speechless|has\s+the\s+entire\s+[a-z0-9]+\s+talking|sent\s+shockwaves\s+through|shocked\s+the\s+(?:entire\s+)?(?:sports\s+|music\s+)?world|broke\s+the\s+internet|what\s+happened\s+next\s+will|share\s+this\s+with\s+\d+\s+friends|tag\s+someone\s+who|like\s+if\s+you.+love\s+if\s+you)\b/i;

const REPETITIVE_YES_BAIT_ASCII_REGEX = /\b(?:hit\s+a\s+big\s+yes|say\s+yes\s+if)\b/i;

const normalizeComparableEnglishTokens = (raw: string): string =>
  (raw || "")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const isDebateQuestionRedundantInCaption = (
  debateQuestion: string | null | undefined,
  sampleCaption: string | null | undefined,
): boolean => {
  const normQ = normalizeComparableEnglishTokens(debateQuestion || "");
  if (!normQ) return true;
  const normCap = normalizeComparableEnglishTokens(sampleCaption || "");
  if (!normCap) return false;
  return normCap.includes(normQ);
};

export const hasRepetitiveYesBaitPhrase = (rawText: string): boolean => {
  if (!rawText) return false;
  const asciiFolded = rawText.normalize("NFKD");
  return REPETITIVE_YES_BAIT_ASCII_REGEX.test(asciiFolded);
};

export function resolveLinkSlotCommentPair(
  slot: Pick<FacebookAiMarketingSlotPlan, "sampleFirstComment" | "sampleSecondComment">,
  options?: { fallbackDomainHint?: string; subjectLabel?: string },
): FacebookLinkSlotCommentPair {
  const firstRaw = (slot.sampleFirstComment || "").trim();
  const secondRaw = (slot.sampleSecondComment || "").trim();
  const fallbackDomain = (options?.fallbackDomainHint || "https://feji.in/<slug>").trim();
  const subject = (options?.subjectLabel || "this story").trim();

  const firstHasUrl = /https?:\/\/\S+/i.test(firstRaw) || /^read\s+more\s*:/i.test(firstRaw);
  const secondHasUrl = /https?:\/\/\S+/i.test(secondRaw) || /^read\s+more\s*:/i.test(secondRaw);

  const rawLinkCandidate = firstHasUrl ? firstRaw : secondHasUrl ? secondRaw : fallbackDomain;
  const rawSeedCandidate =
    !firstHasUrl && firstRaw
      ? firstRaw
      : !secondHasUrl && secondRaw
        ? secondRaw
        : `@followers Where do you honestly stand on ${subject}? Drop your take below! 👇`;

  const urlHit = /https?:\/\/[^\s"'<>[\]]+/i.exec(rawLinkCandidate)?.[0]?.replace(/[.,;:!?)]+$/, "") || "";
  const openableLinkUrl = urlHit && !urlHit.includes("...") && !urlHit.includes("…") && !urlHit.includes("<") ? urlHit : "";
  const normalizedLinkComment = urlHit || fallbackDomain;
  const cleanSeed = rawSeedCandidate.replace(/https?:\/\/\S+/gi, "").replace(/\bread\s+more\s*:/gi, "").trim();
  const normalizedSeedComment = cleanSeed
    ? /^@(?:followers|everyone)\b/i.test(cleanSeed)
      ? cleanSeed
      : `@followers ${cleanSeed}`
    : `@followers Where do you honestly stand on ${subject}? Drop your take below! 👇`;

  return {
    minuteZeroSeedComment: normalizedSeedComment,
    delayedLinkComment: normalizedLinkComment,
    openableLinkUrl,
  };
}

export interface FacebookPageStrategyReport {
  audience: PageAudience;
  development: ReturnType<typeof developmentSchedule>;
  subjectLabel: string;
  followersCount: number;
  totalPosts: number;
  postedCount: number;
  unpostedCount: number;
  trackedPostsCount: number;
  untrackedPostedCount: number;
  linkedUrlPostsCount: number;
  avgReactions: number;
  maxReactions: number;
  avgReach: number;
  avgComments: number;
  avgShares: number;
  totalLinkClicks: number;
  engagementRatePct: number;
  commentsPer1kReach: number;
  sharesPer1kReach: number;
  breakoutPostsCount: number;
  allTimeBreakoutPostsCount: number;
  isReachStalledCooldown: boolean;
  strongBreakoutCount: number;
  breakoutTargetPosts: number;
  breakoutProgressPct: number;
  linkReadiness: FacebookLinkReadinessState;
  linkReadinessSummary: string;
  whenToOpenLinkAdvice: string;
  dailyMixSummary: string;
  imageOriginDuel: FacebookImageOriginDuelSummary;
  weaponRows: FacebookWeaponPerformanceRow[];
  auditFindings: FacebookStrategyAuditFinding[];
  nextDaySlots: FacebookNextDaySlotPlan[];
  topHijackCandidate: FacebookHijackCandidate | null;
  postWeaponsByFolder: Record<string, { code: FacebookWeaponCode; shortTag: string; name: string }>;
}

interface WeaponCatalogMeta {
  code: FacebookWeaponCode;
  shortTag: string;
  name: string;
  benchmarkLabel: string;
  isEngagementWeapon: boolean;
  imageSourceMode: FacebookAiImageSourceMode;
  slot1Bonus: number;
  slot3Bonus: number;
  priorityRank: number;
  buildVisualSpec: (subject: string) => string;
  buildCaptionSpec: (subject: string) => string;
  buildCommentSpec: (subject: string, linkDomainHint?: string) => string;
}

const WEAPON_CATALOG: readonly WeaponCatalogMeta[] = [
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_W1,
    shortTag: "Cầm bảng hỏi",
    name: "AI Nhân vật cầm tấm bảng hỏi trực tiếp (Holding Sign)",
    benchmarkLabel: "Kỳ vọng thực tế 35 Page: 1.300 – 4.200+ lượt thích · Phản xạ bình luận cực nhanh",
    isEngagementWeapon: true,
    imageSourceMode: "AI_GENERATED",
    slot1Bonus: 65,
    slot3Bonus: 20,
    priorityRank: 1,
    buildVisualSpec: (subject) =>
      `[ẢNH AI 4:5 · 1080×1350] Vẽ ${subject} tự nhiên cầm tấm bảng trắng/màu đặc trưng ghi chữ sắc nét — XOAY VÒNG câu hỏi đời thường (vd: "Be honest — do you still believe in us this season?", "If this popped up on your feed, drop your city!", "Describe his career in ONE word!"), tránh đóng khung lặp chữ "HIT A BIG YES". Bắt buộc đổi mới trang phục + bối cảnh + ánh sáng.`,
    buildCaptionSpec: (subject) =>
      `1 câu hỏi ký ức / cảm xúc ngắn gọn như người thật hỏi (6–14 từ) về ${subject}, hoặc 1 dòng in đậm Unicode ngắn không lặp nguyên câu bài trước.`,
    buildCommentSpec: (subject) =>
      `@followers Locking in my honest answer first! ❤️ Share your favorite memory or city for ${subject} below! 👇`,
  },
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_W3,
    shortTag: "Điểm danh fan",
    name: "AI Chân dung điện ảnh điểm danh fan trung thành (Loyalty Check-In)",
    benchmarkLabel: "Kỳ vọng thực tế 35 Page: 1.600 – 3.300+ lượt thích · Kéo chuỗi bình luận dài",
    isEngagementWeapon: true,
    imageSourceMode: "AI_GENERATED",
    slot1Bonus: 25,
    slot3Bonus: 70,
    priorityRank: 2,
    buildVisualSpec: (subject) =>
      `[ẢNH AI 4:5 · 1080×1350] Chân dung điện ảnh của ${subject} (xoay vòng trang phục & bối cảnh mới), nửa dưới chuyển tối sâu tự nhiên. Đặt chữ điểm danh bằng font mềm Candara Bold viết thường (Sentence Case) + bóng mờ Gaussian mịn + huy hiệu tròn đáy (CẤM dùng font Impact cứng hay khung hộp đen viền vàng).`,
    buildCaptionSpec: (subject) =>
      `Cực ngắn: tối đa 1 hashtag cộng đồng ${subject} hoặc 3–4 dòng khẩu hiệu siêu ngắn (3–6 từ/dòng) để mắt đọc tập trung vào chữ trên ảnh.`,
    buildCommentSpec: (subject) =>
      `@followers Checking in! Drop your city or state below if you're still riding with ${subject} for life! 👇❤️`,
  },
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_W2,
    shortTag: "Album / Ghép 3 ảnh",
    name: "Album 3–5 ảnh thật HD rời (Photo Dump) hoặc Ghép 3 ảnh thật 0 chữ",
    benchmarkLabel: "Kỳ vọng thực tế: Hút lượt bấm xem từng ảnh (Photo Clicks x3 Dwell Time) · Rất tự nhiên như Page chính chủ",
    isEngagementWeapon: true,
    imageSourceMode: "REAL_HD",
    slot1Bonus: 60,
    slot3Bonus: 25,
    priorityRank: 3,
    buildVisualSpec: (subject) =>
      `[100% ẢNH THẬT HD · SẠCH 0 CHỮ] Nếu trong ngày chưa có bài Album nhiều ảnh: có thể đăng Album 3–4 file ảnh thật rời (media_1.jpg..media_4.jpg) hậu trường/đời thường của ${subject}; nếu trong ngày đã có bài Album nhiều ảnh thì BẮT BUỘC dùng 1 ảnh ghép 3 khung (1 lớn trái 56% + 2 nhỏ phải 44%, viền trắng 6–8px) để giữ trần tối đa 1 Album/ngày.`,
    buildCaptionSpec: (subject) =>
      `SIÊU NGẮN 1 DÒNG (4–18 TỪ, chuẩn Steelers "Back to work 🫡"): câu cảm thán đời thường tự nhiên hoặc hỏi nhanh khoảnh khắc yêu thích của ${subject} — tuyệt đối không viết nhiều đoạn, không dùng câu dụ thả tim/chia sẻ phạm luật Engagement Bait của Meta.`,
    buildCommentSpec: (subject) =>
      `@followers Slide #1 hits different! ❤️ Which moment of ${subject} is your favorite? Drop it below! 👇`,
  },
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_W5,
    shortTag: "Bình chọn / Thảo luận",
    name: "Ảnh thật 4:5 Tin nóng tranh luận / Thẻ BE HONEST / Lưới 3×3 A–I",
    benchmarkLabel: "Kỳ vọng thực tế 35 Page: Hút bình luận tranh luận hai chiều & gọi 1.000 comments",
    isEngagementWeapon: true,
    imageSourceMode: "REAL_HD",
    slot1Bonus: 45,
    slot3Bonus: 55,
    priorityRank: 4,
    buildVisualSpec: (subject) =>
      `[100% ẢNH THẬT HD · 1080×1350] Chọn 1 trong 3 bố cục ảnh thật: (1) Thẻ BE HONEST: 62% chân dung thật + 38% đáy trắng dòng cuối đỏ; (2) Tin nóng tràn viền + đáy tối mượt + font Candara Bold Sentence Case 0 hộp viền; hoặc (3) Lưới 9 ô A–I khoảnh khắc thật của ${subject}.`,
    buildCaptionSpec: (subject) =>
      `Chuẩn Luật Meta (Authentic Discussion, tránh Comment Bait máy móc): Với thẻ BE HONEST hoặc Tin nóng / Lưới A–I, viết 1–2 câu ngắn gọn (15–30 từ) đặt câu hỏi thảo luận mở hai chiều thật sự về ${subject} (hạn chế ép gõ lặp 1 cụm từ máy móc khi Page đã mở Link).`,
    buildCommentSpec: (subject) =>
      `@followers Tough choice! I'm locking in my pick first — what's your honest answer for ${subject}? Let's hear it below! 👇🔥`,
  },
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_W4,
    shortTag: "Chữ nền màu",
    name: "Status Nền Màu Gốc Facebook (Native Text ≤ 115 ký tự)",
    benchmarkLabel: "Kỳ vọng thực tế 35 Page: Hiển thị chữ to nổi bật trên bảng tin, không bị quét ảnh chữ",
    isEngagementWeapon: true,
    imageSourceMode: "FB_NATIVE_COLOR",
    slot1Bonus: 20,
    slot3Bonus: 60,
    priorityRank: 5,
    buildVisualSpec: () =>
      "[PHÔNG NỀN MÀU GỐC FACEBOOK · 0% FILE ẢNH] CẤM tải ảnh .png toàn chữ lên Facebook. Chọn trực tiếp ô Nền Màu gốc của Facebook khi đăng bài.",
    buildCaptionSpec: (subject) =>
      `Tối đa 115 ký tự theo đúng công thức 2 vế: "[2–3 từ cảm thán đời thường]. [Câu hỏi trực diện về ${subject}]?" Có thể thêm 1 hashtag cuối bài trong giới hạn ký tự.`,
    buildCommentSpec: (subject) =>
      `@followers Mine is locked in! Drop yours in the comments and let's see which ${subject} favorite wins! 👇`,
  },
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK,
    shortTag: "Kể chuyện",
    name: "Bài kể chuyện trọn vẹn 0-Link (Album 3–5 ảnh thật rời hoặc Ghép đôi HD)",
    benchmarkLabel: "Giữ chân độc giả Mỹ bấm lướt ảnh & đọc sâu · Xóa sạch thư mục blog/ cho bài 0-Link",
    isEngagementWeapon: false,
    imageSourceMode: "REAL_HD",
    slot1Bonus: 0,
    slot3Bonus: 0,
    priorityRank: 6,
    buildVisualSpec: (subject) =>
      `[100% ẢNH THẬT HD · SẠCH 0 CHỮ] Nếu đây là bài duy nhất dùng Album trong ngày: đăng Album 3–4 file ảnh thật rời (media_1.jpg..media_4.jpg) của ${subject}; ngược lại dùng 1 ảnh ghép đôi 2 ảnh thật HD 1080×1350 (tối đa 1 bài Album nhiều ảnh/ngày).`,
    buildCaptionSpec: (subject) =>
      `Bài 0-Link đọc trên tường Page (45–85 từ · 2–3 đoạn ngắn súc tích): mở đầu trực diện bằng sự kiện/phát ngôn thật 100% của ${subject} (0% giật tít phóng đại phạm luật Meta), kết bằng 1 câu hỏi cảm xúc tự nhiên.`,
    buildCommentSpec: (subject) =>
      `@followers Pure class on and off the field! What do you admire most about this chapter of ${subject}? 👇`,
  },
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK,
    shortTag: "Bài gắn link Web",
    name: "Bài có link hoặc nội dung Blog",
    benchmarkLabel: "So sánh ảnh ghép và album ở cùng tuổi bài. Xác nhận vị trí link trong mục Traffic.",
    isEngagementWeapon: false,
    imageSourceMode: "REAL_HD",
    slot1Bonus: 0,
    slot3Bonus: 0,
    priorityRank: 7,
    buildVisualSpec: (subject) =>
      `[100% ẢNH THẬT HD · ƯU TIÊN DÀNH SUẤT ALBUM DUY NHẤT TRONG NGÀY CHO BÀI LINK] Xuất Album 3–5 file ảnh sự kiện thật sắc nét (media_1.jpg..media_4.jpg sạch 0 chữ: 1 ảnh chính diện ${subject} + 2–3 ảnh khoảnh khắc chi tiết) để tăng Photo Clicks bảo vệ Reach vòng đầu (nếu tin nóng 1 khoảnh khắc hoặc ngày đã có Album khác thì dùng 1 ảnh thật 4:5 cận mặt). Bài Blog đi kèm dài 700–950 từ + tối thiểu 4 ảnh thật 1280×720.`,
    buildCaptionSpec: (subject) =>
      `CHUẨN LUẬT META & CÔNG THỨC STEELERS — NGẮN GỌN 22–50 TỪ (1–2 ĐOẠN SÚC TÍCH, KHÔNG BỊ CẮT 'SEE MORE'): Câu 1–2 tóm tắt rõ ràng, minh bạch, đúng sự thật 100% về hành động/phát ngôn của ${subject} (CẤM giấu thông tin câu mồi Withholding Clickbait, CẤM phóng đại mùi AI kiểu "JUST IN... has the ENTIRE NFL talking", CẤM từ khóa nhắc đến link/comments/👇👇👇); có thể kèm 1 câu hỏi thảo luận tự nhiên (8–14 từ) để đẩy khung Bình luận sát ngay dưới ảnh.`,
    buildCommentSpec: (subject, linkDomainHint) =>
      `[Phút 0 mở bát giữ 0-Link] @followers Honest question — whose side are you taking on this ${subject} move? 👇\n[Sau 10–15p có tương tác đầu mới thả Link trần]\n${linkDomainHint || "https://feji.in/..."}`,
  },
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_REEL,
    shortTag: "Video / Reel",
    name: "Bài Video / Reel ngắn",
    benchmarkLabel: "Không khuyến khích (0% Reel trong Skill) — ưu tiên 100% bài Ảnh & Status nền màu",
    isEngagementWeapon: false,
    imageSourceMode: "REAL_HD",
    slot1Bonus: 0,
    slot3Bonus: 0,
    priorityRank: 8,
    buildVisualSpec: () => "Tạm ngưng 100% Video/Reel để không chia tệp khán giả thích đọc bài viết.",
    buildCaptionSpec: () => "Chuyển toàn bộ sang 5 vũ khí Ảnh 4:5 và Status nền màu ở trên.",
    buildCommentSpec: () => "Đặt bình luận mở đầu để tương tác với người xem.",
  },
];

const WEAPON_META_MAP = new Map<FacebookWeaponCode, WeaponCatalogMeta>(WEAPON_CATALOG.map((item) => [item.code, item]));

const WEAPON_EN_META: Record<FacebookWeaponCode, { shortTag: string; name: string; benchmarkLabel: string }> = {
  [FB_STRATEGY_CONSTANTS.WEAPON_W1]: {
    shortTag: "Holding Sign",
    name: "AI Character Holding Direct Question Sign (Holding Sign)",
    benchmarkLabel: "35-Page benchmark: 1,300 – 4,200+ reactions · Fast organic comment velocity",
  },
  [FB_STRATEGY_CONSTANTS.WEAPON_W3]: {
    shortTag: "Fan Check-In",
    name: "AI Cinematic Portrait Fan Roll-Call (Loyalty Check-In)",
    benchmarkLabel: "35-Page benchmark: 1,600 – 3,300+ reactions · Long comment threads",
  },
  [FB_STRATEGY_CONSTANTS.WEAPON_W2]: {
    shortTag: "Album / 3-Photo",
    name: "3–5 Real HD Photo Dump Album or Clean 3-Photo Collage",
    benchmarkLabel: "Benchmark: High multi-photo clicks (3x dwell time) · Natural official-page feel",
  },
  [FB_STRATEGY_CONSTANTS.WEAPON_W5]: {
    shortTag: "Poll / Debate",
    name: "4:5 Real Photo Hot-Topic Debate / BE HONEST Card / 3×3 A–I Grid",
    benchmarkLabel: "35-Page benchmark: Two-way fan debates & 1,000+ comment threads",
  },
  [FB_STRATEGY_CONSTANTS.WEAPON_W4]: {
    shortTag: "Colored Status",
    name: "Native Facebook Colored Background Status (≤ 115 chars)",
    benchmarkLabel: "35-Page benchmark: High-contrast feed typography without text-image penalty",
  },
  [FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK]: {
    shortTag: "Storytelling",
    name: "Full 0-Link Story Post (3–5 Real HD Album or Dual Collage)",
    benchmarkLabel: "Holds US readers swiping & reading deeply · Keep blog/ folder empty for 0-Link posts",
  },
  [FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK]: {
    shortTag: "Web Link Post",
    name: "Web Link or Blog Article Post",
    benchmarkLabel: "Compare collages vs albums at equal post age. Verify link placement in Traffic tab.",
  },
  [FB_STRATEGY_CONSTANTS.WEAPON_REEL]: {
    shortTag: "Video / Reel",
    name: "Short Video / Reel Post",
    benchmarkLabel: "Not recommended (0% Reel in 35-Page Skill) — prioritize 4:5 photos & colored status",
  },
};

export function resolveWeaponDisplayMeta(
  code: FacebookWeaponCode,
  lang: "vi" | "en" = "vi",
): { shortTag: string; name: string; benchmarkLabel: string } {
  const base = WEAPON_META_MAP.get(code) ?? WEAPON_CATALOG[0];
  if (lang === "en") {
    return WEAPON_EN_META[base.code] ?? { shortTag: base.shortTag, name: base.name, benchmarkLabel: base.benchmarkLabel };
  }
  return { shortTag: base.shortTag, name: base.name, benchmarkLabel: base.benchmarkLabel };
}

const hasPostBlogOrLink = (post: FacebookPost): boolean =>
  post.metrics.web?.placement ? isLink(post) : isLink(post) || Boolean(
    post.blogBody.trim() ||
      post.blogUrl.trim() ||
      post.blogTitle.trim() ||
      post.blogAssets.length > 0 ||
      /https?:\/\/\S+/i.test(post.comment) ||
      /\[LINK_BLOG/i.test(post.comment),
  );

export function classifyFacebookPostWeapon(post: FacebookPost): FacebookWeaponCode {
  if (post.contentKind === FB_VIA_SCAN.CONTENT_VIDEO || post.assets.some((asset) => asset.mediaType === FB_VIA_SCAN.MEDIA_VIDEO)) {
    return FB_STRATEGY_CONSTANTS.WEAPON_REEL;
  }
  if (hasPostBlogOrLink(post)) {
    return FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK;
  }
  const caption = post.caption.trim();
  const comment = post.comment.trim();
  const notes = post.notes.trim();
  const combinedLower = `${caption}\n${comment}\n${notes}`.toLowerCase();

  // Authoritative AI image tag from post.json routes strictly to AI weapons (W1 or W3).
  if (post.isAiImage === true) {
    if (
      /check\s*in\b|checking\s*in\s*from|fair-weather|fair weather|still riding with|loyal for life/.test(combinedLower) ||
      (/^#[a-z0-9_#\s]+$/i.test(caption) && caption.length <= 80)
    ) {
      return FB_STRATEGY_CONSTANTS.WEAPON_W3;
    }
    return FB_STRATEGY_CONSTANTS.WEAPON_W1;
  }

  const paragraphCount = caption.split(/\r?\n\s*\r?\n/).filter((block) => Boolean(block.trim())).length;

  if (paragraphCount >= 3 || caption.length > 260) {
    return FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK;
  }
  const isNativeTwoClauseQuestionStatus =
    post.assets.length <= 1 &&
    paragraphCount === 1 &&
    caption.length >= 18 &&
    caption.length <= FB_STRATEGY_CONSTANTS.COLORED_STATUS_MAX_CHARS &&
    /\?\s*$/.test(caption) &&
    /#[a-z0-9_]+/i.test(caption);
  if (
    post.assets.length === 0 ||
    /nền màu|colored status|background status|native color|phông nền màu/.test(combinedLower) ||
    isNativeTwoClauseQuestionStatus ||
    (caption.length > 0 && caption.length <= FB_STRATEGY_CONSTANTS.COLORED_STATUS_MAX_CHARS && /only (?:listen to|keep|pick|choose) one\b/i.test(caption))
  ) {
    return FB_STRATEGY_CONSTANTS.WEAPON_W4;
  }
  // Real photo posts (post.isAiImage !== true) never fall into AI_GENERATED W1/W3 buckets, keeping UI tags & analytics 100% consistent.
  if (
    /be honest:|do you still support|breaking|just in|1,000 comments|pick 3|choose 3|a[–-]i\b|grid|check\s*in\b|checking\s*in\s*from/.test(
      combinedLower,
    )
  ) {
    return FB_STRATEGY_CONSTANTS.WEAPON_W5;
  }
  return FB_STRATEGY_CONSTANTS.WEAPON_W2;
}

export function isEffectiveAiImagePost(post: FacebookPost): boolean {
  if (post.contentKind === FB_VIA_SCAN.CONTENT_VIDEO || post.assets.some((asset) => asset.mediaType === FB_VIA_SCAN.MEDIA_VIDEO)) {
    return false;
  }
  return post.isAiImage === true;
}

const round1 = (value: number): number => Math.round(value * 10) / 10;

export interface MetricsScanCandidate {
  folderName: string;
  order: number;
  status?: string;
  postUrl: string;
  postedAt: string | null;
  scheduledAt: string | null;
  metrics: FacebookPostMetrics;
}

const VALID_SCAN_RANGE_SET = new Set<string>(FB_STRATEGY_CONSTANTS.SCAN_RANGE_ORDER);

export const hasTrackedPostMetrics = measured;

const hasTrackedMetrics = (post: FacebookPost): boolean => hasTrackedPostMetrics(post.metrics);

const parseValidTimestampMs = (iso: string | null | undefined): number | null => {
  if (!iso) return null;
  const parsed = new Date(iso).getTime();
  return Number.isFinite(parsed) ? parsed : null;
};

export interface AiPlanFreshnessLabels {
  justNow: string;
  minutesAgo: string;
  hoursAgo: string;
  daysAgo: string;
  minutesShort: string;
  hoursShort: string;
  daysShort: string;
}

export interface AiPlanFreshnessDescriptor {
  isValidTimestamp: boolean;
  isJustNow: boolean;
  isSameDay: boolean;
  isOutdated: boolean;
  clockTime: string;
  compactTimeLabel: string;
  fullDateTime: string;
  relativeFull: string;
  relativeShort: string;
}

export interface FacebookBlogFunnelKpis {
  talkingAboutRatioPct: number;
  avgLinkCtrPct: number;
  linkRetentionPct: number;
  zeroLinkAvgReactions: number;
  linkPostAvgReactions: number;
  measuredLinkPostsCount: number;
  ctrMeasuredPostsCount: number;
}

export function computeBlogFunnelKpis(
  page: Pick<FacebookPage, "followersCount" | "talkingAboutCount">,
  posts: readonly FacebookPost[],
): FacebookBlogFunnelKpis {
  const followers = Math.max(0, Math.round(page.followersCount || 0));
  const talkingAbout = Math.max(0, Math.round(page.talkingAboutCount || 0));
  const talkingAboutRatioPct = followers > 0 && talkingAbout > 0 ? Math.round((talkingAbout / followers) * 100) : 0;

  const tracked = posts.filter(p=>p.status==="posted" && hasTrackedMetrics(p));
  const linkTracked = tracked.filter(isLink);
  const zeroLinkTracked = tracked.filter(p=>linkType(p)==="0-Link");

  const zeroLinkAvgReactions =
    zeroLinkTracked.length > 0
      ? Math.round(zeroLinkTracked.reduce((s, p) => s + p.metrics.reactions, 0) / zeroLinkTracked.length)
      : 0;
  const linkPostAvgReactions =
    linkTracked.length > 0
      ? Math.round(linkTracked.reduce((s, p) => s + p.metrics.reactions, 0) / linkTracked.length)
      : 0;
  const linkRetentionPct =
    zeroLinkAvgReactions > 0 && linkTracked.length > 0
      ? Math.round((linkPostAvgReactions / zeroLinkAvgReactions) * 100)
      : 0;

  const funnel = stats(posts.filter(p=>p.status==="posted" && isLink(p)));
  const avgLinkCtrPct = round1(funnel.ctr??0);
  return {
    talkingAboutRatioPct,
    avgLinkCtrPct,
    linkRetentionPct,
    zeroLinkAvgReactions,
    linkPostAvgReactions,
    measuredLinkPostsCount: linkTracked.length,
    ctrMeasuredPostsCount: funnel.ctrN,
  };
}

const formatRelativeElapsed = (
  elapsedMs: number,
  labels: AiPlanFreshnessLabels,
): { relativeFull: string; relativeShort: string } => {
  const safeMs = Math.max(0, elapsedMs);
  const elapsedMinutes = Math.floor(safeMs / 60_000);
  const elapsedHours = Math.floor(safeMs / 3_600_000);
  const elapsedDays = Math.floor(safeMs / 86_400_000);
  const relativeFull =
    elapsedMinutes < 1
      ? labels.justNow
      : elapsedMinutes < 60
        ? FB_VIA_UI.withCountToken(labels.minutesAgo, elapsedMinutes)
        : elapsedHours < 24
          ? FB_VIA_UI.withCountToken(labels.hoursAgo, elapsedHours)
          : FB_VIA_UI.withCountToken(labels.daysAgo, Math.max(1, elapsedDays));
  const relativeShort =
    elapsedMinutes < 1
      ? labels.justNow
      : elapsedMinutes < 60
        ? FB_VIA_UI.withCountToken(labels.minutesShort, elapsedMinutes)
        : elapsedHours < 24
          ? FB_VIA_UI.withCountToken(labels.hoursShort, elapsedHours)
          : FB_VIA_UI.withCountToken(labels.daysShort, Math.max(1, elapsedDays));
  return { relativeFull, relativeShort };
};

export interface PostPublishedTimeDescriptor {
  hasTimestamp: boolean;
  isPosted: boolean;
  isFromLiveFb: boolean;
  isPast: boolean;
  shortTimeDate: string;
  fullDateTime: string;
  relativeFull: string;
  relativeShort: string;
}

export function describePostPublishedTime(
  post: Pick<FacebookPost, "status" | "postedAt" | "scheduledAt" | "metrics">,
  options: { labels: AiPlanFreshnessLabels; nowMs?: number },
): PostPublishedTimeDescriptor {
  const nowMs = options.nowMs ?? Date.now();
  const isPosted = post.status === FB_VIA_UI.STATUS_POSTED;
  const fbPubIso = post.metrics?.insights?.fbPublishedAt || null;
  const fbPubMs = parseValidTimestampMs(fbPubIso);
  const postedMs = parseValidTimestampMs(post.postedAt);
  const scheduledMs = parseValidTimestampMs(post.scheduledAt);
  const targetMs = isPosted ? fbPubMs ?? postedMs ?? scheduledMs : scheduledMs ?? postedMs;

  if (targetMs === null) {
    return {
      hasTimestamp: false,
      isPosted,
      isFromLiveFb: false,
      isPast: false,
      shortTimeDate: FB_VIA_UI.DASH,
      fullDateTime: FB_VIA_UI.DASH,
      relativeFull: "",
      relativeShort: "",
    };
  }

  const dt = new Date(targetMs);
  const hh = FB_VIA_UI.pad2(dt.getHours());
  const mm = FB_VIA_UI.pad2(dt.getMinutes());
  const dd = FB_VIA_UI.pad2(dt.getDate());
  const mo = FB_VIA_UI.pad2(dt.getMonth() + 1);
  const shortTimeDate = `${hh}:${mm} · ${dd}/${mo}`;
  const fullDateTime = `${hh}:${mm} · ${dd}/${mo}/${dt.getFullYear()}`;
  const isPast = targetMs <= nowMs + 60_000;
  const { relativeFull, relativeShort } = isPast
    ? formatRelativeElapsed(nowMs - targetMs, options.labels)
    : { relativeFull: "", relativeShort: "" };

  return {
    hasTimestamp: true,
    isPosted,
    isFromLiveFb: isPosted && fbPubMs !== null,
    isPast,
    shortTimeDate,
    fullDateTime,
    relativeFull,
    relativeShort,
  };
}

export function describeMetricsScannedAgo(
  fetchedAt: string | null | undefined,
  options: { labels: AiPlanFreshnessLabels; nowMs?: number },
): { hasScanned: boolean; fullDateTime: string; relativeFull: string; relativeShort: string } {
  const scannedMs = parseValidTimestampMs(fetchedAt);
  if (scannedMs === null) {
    return { hasScanned: false, fullDateTime: FB_VIA_UI.DASH, relativeFull: "", relativeShort: "" };
  }
  const nowMs = options.nowMs ?? Date.now();
  const dt = new Date(scannedMs);
  const fullDateTime = `${FB_VIA_UI.pad2(dt.getHours())}:${FB_VIA_UI.pad2(dt.getMinutes())} · ${FB_VIA_UI.pad2(dt.getDate())}/${FB_VIA_UI.pad2(dt.getMonth() + 1)}/${dt.getFullYear()}`;
  const { relativeFull, relativeShort } = formatRelativeElapsed(nowMs - scannedMs, options.labels);
  return { hasScanned: true, fullDateTime, relativeFull, relativeShort };
}

export function shouldDefaultRescanBeforeAi(
  post: Pick<FacebookPost, "postUrl" | "metrics">,
  nowMs = Date.now(),
): boolean {
  if (!post.postUrl.trim()) return false;
  const scannedMs = parseValidTimestampMs(post.metrics?.fetchedAt);
  if (scannedMs === null) return true;
  if (!hasTrackedPostMetrics(post.metrics)) return true;
  const ageMs = nowMs - scannedMs;
  const hasFanComments = Boolean(post.metrics?.insights?.sampleComments?.length);
  return ageMs > 15 * 60_000 || (!hasFanComments && post.metrics.comments > 0);
}

export function injectUrlIntoHijackComment(
  commentTemplate: string,
  customUrl: string,
  fallbackUrl = "https://feji.in/<slug>",
): string {
  const explicitUrl = (customUrl || "").trim();
  if (explicitUrl) return explicitUrl;
  const templateUrlHit = /https?:\/\/[^\s"'<>[\]]+/i.exec(commentTemplate || "")?.[0]?.replace(/[.,;:!?)]+$/, "") || "";
  if (templateUrlHit && !templateUrlHit.includes("<slug>")) return templateUrlHit;
  return (fallbackUrl || "https://feji.in/<slug>").trim();
}

export function describeAiPlanFreshness(options: {
  generatedAt: string | null | undefined;
  basedOnTrackedPosts: number;
  trackedPostsCount: number;
  posts: ReadonlyArray<{ metrics?: { fetchedAt?: string | null } }>;
  followersFetchedAt?: string | null;
  labels: AiPlanFreshnessLabels;
  nowMs?: number;
}): AiPlanFreshnessDescriptor {
  const { generatedAt, basedOnTrackedPosts, trackedPostsCount, posts, followersFetchedAt, labels } = options;
  const nowMs = options.nowMs ?? Date.now();
  const generatedMs = parseValidTimestampMs(generatedAt);

  if (generatedMs === null) {
    return {
      isValidTimestamp: false,
      isJustNow: false,
      isSameDay: false,
      isOutdated: trackedPostsCount > basedOnTrackedPosts,
      clockTime: FB_VIA_UI.DASH,
      compactTimeLabel: FB_VIA_UI.DASH,
      fullDateTime: FB_VIA_UI.DASH,
      relativeFull: FB_VIA_UI.DASH,
      relativeShort: FB_VIA_UI.DASH,
    };
  }

  const genDate = new Date(generatedMs);
  const nowDate = new Date(nowMs);
  const isSameDay =
    genDate.getFullYear() === nowDate.getFullYear() &&
    genDate.getMonth() === nowDate.getMonth() &&
    genDate.getDate() === nowDate.getDate();

  const hh = FB_VIA_UI.pad2(genDate.getHours());
  const mm = FB_VIA_UI.pad2(genDate.getMinutes());
  const dd = FB_VIA_UI.pad2(genDate.getDate());
  const mo = FB_VIA_UI.pad2(genDate.getMonth() + 1);
  const clockTime = `${hh}:${mm}`;
  const compactTimeLabel = isSameDay ? clockTime : `${hh}:${mm} - ${dd}/${mo}`;
  const fullDateTime = `${hh}:${mm} · ${dd}/${mo}/${genDate.getFullYear()}`;

  const elapsedMs = Math.max(0, nowMs - generatedMs);
  const elapsedMinutes = Math.floor(elapsedMs / 60_000);
  const elapsedHours = Math.floor(elapsedMs / 3_600_000);
  const elapsedDays = Math.floor(elapsedMs / 86_400_000);
  const isJustNow = elapsedMs < 90_000;

  const relativeFull =
    elapsedMinutes < 1
      ? labels.justNow
      : elapsedMinutes < 60
        ? FB_VIA_UI.withCountToken(labels.minutesAgo, elapsedMinutes)
        : elapsedHours < 24
          ? FB_VIA_UI.withCountToken(labels.hoursAgo, elapsedHours)
          : FB_VIA_UI.withCountToken(labels.daysAgo, Math.max(1, elapsedDays));

  const relativeShort =
    elapsedMinutes < 1
      ? labels.justNow
      : elapsedMinutes < 60
        ? FB_VIA_UI.withCountToken(labels.minutesShort, elapsedMinutes)
        : elapsedHours < 24
          ? FB_VIA_UI.withCountToken(labels.hoursShort, elapsedHours)
          : FB_VIA_UI.withCountToken(labels.daysShort, Math.max(1, elapsedDays));

  const latestPostScanMs = posts.reduce(
    (max, item) => Math.max(max, parseValidTimestampMs(item.metrics?.fetchedAt) ?? 0),
    0,
  );
  const latestScanMs = Math.max(latestPostScanMs, parseValidTimestampMs(followersFetchedAt) ?? 0);
  const isOutdated = latestScanMs > generatedMs + 2000 || trackedPostsCount > basedOnTrackedPosts;

  return {
    isValidTimestamp: true,
    isJustNow,
    isSameDay,
    isOutdated,
    clockTime,
    compactTimeLabel,
    fullDateTime,
    relativeFull,
    relativeShort,
  };
}

export const normalizeMetricsScanRange = (
  rawRange?: string | null,
  fallback: FacebookMetricsScanRange = FB_STRATEGY_CONSTANTS.SCAN_RANGE_ALL,
): FacebookMetricsScanRange =>
  rawRange && VALID_SCAN_RANGE_SET.has(rawRange) ? (rawRange as FacebookMetricsScanRange) : fallback;

function filterCandidatesWithinPeriod<T extends MetricsScanCandidate>(
  pool: readonly T[],
  rawRange: FacebookMetricsScanRange,
  options?: { onlyUnscanned?: boolean; referenceNowMs?: number },
): T[] {
  if (pool.length === 0) return [];
  const range = normalizeMetricsScanRange(rawRange, FB_STRATEGY_CONSTANTS.SCAN_RANGE_ALL);
  const onlyUnscanned = options?.onlyUnscanned === true;
  const referenceNowMs = options?.referenceNowMs ?? Date.now();
  const days = FB_STRATEGY_CONSTANTS.SCAN_RANGE_DAYS_MAP[range];
  const maxPoolOrder = pool.reduce((max, item) => Math.max(max, item.order || 0), 0);
  const cutoffStartMs = referenceNowMs-days*86400000;
  const minFallbackOrder = days > 0 ? Math.max(1, maxPoolOrder - days * FB_STRATEGY_CONSTANTS.POSTS_PER_DAY_SKILL + 1) : 0;

  return pool
    .filter((item) => {
      if (onlyUnscanned && (!scanKey(item.postUrl || "") || hasTrackedPostMetrics(item.metrics))) return false;
      if (days <= 0) return true;
      const effectiveMs = parseValidTimestampMs(item.metrics.insights?.fbPublishedAt ?? null) ?? parseValidTimestampMs(item.postedAt) ?? parseValidTimestampMs(item.scheduledAt);
      if (effectiveMs !== null) {
        return effectiveMs > cutoffStartMs && effectiveMs <= referenceNowMs;
      }
      return item.order >= minFallbackOrder;
    })
    .sort((a, b) => b.order - a.order);
}

export function filterPostsByMetricsScanRange<T extends MetricsScanCandidate>(
  items: readonly T[],
  rawRange: FacebookMetricsScanRange,
  options?: { onlyUnscanned?: boolean; referenceNowMs?: number },
): T[] {
  const linkedItems = items.filter((item) => Boolean(scanKey(item.postUrl || "")));
  return filterCandidatesWithinPeriod(linkedItems, rawRange, options);
}

export function filterPeriodPostsForScanModal<T extends MetricsScanCandidate>(
  items: readonly T[],
  rawRange: FacebookMetricsScanRange,
  options?: { onlyUnscanned?: boolean; referenceNowMs?: number },
): T[] {
  const eligible = items.filter((item) => item.status === FB_VIA_UI.STATUS_POSTED || Boolean(item.postUrl && item.postUrl.trim()));
  return filterCandidatesWithinPeriod(eligible, rawRange, options);
}

export function resolveDefaultMetricsScanRange<T extends MetricsScanCandidate>(
  items: readonly T[],
  referenceNowMs?: number,
): FacebookMetricsScanRange {
  const hasExplicitStatus = items.some((item) => typeof item.status === "string");
  const found = FB_STRATEGY_CONSTANTS.SCAN_MODAL_RANGE_ORDER.find((range) =>
    hasExplicitStatus
      ? filterPeriodPostsForScanModal(items, range, { referenceNowMs }).length > 0
      : filterPostsByMetricsScanRange(items, range, { referenceNowMs }).length > 0,
  );
  return found ?? FB_STRATEGY_CONSTANTS.SCAN_RANGE_7D;
}

const extractLocalDayKey = (iso: string | null): string => {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  return FB_VIA_UI.dateKey(parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate());
};

export function analyzeFacebookPageStrategy(
  page: FacebookPage,
  posts: readonly FacebookPost[],
  referenceNowMs?: number,
  lang: "vi" | "en" = "vi",
  options: PageAnalysisOptions = {},
  previous?: PageDevelopment,
): FacebookPageStrategyReport {
  const isEn = lang === "en";
  const postPrefix = isEn ? "Post" : "Bài";
  posts = posts.filter(p => belongsToPage(page, p));
  const audience = pageAudience(page, posts, referenceNowMs);
  const baseline = decision(posts, referenceNowMs, lang);
  const development = developmentSchedule(posts, options, previous, referenceNowMs, isEn, baseline);
  if (development.day != null && development.day < 1) throw new Error("Ngày đăng trước ngày bắt đầu. Hãy chọn ngày khác hoặc bắt đầu lại chu kỳ.");
  const mix = development.mix;
  const policy = mix ? {...baseline, count:mix.total, quota:mix.links, reason:development.summary + " " + (options.mix ? "Lịch tự chọn gồm " : "Lịch đề xuất gồm ") + mix.engagement+" bài tương tác, "+mix.links+" bài link và "+(mix.total-mix.engagement-mix.links)+" bài thường."} : baseline;
  const sortedPosts = [...posts].sort((a, b) => a.order - b.order);
  const subjectLabel = (page.niche || page.category || page.name || page.folderName).trim();
  const followersCount = Math.max(0, Math.round(page.followersCount || 0));

  const postWeaponsByFolder: Record<string, { code: FacebookWeaponCode; shortTag: string; name: string }> = {};
  const postsByWeapon = new Map<FacebookWeaponCode, FacebookPost[]>();

  sortedPosts.forEach((post) => {
    const code = classifyFacebookPostWeapon(post);
    const displayMeta = resolveWeaponDisplayMeta(code, lang);
    postWeaponsByFolder[post.folderName] = { code, shortTag: displayMeta.shortTag, name: displayMeta.name };
    const bucket = postsByWeapon.get(code) ?? [];
    bucket.push(post);
    postsByWeapon.set(code, bucket);
  });

  const postedPosts = sortedPosts.filter((post) => post.status === FB_VIA_UI.STATUS_POSTED);
  const unpostedPosts = sortedPosts.filter((post) => post.status !== FB_VIA_UI.STATUS_POSTED);
  const trackedPosts = postedPosts.filter(hasTrackedMetrics);
  const untrackedPostedCount = postedPosts.filter((post) => scanKey(post.postUrl) && !hasTrackedMetrics(post)).length;
  const linkedUrlPostsCount = sortedPosts.filter((post) => Boolean(scanKey(post.postUrl))).length;

  const totals = trackedPosts.reduce(
    (acc, post) => ({
      reach: acc.reach + post.metrics.reach,
      reactions: acc.reactions + post.metrics.reactions,
      comments: acc.comments + post.metrics.comments,
      shares: acc.shares + post.metrics.shares,
      linkClicks: acc.linkClicks + post.metrics.linkClicks,
      maxReactions: Math.max(acc.maxReactions, post.metrics.reactions),
    }),
    { reach: 0, reactions: 0, comments: 0, shares: 0, linkClicks: 0, maxReactions: 0 },
  );

  const reached = trackedPosts.filter(p=>p.metrics.reach>0);
  const trackedCount = trackedPosts.length;
  const avgReactions = trackedCount > 0 ? Math.round(totals.reactions / trackedCount) : 0;
  const avgReach = reached.length > 0 ? Math.round(totals.reach / reached.length) : 0;
  const avgComments = trackedCount > 0 ? Math.round(totals.comments / trackedCount) : 0;
  const avgShares = trackedCount > 0 ? Math.round(totals.shares / trackedCount) : 0;
  const totalEngagements = reached.reduce((sum,p)=>sum+p.metrics.reactions+p.metrics.comments+p.metrics.shares,0);
  const engagementRatePct = totals.reach > 0 ? round1((totalEngagements / totals.reach) * 100) : 0;
  const commentsPer1kReach = totals.reach > 0 ? round1((reached.reduce((sum,p)=>sum+p.metrics.comments,0) / totals.reach) * 1000) : 0;
  const sharesPer1kReach = totals.reach > 0 ? round1((reached.reduce((sum,p)=>sum+p.metrics.shares,0) / totals.reach) * 1000) : 0;

  const refNow = referenceNowMs ?? Date.now();
  const refDate = new Date(refNow);
  const cutoff7dStartMs = new Date(
    refDate.getFullYear(),
    refDate.getMonth(),
    refDate.getDate() - (FB_STRATEGY_CONSTANTS.BREAKOUT_ROLLING_DAYS - 1),
    0,
    0,
    0,
    0,
  ).getTime();
  const maxTrackedOrder = trackedPosts.reduce((max, item) => Math.max(max, item.order || 0), 0);
  const minRolling7dOrder = Math.max(
    1,
    maxTrackedOrder - FB_STRATEGY_CONSTANTS.BREAKOUT_ROLLING_DAYS * FB_STRATEGY_CONSTANTS.POSTS_PER_DAY_SKILL + 1,
  );
  const isPostWithinRolling7d = (post: FacebookPost): boolean => {
    const effectiveMs = parseValidTimestampMs(post.postedAt) ?? parseValidTimestampMs(post.scheduledAt);
    return effectiveMs !== null ? effectiveMs >= cutoff7dStartMs : post.order >= minRolling7dOrder;
  };

  const allTimeBreakoutPostsCount = trackedPosts.filter(
    (post) => post.metrics.reactions >= FB_STRATEGY_CONSTANTS.BREAKOUT_REACTION_MIN,
  ).length;
  const breakoutPostsCount = trackedPosts.filter(
    (post) => post.metrics.reactions >= FB_STRATEGY_CONSTANTS.BREAKOUT_REACTION_MIN && isPostWithinRolling7d(post),
  ).length;
  const strongBreakoutCount = trackedPosts.filter(
    (post) => post.metrics.reactions >= FB_STRATEGY_CONSTANTS.BREAKOUT_HIGH_REACTION && isPostWithinRolling7d(post),
  ).length;
  const breakoutTargetPosts = FB_STRATEGY_CONSTANTS.BREAKOUT_POSTS_IDEAL;
  const breakoutProgressPct = Math.min(100, Math.round((breakoutPostsCount / breakoutTargetPosts) * 100));

  const hasEverOpenedLinkOrReachedStage2 =
    allTimeBreakoutPostsCount >= FB_STRATEGY_CONSTANTS.BREAKOUT_POSTS_REQUIRED ||
    postedPosts.some((post) => classifyFacebookPostWeapon(post) === FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK);

  const trackedByDayMap = new Map<string, FacebookPost[]>();
  trackedPosts.forEach((post) => {
    const dayKey = extractLocalDayKey(post.postedAt || post.scheduledAt);
    if (!dayKey) return;
    const list = trackedByDayMap.get(dayKey) ?? [];
    list.push(post);
    trackedByDayMap.set(dayKey, list);
  });
  const sortedTrackedDays = Array.from(trackedByDayMap.keys()).sort();
  const lastTwoDayKeys = sortedTrackedDays.slice(-FB_STRATEGY_CONSTANTS.STALL_CONSECUTIVE_DAYS);
  const postsInLastTwoDays = lastTwoDayKeys.flatMap((key) => trackedByDayMap.get(key) ?? []);
  const isReachStalledCooldown =
    !policy.quota && hasEverOpenedLinkOrReachedStage2 &&
    lastTwoDayKeys.length >= FB_STRATEGY_CONSTANTS.STALL_CONSECUTIVE_DAYS &&
    postsInLastTwoDays.length >= FB_STRATEGY_CONSTANTS.STALL_MIN_POSTS &&
    postsInLastTwoDays.every((post) => post.metrics.reactions < FB_STRATEGY_CONSTANTS.STALL_REACTION_MAX);

  const linkReadiness: FacebookLinkReadinessState = policy.quota ? FB_STRATEGY_CONSTANTS.READINESS_READY : breakoutPostsCount ? FB_STRATEGY_CONSTANTS.READINESS_WARMING : FB_STRATEGY_CONSTANTS.READINESS_LOCKED;
  const linkReadinessSummary = policy.reason;
  const whenToOpenLinkAdvice = isEn
    ? `Test ${policy.quota}/${policy.count} link post(s). ${policy.reason}`
    : "Thử "+policy.quota+"/"+policy.count+" bài có link. "+policy.reason;
  const weaponRows: FacebookWeaponPerformanceRow[] = WEAPON_CATALOG.map((meta) => {
    const displayMeta = resolveWeaponDisplayMeta(meta.code, lang);
    const bucket = (postsByWeapon.get(meta.code) ?? []).filter(p=>p.status==="posted");
    const trackedBucket = bucket.filter(hasTrackedMetrics);
    const sumReact = trackedBucket.reduce((sum, item) => sum + item.metrics.reactions, 0);
    const maxReact = trackedBucket.reduce((max, item) => Math.max(max, item.metrics.reactions), 0);
    const sumCmt = trackedBucket.reduce((sum, item) => sum + item.metrics.comments, 0);
    const sumShare = trackedBucket.reduce((sum, item) => sum + item.metrics.shares, 0);
    const sumReach = trackedBucket.reduce((sum, item) => sum + item.metrics.reach, 0);
    const er = sumReach > 0 ? round1(((sumReact + sumCmt + sumShare) / sumReach) * 100) : 0;
    return {
      code: meta.code,
      shortTag: displayMeta.shortTag,
      name: displayMeta.name,
      benchmarkLabel: displayMeta.benchmarkLabel,
      isEngagementWeapon: meta.isEngagementWeapon,
      totalPosts: bucket.length,
      trackedPosts: trackedBucket.length,
      avgReactions: trackedBucket.length > 0 ? Math.round(sumReact / trackedBucket.length) : 0,
      maxReactions: maxReact,
      avgComments: trackedBucket.length > 0 ? Math.round(sumCmt / trackedBucket.length) : 0,
      avgShares: trackedBucket.length > 0 ? Math.round(sumShare / trackedBucket.length) : 0,
      engagementRatePct: er,
    };
  }).sort((a, b) => b.avgReactions - a.avgReactions || b.totalPosts - a.totalPosts);

  const auditFindings: FacebookStrategyAuditFinding[] = [];

  if (isReachStalledCooldown) {
    auditFindings.push({
      id: "reach-stalled-cooldown",
      severity: "critical",
      title: isEn
        ? "Engagement stalled below 100 reactions/post over the last 2 days — Pause Web links for 1–2 days"
        : "Tương tác 2 ngày gần nhất đang chững dưới 100 thích/bài — Nên tạm ngắt Link 1–2 ngày",
      detail: isEn
        ? "No definitive distribution verdict yet. Inspect Reach and compare posts at equal post age."
        : "Chưa có bằng chứng về phân phối. Kiểm tra Reach và so sánh các bài ở cùng tuổi.",
    });
  }

  const draftLinkPosts = unpostedPosts.filter((post) => classifyFacebookPostWeapon(post) === FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK);
  if (linkReadiness !== FB_STRATEGY_CONSTANTS.READINESS_READY && draftLinkPosts.length > 0) {
    const codes = draftLinkPosts.map((post) => `${postPrefix} ${String(post.order).padStart(3, "0")}`).join(", ");
    auditFindings.push({
      id: "premature-link",
      severity: "critical",
      title: isReachStalledCooldown
        ? isEn
          ? `${draftLinkPosts.length} queued post(s) carry Web links (${codes}) during a Reach recovery cooldown`
          : `Đang có ${draftLinkPosts.length} bài chờ đăng gắn link Web (${codes}) trong lúc cần ngắt link hồi Reach`
        : isEn
          ? `${draftLinkPosts.length} queued post(s) carry Web links slightly too early (${codes})`
          : `Có ${draftLinkPosts.length} bài chờ đăng đang gắn link Web hơi sớm (${codes})`,
      detail: isReachStalledCooldown
        ? isEn
          ? "Try lowering the link ratio and compare 24-hour outcomes."
          : "Thử giảm tỷ lệ link rồi đối chiếu kết quả sau 24 giờ."
        : isEn
          ? "Page has not yet accumulated 2 posts ≥ 500 reactions in the last 3–7 days. Verify metrics before raising link quota."
          : "Page chưa tích lũy đủ 2 bài đạt ≥ 500 thích trong 3–7 ngày gần nhất. Kiểm tra dữ liệu trước khi tăng tỷ lệ link.",
    });
  }

  const trackedBlogLinkPosts = trackedPosts.filter(isLink);
  const blogLinkAvgReactions =
    trackedBlogLinkPosts.length > 0
      ? Math.round(trackedBlogLinkPosts.reduce((s, p) => s + p.metrics.reactions, 0) / trackedBlogLinkPosts.length)
      : 0;
  const linkPostsByDay = new Map<string, number[]>();
  sortedPosts
    .filter((post) => classifyFacebookPostWeapon(post) === FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK)
    .forEach((post) => {
      const dayKey = extractLocalDayKey(post.scheduledAt || post.postedAt);
      if (!dayKey) return;
      const list = linkPostsByDay.get(dayKey) ?? [];
      list.push(post.order);
      linkPostsByDay.set(dayKey, list);
    });
  if (
    linkReadiness === FB_STRATEGY_CONSTANTS.READINESS_READY &&
    breakoutPostsCount < FB_STRATEGY_CONSTANTS.BREAKOUT_POSTS_IDEAL &&
    avgReactions < 450 &&
    trackedBlogLinkPosts.length > 0 &&
    blogLinkAvgReactions < 120
  ) {
    Array.from(linkPostsByDay.entries()).forEach(([dayKey, orders]) => {
      if (orders.length > policy.quota) {
        const dayCodes = orders.map((n) => `${postPrefix} ${String(n).padStart(3, "0")}`).join(", ");
        auditFindings.push({
          id: `heavy-link-low-momentum-${dayKey}`,
          severity: "warn",
          title: isEn
            ? `Date ${dayKey} has ${orders.length} Web link posts (${dayCodes}) while link engagement is soft (avg ${blogLinkAvgReactions} reactions)`
            : `Ngày ${dayKey} có ${orders.length} bài gắn link Web (${dayCodes}) khi bài Link còn yếu (TB ${blogLinkAvgReactions} thích)`,
          detail: isEn
            ? "Compare clicks, Reach, and 24-hour revenue before raising link frequency."
            : "So sánh click, Reach và doanh thu sau 24 giờ trước khi tăng tỷ lệ link.",
        });
      }
    });
  }

  const reelPosts = sortedPosts.filter((post) => classifyFacebookPostWeapon(post) === FB_STRATEGY_CONSTANTS.WEAPON_REEL);
  if (reelPosts.length > 0) {
    auditFindings.push({
      id: "legacy-reel",
      severity: "warn",
      title: isEn
        ? `Page contains ${reelPosts.length} Video / Reel post(s)`
        : `Trong Page có ${reelPosts.length} bài dạng Video / Reel`,
      detail: isEn
        ? "Compare Reel clicks and web sessions against photo formats before adjusting mix."
        : "Đối chiếu click và phiên web của Reel với các định dạng khác trước khi điều chỉnh.",
    });
  }

  const engagementSequence = sortedPosts
    .map((post) => ({ order: post.order, code: classifyFacebookPostWeapon(post) }))
    .filter((item) => WEAPON_META_MAP.get(item.code)?.isEngagementWeapon);
  const repeatedPairs: string[] = [];
  for (let idx = 1; idx < engagementSequence.length; idx++) {
    if (engagementSequence[idx].code === engagementSequence[idx - 1].code) {
      const tag = resolveWeaponDisplayMeta(engagementSequence[idx].code, lang).shortTag;
      repeatedPairs.push(`${String(engagementSequence[idx - 1].order).padStart(3, "0")} & ${String(engagementSequence[idx].order).padStart(3, "0")} (${tag})`);
    }
  }
  if (repeatedPairs.length > 0) {
    auditFindings.push({
      id: "consecutive-weapon-repeat",
      severity: "warn",
      title: isEn
        ? `Adjacent posts repeat the same format: ${repeatedPairs.slice(-2).join(", ")}`
        : `Một số bài sát nhau đang lặp cùng kiểu bài: ${repeatedPairs.slice(-2).join(", ")}`,
      detail: isEn
        ? "Back-to-back posts should vary visual layouts to prevent audience fatigue. Tomorrow's plan automatically rotates formats."
        : "Hai bài liên tiếp không nên dùng giống hệt một kiểu ảnh để người xem không bị nhàm. Kế hoạch ngày tới đã tự động đổi kiểu bài khác cho bạn.",
    });
  }

  if (unpostedPosts.length >= FB_STRATEGY_CONSTANTS.BATCH_FUTURE_WARN_COUNT) {
    auditFindings.push({
      id: "batching-ahead-warn",
      severity: "warn",
      title: isEn
        ? `${unpostedPosts.length} unposted drafts queued ahead (exceeds 3 posts/day rolling cadence)`
        : `Đang soạn sẵn ${unpostedPosts.length} bài chưa đăng (nhiều hơn mức 3 bài/ngày)`,
      detail: isEn
        ? "Produce rolling daily batches (3 posts for the next day) based on prior-day engagement so you can react to timely stories."
        : "Nên làm cuốn chiếu từng ngày (mỗi lần 3 bài cho ngày kế tiếp) dựa trên kết quả tương tác của ngày hôm trước để dễ bắt tin mới.",
    });
  }

  if (untrackedPostedCount > 0) {
    auditFindings.push({
      id: "untracked-posted-posts",
      severity: "warn",
      title: isEn
        ? `${untrackedPostedCount} Posted item(s) still missing engagement metrics`
        : `Còn ${untrackedPostedCount} bài Đã đăng chưa lấy số liệu tương tác`,
      detail: isEn
        ? "Paste live Facebook URLs in the 'Links & Metrics' tab so the engine can accurately rank winning formats for this Page."
        : "Bạn chỉ cần dán link bài Facebook đã đăng ở mục '2. Dán link & Lấy số liệu' để hệ thống tính chính xác kiểu bài nào hợp với Page nhất.",
    });
  }

  const isLinkReady = linkReadiness === FB_STRATEGY_CONSTANTS.READINESS_READY;
  const latestShortLinkMatch = sortedPosts
    .map((p) => p.blogUrl.trim() || (/https?:\/\/\S+/i.exec(p.comment)?.[0] ?? ""))
    .find((u) => /feji\.in/i.test(u));
  const linkDomainHint = latestShortLinkMatch
    ? `${latestShortLinkMatch.replace(/\/[^/]*$/, "")}/...`
    : page.websiteUrl
      ? `${page.websiteUrl.replace(/\/+$/, "")}/...`
      : "https://feji.in/...";

  const linkBaitPosts = sortedPosts.filter((post) => CAPTION_LINK_BAIT_REGEX.test(post.caption));
  if (linkBaitPosts.length > 0) {
    const codes = linkBaitPosts.slice(-3).map((p) => `${postPrefix} ${String(p.order).padStart(3, "0")}`).join(", ");
    auditFindings.push({
      id: "caption-link-bait",
      severity: "warn",
      title: isEn ? `Review read-more callouts in captions (${codes})` : `Kiểm tra lời kêu gọi đọc thêm (${codes})`,
      detail: isEn
        ? "Focus on stating clear editorial value. Measure clicks and Reach before drawing conclusions."
        : "Ưu tiên nêu giá trị của phần đọc thêm. Đo click và Reach trước khi kết luận.",
    });
  }

  const metaDemotionPosts = sortedPosts.filter((post) => META_DEMOTION_PHRASE_REGEX.test(post.caption.normalize("NFKD")));
  if (metaDemotionPosts.length > 0) {
    const codes = metaDemotionPosts.slice(-3).map((p) => `${postPrefix} ${String(p.order).padStart(3, "0")}`).join(", ");
    auditFindings.push({
      id: "meta-distribution-demotion-phrase",
      severity: "warn",
      title: isEn
        ? `Detected sensational / AI cliché phrasing prone to Meta distribution demotion (${codes})`
        : `Phát hiện cụm chữ giật gân / văn mẫu AI dễ bị Meta giảm phân phối (${codes})`,
      detail: isEn
        ? "Check for withheld facts or exaggerated claims. Distribution impact should be verified via Reach."
        : "Kiểm tra thông tin bị giấu hoặc phóng đại. Chưa thể kết luận tác động tới phân phối.",
    });
  }

  const albumsByDay = new Map<string, number[]>();
  sortedPosts
    .filter((post) => post.assets.filter((a) => a.mediaType === FB_VIA_SCAN.MEDIA_IMAGE).length >= 3)
    .forEach((post) => {
      const dayKey = extractLocalDayKey(post.scheduledAt || post.postedAt);
      if (!dayKey) return;
      const list = albumsByDay.get(dayKey) ?? [];
      list.push(post.order);
      albumsByDay.set(dayKey, list);
    });
  const overcrowdedAlbumDays = Array.from(albumsByDay.entries()).filter(([, orders]) => orders.length >= 2);
  if (overcrowdedAlbumDays.length > 0) {
    const [latestAlbumDay, albumOrders] = overcrowdedAlbumDays[overcrowdedAlbumDays.length - 1];
    const dayCodes = albumOrders.map((n) => `${postPrefix} ${String(n).padStart(3, "0")}`).join(", ");
    auditFindings.push({
      id: "multiple-albums-same-day",
      severity: "warn",
      title: isEn
        ? `Date ${latestAlbumDay} uses ${albumOrders.length} multi-photo Album posts (${dayCodes})`
        : `Ngày ${latestAlbumDay} đang dùng ${albumOrders.length} bài Album nhiều ảnh (${dayCodes})`,
      detail: isEn
        ? "Cap multi-photo albums (3–5 separate files) at 1 per day — ideally reserved for Web Link posts — and use single-image layouts or colored status for remaining slots."
        : "Mỗi ngày chỉ nên dùng tối đa 1 bài Album 3–5 ảnh rời (ưu tiên cho Bài Post gắn Link), còn 2 bài kia dùng 1 ảnh đơn hoặc Status nền màu để tường Page tương phản đẹp và thao tác đăng nhanh.",
    });
  }

  const accidentalLinkCards = trackedPosts.filter((post) => post.metrics.insights?.fbAttachmentType === "link_card");
  if (accidentalLinkCards.length > 0) {
    const codes = accidentalLinkCards.map((p) => `${postPrefix} ${String(p.order).padStart(3, "0")}`).join(", ");
    auditFindings.push({
      id: "accidental-link-card",
      severity: "critical",
      title: isEn
        ? `Detected ${accidentalLinkCards.length} Facebook post(s) published as direct Link Cards (${codes})`
        : `Phát hiện ${accidentalLinkCards.length} bài đăng trên Facebook ở dạng Link Card trực tiếp (${codes})`,
      detail: isEn
        ? "Compare performance against comment-link posts of similar topic and post age."
        : "Đối chiếu với bài có link ở bình luận cùng chủ đề và tuổi bài.",
    });
  }

  const aiOnLinkPosts = sortedPosts.filter(
    (post) => post.isAiImage === true && classifyFacebookPostWeapon(post) === FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK,
  );
  if (aiOnLinkPosts.length > 0) {
    const codes = aiOnLinkPosts.map((p) => `${postPrefix} ${String(p.order).padStart(3, "0")}`).join(", ");
    auditFindings.push({
      id: "ai-image-on-link-post",
      severity: "warn",
      title: isEn
        ? `Detected Web Link post(s) using AI-generated imagery (${codes})`
        : `Phát hiện bài gắn Link Web đang dùng Ảnh AI (${codes})`,
      detail: isEn
        ? "Label AI illustrations clearly, verify factual accuracy, and compare CTR against real archival photography."
        : "Ghi nhãn ảnh minh họa AI, kiểm tra nguồn và so sánh với ảnh tư liệu.",
    });
  }

  const recentWindowForAiAudit = sortedPosts.slice(-FB_STRATEGY_CONSTANTS.AI_OVERUSE_WINDOW_POSTS);
  const recentAiGeneratedPosts = recentWindowForAiAudit.filter((post) => isEffectiveAiImagePost(post));
  if (isLinkReady && recentAiGeneratedPosts.length >= FB_STRATEGY_CONSTANTS.AI_OVERUSE_MIN_COUNT) {
    auditFindings.push({
      id: "ai-image-overuse-link-stage",
      severity: "warn",
      title: isEn
        ? `${recentAiGeneratedPosts.length}/${recentWindowForAiAudit.length} recent posts use AI images while Blog Links are active`
        : `Đang dùng ${recentAiGeneratedPosts.length}/${recentWindowForAiAudit.length} bài gần đây là Ảnh AI khi Page đã mở Link Blog`,
      detail: isEn
        ? "Compare AI images vs real archival photos using clicks and impressions per post."
        : "So sánh ảnh AI và ảnh tư liệu bằng click và lượt hiển thị cùng bài.",
    });
  }

  const recentWindowForYesAudit = sortedPosts.slice(-FB_STRATEGY_CONSTANTS.REPETITIVE_YES_WINDOW_POSTS);
  const repetitiveYesPosts = recentWindowForYesAudit.filter((post) => hasRepetitiveYesBaitPhrase(post.caption));
  if (repetitiveYesPosts.length >= FB_STRATEGY_CONSTANTS.REPETITIVE_YES_MIN_COUNT) {
    const codes = repetitiveYesPosts.map((p) => `${postPrefix} ${String(p.order).padStart(3, "0")}`).join(", ");
    auditFindings.push({
      id: "repetitive-yes-bait",
      severity: "warn",
      title: isEn
        ? `"HIT A BIG YES / SAY YES" repeated across ${repetitiveYesPosts.length} recent posts (${codes})`
        : `Cụm "HIT A BIG YES / SAY YES" đang lặp dày ở ${repetitiveYesPosts.length} bài gần đây (${codes})`,
      detail: isEn
        ? "Repeating identical YES-bait prompts can trigger Meta Engagement Bait filters and attract low-intent scrollers. Rotate natural open questions ('Be honest — do you still believe...', 'Drop your city...', 'One word for his legacy')."
        : "Lặp nguyên một mẫu câu gõ YES dễ kích hoạt bộ lọc Engagement Bait và gom tệp bấm dạo lười đọc. Hãy xoay vòng sang câu hỏi tự nhiên ('Be honest — do you still believe...', 'Drop your city...', 'One word for his legacy').",
    });
  }

  const hotZeroLinkHijackPosts = trackedPosts.filter(
    (post) =>
      post.status === FB_VIA_UI.STATUS_POSTED &&
      classifyFacebookPostWeapon(post) !== FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK &&
      post.metrics.reactions >= FB_STRATEGY_CONSTANTS.HIJACK_REACTION_MIN &&
      isPostWithinRolling7d(post),
  );
  let topHijackCandidate: FacebookHijackCandidate | null = null;
  if (hotZeroLinkHijackPosts.length > 0) {
    const speed=(p:FacebookPost)=>{
      const h=p.metrics.history||[],last=h.at(-1),before=h.at(-2);
      if(!last||!before||refNow-Date.parse(last.at)>86400000)return 0;
      const dt=Date.parse(last.at)-Date.parse(before.at);
      return dt>0?(last.reactions-before.reactions)*3600000/dt:0;
    };
    const topHijack = [...hotZeroLinkHijackPosts].sort((a,b)=>speed(b)-speed(a)||b.metrics.reactions-a.metrics.reactions)[0];
    const codeLabel = String(topHijack.order).padStart(3, "0");
    const savedHijack = topHijack.linkHijackPlan;
    const verifiedMatchedUrl = savedHijack?.matchedBlog?.blogUrl?.trim() || "";
    const hasVerifiedHijackPlan = Boolean(savedHijack && verifiedMatchedUrl);
    const suggestedComment =
      hasVerifiedHijackPlan && savedHijack
        ? injectUrlIntoHijackComment(savedHijack.matchedCommentTemplateEn, verifiedMatchedUrl, linkDomainHint)
        : "";
    topHijackCandidate = {
      postId: topHijack.id,
      order: topHijack.order,
      codeLabel,
      reactions: topHijack.metrics.reactions,
      comments: topHijack.metrics.comments,
      postUrl: topHijack.postUrl.trim(),
      hasVerifiedHijackPlan,
      suggestedComment,
    };
    auditFindings.push({
      id: "free-traffic-hijack-opportunity",
      severity: "ok",
      title: isEn
        ? `Organic reader capture opportunity: Post #${codeLabel} (0-Link) reached ${topHijack.metrics.reactions.toLocaleString("en-US")} reactions!`
        : `Cơ hội đón độc giả tự nhiên: Bài #${codeLabel} (0-Link) đạt ${topHijack.metrics.reactions.toLocaleString("en-US")} thích!`,
      detail: isEn
        ? "Check reaction velocity across recent scans — open AI Attach Link to match an existing Web article (or draft a tailored Blog post) and drop a reader comment."
        : "Kiểm tra tốc độ tăng ở hai lần quét gần nhất — nhấn mở AI Gắn Link để đối sánh bài Web tương thích (hoặc tạo đề xuất bài Blog mới sát chủ đề) rồi thả bình luận dẫn độc giả.",
      actionPostId: topHijack.id,
      actionCodeLabel: codeLabel,
      ...(hasVerifiedHijackPlan && suggestedComment ? { actionCopyText: suggestedComment } : {}),
      actionPostUrl: topHijack.postUrl.trim(),
    });
  }

  const duplicateCaptionPairs: string[] = [];
  const seenFingerprints = new Map<string, number>();
  sortedPosts.forEach((post) => {
    const rawKey = (post.blogTitle.trim() || post.caption.split(/\r?\n/)[0] || "")
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 72);
    if (rawKey.length < 24) return;
    const prevOrder = seenFingerprints.get(rawKey);
    if (prevOrder !== undefined) {
      duplicateCaptionPairs.push(`#${String(prevOrder).padStart(3, "0")} & #${String(post.order).padStart(3, "0")}`);
    } else {
      seenFingerprints.set(rawKey, post.order);
    }
  });
  if (duplicateCaptionPairs.length > 0) {
    auditFindings.push({
      id: "duplicate-post-topic",
      severity: "warn",
      title: isEn
        ? `Detected posts sharing near-identical opening lines or titles: ${duplicateCaptionPairs.slice(-3).join(", ")}`
        : `Phát hiện bài viết có dấu hiệu trùng câu mở đầu / tiêu đề: ${duplicateCaptionPairs.slice(-3).join(", ")}`,
      detail: isEn
        ? "Reposting duplicate hooks can trigger Facebook's Originality Penalty. Pivot to a distinct event or story angle."
        : "Đăng trùng nội dung hoặc xào lại cùng một câu mở đầu dễ bị Facebook giảm phân phối (Originality Penalty). Hãy đổi sang sự kiện hoặc góc khai thác khác.",
    });
  }

  if (auditFindings.length === 0) {
    auditFindings.push({
      id: "all-compliant",
      severity: "ok",
      title: isEn ? "No warnings detected in current dataset" : "Chưa phát hiện cảnh báo trong dữ liệu hiện có",
      detail: isEn ? "Continue monitoring 24-hour and 72-hour checkpoints." : "Tiếp tục theo dõi các mốc 24 giờ và 72 giờ.",
    });
  }

  const tested=policy.past.filter(v=>["Golden Storytelling","Hybrid"].includes(v.name)&&v.ctrN>=5&&v.ctr!=null);
  const preferShort=tested.length===2 && (tested.find(v=>v.name==="Hybrid")?.ctr??0)>(tested.find(v=>v.name==="Golden Storytelling")?.ctr??0);
  const clock = referenceNowMs ?? Date.now();
  const targetDate = options.targetDate ?? vnPlanDate(clock,1);
  const times = pageTimes(policy.count,targetDate,clock,posts);
  const order = [[0],[1,0],[1,2,0],[2,3,0,1]][policy.count-1];
  const contextFirst = preferContext(posts,clock) ?? false;
  let engagementIndex = 0;
  const dayIndex = Date.parse(targetDate) / 86400000;
  const nextDaySlots: FacebookNextDaySlotPlan[] = times.map((timeVn,i)=>{
    const isLinkSlot=order.slice(0,policy.quota).includes(i);
    const golden=audience.golden && isLinkSlot && (order.indexOf(i)%2===(preferShort?1:0));
    const alternate = !options.mix && development.mode === "launch" && development.phase < 5 && !policy.quota;
    const engagement = !isLinkSlot && (alternate ? i === (development.day! % 2) : mix ? engagementIndex < mix.engagement : i !== 1);
    const engagementFormat = engagement ? audience.focus + " · " + audience.questions[(dayIndex+engagementIndex++) % audience.questions.length] : undefined;
    const strategy=golden?"Golden Storytelling":isLinkSlot?"Hybrid":engagement?"Engagement":"Storytelling";
    const weaponCode=isLinkSlot?FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK:!engagement?FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK:FB_STRATEGY_CONSTANTS.WEAPON_W5;
    const launch = development.mode === "launch" && development.phase < 5;
    const context = ["news","politics"].includes(audience.topic) || (engagement && engagementIndex % 2 === (contextFirst ? 1 : 0));
    const wordRange = captionRange(strategy,launch,context);
    const format = engagement ? (context ? "Một câu bối cảnh rồi hỏi." : "Hỏi nhanh ngay dòng đầu.")
      : golden ? "Kể 5–7 đoạn, mở bằng khoảnh khắc cụ thể, kết bằng lý do đọc tiếp."
      : isLinkSlot ? "Đưa giá trị chính lên đầu, để link trong bình luận." : "Kể một cảnh cụ thể, kết nối với trải nghiệm độc giả, không link.";
    return {wordRange,targetDate,engagementFormat,slotNumber:(i+1) as FacebookNextDaySlotPlan["slotNumber"],strategy,timeVn,timeUtc:String(Number(timeVn.slice(0,2))-7).padStart(2,"0")+timeVn.slice(2)+"Z",
      postCategory:resolveWeaponRoleCategory(weaponCode,isLinkSlot),postSequenceRole:strategy,isLinkSlot,weaponCode,weaponTitle:strategy,
      imageSourceMode:"REAL_HD",visualSpec:"",
      captionSpec: wordRange.join("–") + (isEn ? " words. " : " từ. ") + format + " " + editorialGoals[launch ? "launch" : development.mode === "launch" ? "auto" : development.mode],
      comment1Spec: engagement ? "Nêu một góc nhìn cụ thể, không lặp câu hỏi, không bịa trải nghiệm cá nhân." : isEn
        ? golden
          ? "Test direct article URL in the first comment at publish."
          : isLinkSlot
            ? "Test shortened URL after 15 minutes; seed comment optional."
            : "Spark organic reader discussion with 0 links."
        : golden
          ? "Thử URL trực tiếp ở bình luận khi đăng."
          : isLinkSlot
            ? "Thử URL rút gọn sau 15 phút, không bắt buộc bình luận mồi."
            : "Gợi thảo luận tự nhiên, không link.",
      rationale:policy.reason};
  });

  const history = layoutHistory(postedPosts, referenceNowMs);
  const used = new Set<LayoutId>();
  const rotation = dayIndex;
  const preferred: LayoutId[] = audience.topic === "politics" || audience.topic === "news" ? ["L15","L12","L02","L04","L03","L06"]
    : audience.formats.includes("sport_news") ? ["L02","L04","L14","L06","L03","L05"]
    : audience.topic === "general" ? [] : ["L01","L13","L03","L05","L14","L04"];
  for (const slot of [...nextDaySlots].sort((a,b)=>Number(b.isLinkSlot)-Number(a.isLinkSlot))) {
    const { choices, reason } = recommendLayouts(history, slot.isLinkSlot, rotation + slot.slotNumber, used);
    if (choices.length > 1 && preferred.length) {
      const priority = [...preferred.slice(dayIndex % preferred.length), ...preferred.slice(0,dayIndex % preferred.length)];
      const rank = (id: LayoutId) => priority.includes(id) ? priority.indexOf(id) : priority.length;
      choices.sort((a,b) => rank(a) - rank(b));
    }
    slot.layoutChoices = slot.isLinkSlot ? choices.slice(0, 3) : choices;
    slot.layoutReason = reason;
    used.add(choices[0]);
    slot.captionSpec += " " + audience.angle;
    slot.visualSpec = audience.visual + " " + layoutBrief(choices[0], undefined, lang).text + (isEn ? " Verify image licensing rights." : " Kiểm tra quyền sử dụng ảnh.");
  }
  const aiPostsAll = postedPosts.filter((post) => isEffectiveAiImagePost(post));
  const aiExplicitTaggedPosts = postedPosts.filter((post) => post.isAiImage === true).length;
  const realPostsAll = postedPosts.filter(
    (post) =>
      !isEffectiveAiImagePost(post) &&
      classifyFacebookPostWeapon(post) !== FB_STRATEGY_CONSTANTS.WEAPON_W4 &&
      classifyFacebookPostWeapon(post) !== FB_STRATEGY_CONSTANTS.WEAPON_REEL,
  );
  const aiTrackedList = aiPostsAll.filter(hasTrackedMetrics);
  const realTrackedList = realPostsAll.filter(hasTrackedMetrics);
  const imageOriginDuel: FacebookImageOriginDuelSummary = {
    aiTotalPosts: aiPostsAll.length,
    aiExplicitTaggedPosts,
    aiTrackedPosts: aiTrackedList.length,
    aiAvgReactions:
      aiTrackedList.length > 0
        ? Math.round(aiTrackedList.reduce((sum, p) => sum + p.metrics.reactions, 0) / aiTrackedList.length)
        : 0,
    aiMaxReactions: aiTrackedList.reduce((max, p) => Math.max(max, p.metrics.reactions), 0),
    aiAvgComments:
      aiTrackedList.length > 0
        ? Math.round(aiTrackedList.reduce((sum, p) => sum + p.metrics.comments, 0) / aiTrackedList.length)
        : 0,
    realTotalPosts: realPostsAll.length,
    realTrackedPosts: realTrackedList.length,
    realAvgReactions:
      realTrackedList.length > 0
        ? Math.round(realTrackedList.reduce((sum, p) => sum + p.metrics.reactions, 0) / realTrackedList.length)
        : 0,
    realMaxReactions: realTrackedList.reduce((max, p) => Math.max(max, p.metrics.reactions), 0),
    realAvgComments:
      realTrackedList.length > 0
        ? Math.round(realTrackedList.reduce((sum, p) => sum + p.metrics.comments, 0) / realTrackedList.length)
        : 0,
  };

  const dailyMixSummary = summarizeDailySlotsMix(
    nextDaySlots,
    isEn ? { engagementUnit: "Engagement", postUnit: "Post", linkUnit: "Link", zeroLinkTag: "0-Link" } : undefined,
  ).label;

  return {
    audience,
    development,
    subjectLabel,
    followersCount,
    totalPosts: sortedPosts.length,
    postedCount: postedPosts.length,
    unpostedCount: unpostedPosts.length,
    trackedPostsCount: trackedCount,
    untrackedPostedCount,
    linkedUrlPostsCount,
    avgReactions,
    maxReactions: totals.maxReactions,
    avgReach,
    avgComments,
    avgShares,
    totalLinkClicks: totals.linkClicks,
    engagementRatePct,
    commentsPer1kReach,
    sharesPer1kReach,
    breakoutPostsCount,
    allTimeBreakoutPostsCount,
    isReachStalledCooldown,
    strongBreakoutCount,
    breakoutTargetPosts,
    breakoutProgressPct,
    linkReadiness,
    linkReadinessSummary,
    whenToOpenLinkAdvice,
    dailyMixSummary,
    imageOriginDuel,
    weaponRows,
    auditFindings,
    nextDaySlots,
    topHijackCandidate,
    postWeaponsByFolder,
  };
}

const AI_SLOT_IMAGE_MODE_LABELS: Record<FacebookAiImageSourceMode, string> = {
  REAL_HD: "100% ẢNH THẬT HD (Cấm dùng AI, 0 watermark)",
  AI_RESTORED_REAL: "ẢNH THẬT PHỤC DỰNG BẰNG AI 4:5 (giữ nhận diện nhân vật, ghi nhãn AI)",
  AI_EXTENDED_REAL: "ẢNH THẬT + AI MỞ RỘNG 4:5 (giữ ảnh tham chiếu, mở rộng bối cảnh, ghi nhãn AI)",
  AI_GENERATED: "ẢNH AI 4:5 (Tối đa 1 bài AI/ngày · Xoay vòng câu hỏi tự nhiên tránh lặp HIT A BIG YES · Font Candara Bold Sentence Case)",
  FB_NATIVE_COLOR: "PHÔNG NỀN MÀU GỐC FACEBOOK (0% tải file ảnh .png, ≤ 115 ký tự)",
};

export function buildSingleAiSlotBriefMarkdown(page: FacebookPage, slot: FacebookAiMarketingSlotPlan): string {
  const caption = readyPageCaption(slot.sampleEnglishCaption || "", slot);
  if(slot.strategy) return [page.name,slot.strategy,slot.targetDate && displayPlanDate(slot.targetDate),slot.timeVn+" VN",slot.weaponTitle,slot.engagementFormat,slot.newsSource && ["Nguồn đối chiếu nội bộ",slot.newsSource.title,sourceLine(slot.newsSource,Date.now()),slot.newsSource.url].join("\n"),"Nguồn ảnh "+slot.imageSourceMode+" · "+(slot.photoCountSuggestion ?? 1)+" tệp · post.json isAiImage="+slot.imageSourceMode.startsWith("AI_"),slot.topicAndHookAngle,slot.whyOrderAndTiming,slot.visualDirection,slot.layoutReason,slot.captionDirection,captionSourceRule,hashtagRule,caption,slot.firstCommentDirection,slot.sampleFirstComment,slotWebBrief(slot)].filter(Boolean).join("\n\n");
  const category = slot.postCategory ?? resolveWeaponRoleCategory(slot.weaponCode, slot.isLinkSlot);
  const roleName = category === "POST" ? (slot.isLinkSlot ? "BÀI POST (GẮN LINK BLOG TRỄ 10–15 PHÚT + BÌNH LUẬN KÉP)" : "BÀI POST KỂ CHUYỆN (0-LINK)") : "BÀI TƯƠNG TÁC (0-LINK)";
  const linkComments = slot.isLinkSlot
    ? resolveLinkSlotCommentPair(slot, {
        fallbackDomainHint: page.websiteUrl ? `${page.websiteUrl.replace(/\/+$/, "")}/<slug>` : "https://feji.in/<slug>",
        subjectLabel: page.niche || page.name,
      })
    : null;
  const photoCountNote =
    slot.photoCountSuggestion && slot.photoCountSuggestion >= 3
      ? ` · **Bố cục Album ${slot.photoCountSuggestion} file ảnh thật rời (\`media_1.jpg .. media_${slot.photoCountSuggestion}.jpg\`)**`
      : "";
  const isAiSlot = slot.imageSourceMode === "AI_GENERATED" || slot.imageSourceMode === "AI_RESTORED_REAL" || slot.imageSourceMode === "AI_EXTENDED_REAL";
  const lines = [
    `# LỆNH SẢN XUẤT BÀI #${slot.slotNumber} (${slot.timeVn} VN / ${slot.timeUtc}) — ${page.name}`,
    `- **Phân loại bài:** ${roleName}`,
    `- **Thứ tự & Vai trò chiến thuật:** ${slot.postSequenceRole}`,
    `- **Chế độ Link:** ${slot.isLinkSlot ? "THẢ BÌNH LUẬN MỞ BÁT @followers Ở PHÚT 0 (GIỮ 0-LINK QUA VÒNG 15 PHÚT ĐẦU) -> SAU 10–15 PHÚT MỚI THẢ LINK BLOG TRẦN 1 DÒNG (Tuyệt đối 0% từ nhắc đến link/comments trên Caption)" : '100% 0-LINK (Xóa sạch thư mục blog/, đặt blog.status = "none")'}`,
    `- **Vũ khí chuẩn Skill 35 Page:** ${slot.weaponTitle} (${slot.weaponCode})`,
    `- **Nguồn hình ảnh bắt buộc:** ${AI_SLOT_IMAGE_MODE_LABELS[slot.imageSourceMode]}${photoCountNote} · **Ghi vào \`post.json\`:** \`"isAiImage": ${isAiSlot ? "true" : "false"}\``,
    `- **Chủ đề & Góc đánh tâm lý (Hook):** ${slot.topicAndHookAngle}`,
    `- **Lý do xếp ở vị trí này:** ${slot.whyOrderAndTiming}`,
    `- **Chỉ đạo sản xuất Hình ảnh (1080×1350 · 4:5):** ${slot.visualDirection}`,
    captionSourceRule,
    hashtagRule,
    `- **Chỉ đạo viết Caption thu hút:** ${slot.captionDirection}`,
    ...(slot.curiosityGapHook ? [`- **Phân vai Tóm tắt minh bạch trên FB → Chiều sâu trên Blog (Chuẩn Luật Meta):** ${slot.curiosityGapHook}`] : []),
    ...(slot.debateClosingQuestion && !isDebateQuestionRedundantInCaption(slot.debateClosingQuestion, caption)
      ? [`- **Câu hỏi thảo luận cuối bài (Giữ bình luận 15 phút đầu):** ${slot.debateClosingQuestion}`]
      : []),
    `- **Caption tiếng Anh mẫu định hướng:**`,
    caption,
    ...(slot.isLinkSlot && linkComments
      ? [
          `- **Quy trình 2 Bình luận chống bóp Reach:** ${slot.firstCommentDirection}`,
          `- **Bước 1 — Phút 0 (Mở bát @followers giữ bài ở dạng 0-Link qua vòng kiểm duyệt đầu):**`,
          linkComments.minuteZeroSeedComment,
          `- **Bước 2 — Sau 10–15 phút có tương tác đầu (Thả Link Blog trần 1 dòng · Nếu lên lịch tự động thì kèm cả 2 bình luận):**`,
          linkComments.delayedLinkComment,
        ]
      : [
          `- **Chỉ đạo Comment #1 mở bát:** ${slot.firstCommentDirection}`,
          `- **Comment #1 mẫu:**`,
          slot.sampleFirstComment,
        ]),
    slotWebBrief(slot),
  ];
  return `${lines.join("\n").trim()}\n`;
}

export function buildSingleSlotStrategyMarkdown(page: FacebookPage, slot: FacebookNextDaySlotPlan): string {
  return [
    `# KẾ HOẠCH BÀI #${slot.slotNumber} (${slot.timeVn} VN) — ${page.name}`,
    `- **Hình thức:** ${slot.weaponTitle} (${slot.isLinkSlot ? "Được gắn link Web ở bình luận đầu tiên" : "Không gắn link"})`,
    `- **Làm ảnh:** ${slot.visualSpec}`,
    `- **Viết nội dung:** ${slot.captionSpec} ${captionSourceRule} ${hashtagRule}`,
    `- **Bình luận đầu tiên:** ${slot.comment1Spec}`,
    `- **Mục tiêu:** ${slot.rationale}`,
  ].join("\n");
}

export function buildFacebookStrategyMarkdown(page: FacebookPage, report: FacebookPageStrategyReport): string {
  const lines: string[] = [
    `# KẾ HOẠCH NỘI DUNG & CHIẾN LƯỢC FANPAGE — ${page.name}`,
    "",
    `- **Chủ đề Page:** ${report.subjectLabel} · **Người theo dõi:** ${report.followersCount.toLocaleString("en-US")}`,
    `- **Bài đã đăng:** ${report.postedCount}/${report.totalPosts} · **Bài đã có số liệu:** ${report.trackedPostsCount}`,
    `- **Trung bình lượt thích:** ${report.avgReactions.toLocaleString("en-US")}/bài (Cao nhất: ${report.maxReactions.toLocaleString("en-US")}) · **Tiếp cận TB:** ${report.avgReach.toLocaleString("en-US")}`,
    "",
    audienceBrief(report.audience),
    "",
    "## 1. Kết luận thời điểm gắn Link Web",
    `- **Mã trạng thái:** ${report.linkReadiness} (Tích lũy 7 ngày gần nhất: ${report.breakoutPostsCount}/2 bài ≥ ${FB_STRATEGY_CONSTANTS.BREAKOUT_REACTION_MIN} lượt thích · Tổng lịch sử: ${report.allTimeBreakoutPostsCount} bài)`,
    `- **Kết luận:** ${report.linkReadinessSummary}`,
    `- **Hướng dẫn gắn link:** ${report.whenToOpenLinkAdvice}`,
    "",
    "## 2. Kế hoạch thử nghiệm ngày tiếp theo",
    `- **Cơ cấu đề xuất theo số liệu Page:** **${report.dailyMixSummary}**`,
    "",
    ...report.nextDaySlots.flatMap((slot) => [
      `### Bài #${slot.slotNumber} — ${slot.timeVn} VN · [${slot.postCategory === "POST" ? "BÀI POST" : "BÀI TƯƠNG TÁC"}] (${slot.isLinkSlot ? "ĐẶT LINK WEB Ở BÌNH LUẬN ĐẦU TIÊN" : "KHÔNG GẮN LINK"})`,
      `- **Kiểu bài:** ${slot.weaponTitle}`,
      `- **Hình ảnh:** ${slot.visualSpec}`,
      `- **Nội dung chữ (Caption):** ${slot.captionSpec} ${captionSourceRule} ${hashtagRule}`,
      `- **Bình luận đầu tiên:** ${slot.comment1Spec}`,
      `- **Lý do chọn:** ${slot.rationale}`,
      "",
    ]),
    "## 3. Hiệu quả các dạng bài đã đăng",
    ...report.weaponRows
      .filter((row) => row.totalPosts > 0 || row.isEngagementWeapon)
      .map(
        (row) =>
          `- **${row.name}:** ${row.totalPosts} bài (${row.trackedPosts} bài có số liệu) · Trung bình **${row.avgReactions.toLocaleString("en-US")} lượt thích**`,
      ),
    "",
    "## 4. Lưu ý quan trọng cho đợt bài tới",
    ...report.auditFindings.map((item) => `- **${item.title}:** ${item.detail}`),
  ];
  return `${lines.join("\n").trim()}\n`;
}
