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
  slotNumber: 1 | 2 | 3;
  postCategory: FacebookPostRoleCategory;
  postSequenceRole: string;
  timeVn: string;
  timeUtc: string;
  isLinkSlot: boolean;
  weaponCode: FacebookWeaponCode;
  weaponTitle: string;
  imageSourceMode: FacebookAiImageSourceMode;
  visualSpec: string;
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

  const rawLinkCandidate = firstHasUrl ? firstRaw : secondHasUrl ? secondRaw : `Read more:\n${fallbackDomain}`;
  const rawSeedCandidate =
    !firstHasUrl && firstRaw
      ? firstRaw
      : !secondHasUrl && secondRaw
        ? secondRaw
        : `@followers Where do you honestly stand on ${subject}? Drop your take below! 👇`;

  const urlHit = /https?:\/\/[^\s"'<>[\]]+/i.exec(rawLinkCandidate)?.[0]?.replace(/[.,;:!?)]+$/, "") || "";
  const openableLinkUrl = urlHit && !urlHit.includes("...") && !urlHit.includes("…") && !urlHit.includes("<") ? urlHit : "";
  const normalizedLinkComment = /^read\s+more\s*:/i.test(rawLinkCandidate)
    ? rawLinkCandidate
    : urlHit
      ? `Read more:\n${urlHit}`
      : `Read more:\n${fallbackDomain}`;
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
      `Cực ngắn: chỉ 2–3 hashtag cộng đồng ${subject} hoặc 3–4 dòng khẩu hiệu siêu ngắn (3–6 từ/dòng) để mắt đọc tập trung vào chữ trên ảnh.`,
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
      `Tối đa 115 ký tự theo đúng công thức 2 vế: "[2–3 từ cảm thán đời thường]. [Câu hỏi trực diện cài đúng 1 #Hashtag của ${subject} ở giữa câu]?"`,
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
    name: "Bài kể chuyện + gắn Link Blog trễ 10–15p (Ưu tiên Album 3–5 ảnh thật rời)",
    benchmarkLabel: "Album 3–5 ảnh thật rời giúp tăng Photo Clicks giữ Reach vòng 15 phút đầu cho bài có Link",
    isEngagementWeapon: false,
    imageSourceMode: "REAL_HD",
    slot1Bonus: 0,
    slot3Bonus: 0,
    priorityRank: 7,
    buildVisualSpec: (subject) =>
      `[100% ẢNH THẬT HD · ƯU TIÊN DÀNH SUẤT ALBUM DUY NHẤT TRONG NGÀY CHO BÀI LINK] Xuất Album 3–5 file ảnh sự kiện thật sắc nét (media_1.jpg..media_4.jpg sạch 0 chữ: 1 ảnh chính diện ${subject} + 2–3 ảnh khoảnh khắc chi tiết) để tăng Photo Clicks bảo vệ Reach vòng đầu (nếu tin nóng 1 khoảnh khắc hoặc ngày đã có Album khác thì dùng 1 ảnh thật 4:5 cận mặt). Bài Blog đi kèm dài 700–950 từ + 4 ảnh thật 1280×720.`,
    buildCaptionSpec: (subject) =>
      `CHUẨN LUẬT META & CÔNG THỨC STEELERS — NGẮN GỌN 22–50 TỪ (1–2 ĐOẠN SÚC TÍCH, KHÔNG BỊ CẮT 'SEE MORE'): Câu 1–2 tóm tắt rõ ràng, minh bạch, đúng sự thật 100% về hành động/phát ngôn của ${subject} (CẤM giấu thông tin câu mồi Withholding Clickbait, CẤM phóng đại mùi AI kiểu "JUST IN... has the ENTIRE NFL talking", CẤM từ khóa nhắc đến link/comments/👇👇👇); có thể kèm 1 câu hỏi thảo luận tự nhiên (8–14 từ) để đẩy khung Bình luận sát ngay dưới ảnh.`,
    buildCommentSpec: (subject, linkDomainHint) =>
      `[Phút 0 mở bát giữ 0-Link] @followers Honest question — whose side are you taking on this ${subject} move? 👇\n[Sau 10–15p có tương tác đầu mới thả Link]\nRead more:\n${linkDomainHint || "https://feji.in/..."}`,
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

const hasPostBlogOrLink = (post: FacebookPost): boolean =>
  Boolean(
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

export const hasTrackedPostMetrics = (metrics: FacebookPostMetrics): boolean =>
  metrics.reactions > 0 || metrics.reach > 0 || metrics.comments > 0 || metrics.shares > 0 || metrics.linkClicks > 0;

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

  const tracked = posts.filter(hasTrackedMetrics);
  const linkTracked = tracked.filter((p) => classifyFacebookPostWeapon(p) === FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK);
  const zeroLinkTracked = tracked.filter((p) => classifyFacebookPostWeapon(p) !== FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK);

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

  const ctrCandidates = linkTracked.filter((p) => p.metrics.reach > 0 && p.metrics.linkClicks > 0);
  const sumReach = ctrCandidates.reduce((s, p) => s + p.metrics.reach, 0);
  const sumClicks = ctrCandidates.reduce((s, p) => s + p.metrics.linkClicks, 0);
  const avgLinkCtrPct = sumReach > 0 ? round1((sumClicks / sumReach) * 100) : 0;

  return {
    talkingAboutRatioPct,
    avgLinkCtrPct,
    linkRetentionPct,
    zeroLinkAvgReactions,
    linkPostAvgReactions,
    measuredLinkPostsCount: linkTracked.length,
    ctrMeasuredPostsCount: ctrCandidates.length,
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
  const cleanTemplate = (commentTemplate || "").trim();
  const targetUrl = (customUrl || "").trim() || (fallbackUrl || "https://feji.in/<slug>").trim();
  if (!cleanTemplate) {
    return `For everyone following this story in the comments, full breakdown here:\n${targetUrl}`;
  }
  const placeholderRegex = /https?:\/\/[^\s"'<>]+|\[LINK[^\]]*\]|<URL>|<LINK>|https?:\/\/\S*<slug>\S*/gi;
  if (placeholderRegex.test(cleanTemplate)) {
    return cleanTemplate.replace(placeholderRegex, targetUrl);
  }
  return `${cleanTemplate}\n${targetUrl}`;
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
  const refDate = new Date(referenceNowMs);
  const cutoffStartMs =
    days > 0 ? new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate() - (days - 1), 0, 0, 0, 0).getTime() : 0;
  const minFallbackOrder = days > 0 ? Math.max(1, maxPoolOrder - days * FB_STRATEGY_CONSTANTS.POSTS_PER_DAY_SKILL + 1) : 0;

  return pool
    .filter((item) => {
      if (onlyUnscanned && hasTrackedPostMetrics(item.metrics)) return false;
      if (days <= 0) return true;
      const effectiveMs = parseValidTimestampMs(item.postedAt) ?? parseValidTimestampMs(item.scheduledAt);
      if (effectiveMs !== null) {
        return effectiveMs >= cutoffStartMs;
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
  const linkedItems = items.filter((item) => Boolean(item.postUrl && item.postUrl.trim()));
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
  const found = FB_STRATEGY_CONSTANTS.SCAN_RANGE_ORDER.find((range) =>
    hasExplicitStatus
      ? filterPeriodPostsForScanModal(items, range, { referenceNowMs }).length > 0
      : filterPostsByMetricsScanRange(items, range, { referenceNowMs }).length > 0,
  );
  return found ?? FB_STRATEGY_CONSTANTS.SCAN_RANGE_3D;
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
): FacebookPageStrategyReport {
  const sortedPosts = [...posts].sort((a, b) => a.order - b.order);
  const subjectLabel = (page.niche || page.category || page.name || page.folderName).trim();
  const followersCount = Math.max(0, Math.round(page.followersCount || 0));

  const postWeaponsByFolder: Record<string, { code: FacebookWeaponCode; shortTag: string; name: string }> = {};
  const postsByWeapon = new Map<FacebookWeaponCode, FacebookPost[]>();

  sortedPosts.forEach((post) => {
    const code = classifyFacebookPostWeapon(post);
    const meta = WEAPON_META_MAP.get(code) ?? WEAPON_CATALOG[0];
    postWeaponsByFolder[post.folderName] = { code, shortTag: meta.shortTag, name: meta.name };
    const bucket = postsByWeapon.get(code) ?? [];
    bucket.push(post);
    postsByWeapon.set(code, bucket);
  });

  const postedPosts = sortedPosts.filter((post) => post.status === FB_VIA_UI.STATUS_POSTED);
  const unpostedPosts = sortedPosts.filter((post) => post.status !== FB_VIA_UI.STATUS_POSTED);
  const trackedPosts = sortedPosts.filter(hasTrackedMetrics);
  const untrackedPostedCount = postedPosts.filter((post) => !hasTrackedMetrics(post)).length;
  const linkedUrlPostsCount = sortedPosts.filter((post) => Boolean(post.postUrl.trim())).length;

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

  const trackedCount = trackedPosts.length;
  const avgReactions = trackedCount > 0 ? Math.round(totals.reactions / trackedCount) : 0;
  const avgReach = trackedCount > 0 ? Math.round(totals.reach / trackedCount) : 0;
  const avgComments = trackedCount > 0 ? Math.round(totals.comments / trackedCount) : 0;
  const avgShares = trackedCount > 0 ? Math.round(totals.shares / trackedCount) : 0;
  const totalEngagements = totals.reactions + totals.comments + totals.shares;
  const engagementRatePct = totals.reach > 0 ? round1((totalEngagements / totals.reach) * 100) : 0;
  const commentsPer1kReach = totals.reach > 0 ? round1((totals.comments / totals.reach) * 1000) : 0;
  const sharesPer1kReach = totals.reach > 0 ? round1((totals.shares / totals.reach) * 1000) : 0;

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
    hasEverOpenedLinkOrReachedStage2 &&
    lastTwoDayKeys.length >= FB_STRATEGY_CONSTANTS.STALL_CONSECUTIVE_DAYS &&
    postsInLastTwoDays.length >= FB_STRATEGY_CONSTANTS.STALL_MIN_POSTS &&
    postsInLastTwoDays.every((post) => post.metrics.reactions < FB_STRATEGY_CONSTANTS.STALL_REACTION_MAX);

  const isFollowerStage2 = followersCount >= FB_STRATEGY_CONSTANTS.STAGE1_FOLLOWER_LIMIT;
  const rawReadyForLink =
    breakoutPostsCount >= FB_STRATEGY_CONSTANTS.BREAKOUT_POSTS_REQUIRED ||
    (isFollowerStage2 && breakoutPostsCount >= 1 && avgReactions >= 450);

  const linkReadiness: FacebookLinkReadinessState = isReachStalledCooldown
    ? FB_STRATEGY_CONSTANTS.READINESS_WARMING
    : rawReadyForLink
      ? FB_STRATEGY_CONSTANTS.READINESS_READY
      : breakoutPostsCount >= 1 || avgReactions >= FB_STRATEGY_CONSTANTS.WARMING_REACTION_MIN || allTimeBreakoutPostsCount >= 1
        ? FB_STRATEGY_CONSTANTS.READINESS_WARMING
        : FB_STRATEGY_CONSTANTS.READINESS_LOCKED;

  const remainingBreakoutNeeded = Math.max(0, FB_STRATEGY_CONSTANTS.BREAKOUT_POSTS_REQUIRED - breakoutPostsCount);
  const hasFarApartOldBreakouts = allTimeBreakoutPostsCount > breakoutPostsCount && breakoutPostsCount < FB_STRATEGY_CONSTANTS.BREAKOUT_POSTS_REQUIRED;

  const linkReadinessSummary = isReachStalledCooldown
    ? `Tương tác 2 ngày gần nhất đang chững lại dưới ${FB_STRATEGY_CONSTANTS.STALL_REACTION_MAX} lượt thích/bài. Áp dụng mẹo từ 35 Page: tạm ngắt Link 1–2 ngày (ưu tiên 3 bài Tương tác 0-Link) để thuật toán Facebook đẩy đề xuất lên lại ngay.`
    : linkReadiness === FB_STRATEGY_CONSTANTS.READINESS_READY
      ? breakoutPostsCount >= FB_STRATEGY_CONSTANTS.BREAKOUT_POSTS_IDEAL
        ? `Page đã đạt Mốc 3 vững (${breakoutPostsCount} bài ≥ ${FB_STRATEGY_CONSTANTS.BREAKOUT_REACTION_MIN} thích trong 7 ngày gần nhất, TB ${avgReactions.toLocaleString("en-US")} thích/bài). Hệ thống điều phối linh hoạt 1–3 Bài Post gắn Link Blog kết hợp Bài Tương tác tùy theo tốc độ tương tác thực tế của Page.`
        : `Page đã đạt Mốc 2 với ${breakoutPostsCount} bài ≥ ${FB_STRATEGY_CONSTANTS.BREAKOUT_REACTION_MIN} thích tích lũy trong 3–7 ngày gần nhất (TB ${avgReactions.toLocaleString("en-US")} thích/bài). Đã mở khóa gắn Link Blog ở Comment #1 và điều phối cơ cấu Bài Post / Tương tác theo sức khỏe Reach.`
      : linkReadiness === FB_STRATEGY_CONSTANTS.READINESS_WARMING
        ? hasFarApartOldBreakouts
          ? `Page từng có ${allTimeBreakoutPostsCount} bài ≥ 500 thích trước đây nhưng cách quá 7 ngày (trong 7 ngày gần nhất mới có ${breakoutPostsCount}/2 bài ≥ 500 thích). Cần thêm ${remainingBreakoutNeeded} bài ≥ 500 thích trong 3–7 ngày gần nhất để mở Link an toàn.`
          : breakoutPostsCount === 1
            ? `Page đang ở Mốc 1 (1 bài ≥ 500 thích trong 7 ngày gần nhất — Facebook vừa mở khóa đề xuất lần đầu). Vẫn giữ 100% 0-Link và cần thêm 1 bài ≥ 500 thích trong vòng 3–7 ngày để lên Mốc 2 mở Link.`
            : `Tương tác đang tăng (trung bình ${avgReactions.toLocaleString("en-US")} thích/bài). Cần tích lũy đủ 2 bài ≥ 500 thích trong vòng 3–7 ngày gần nhất (không cần liên tiếp trong 1 ngày) để mở gắn Link Web.`
        : trackedCount === 0
          ? "Chưa có số liệu từ các bài đã đăng nên hệ thống tạm giữ chế độ an toàn: chưa gắn link Web. Bạn hãy bấm 'Quét bài mới' hoặc chuyển sang mục '2. Dán link & Lấy số liệu' để đọc tương tác."
          : `Hiện trung bình đạt ${avgReactions.toLocaleString("en-US")} lượt thích/bài, chưa có bài nào vượt mốc 500 thích trong 7 ngày gần nhất. Giai đoạn này giữ 100% 0-Link (dồn 3 bài Tương tác hoặc 2 Tương tác + 1 Post kể chuyện) để nuôi mở khóa đề xuất.`;

  const whenToOpenLinkAdvice = isReachStalledCooldown
    ? "Cách hồi Reach nhanh (Mẹo 35 Page): Tạm ngắt Link 1–2 ngày (dồn 3 bài Tương tác 0-Link cực mạnh), ngay khi bài bật lên trên 200–500 thích trở lại thì mở lại Bài Post gắn Link."
    : linkReadiness === FB_STRATEGY_CONSTANTS.READINESS_READY
      ? "Cách điều phối cơ cấu 3 bài khi đã mở Link: Không cố định cứng nhắc 2 Tương tác + 1 Post — mới lên Mốc 2 ưu tiên 2 Tương tác + 1 Post Link; khi sóng đề xuất & tương tác Bài Post mạnh (Mốc 3) có thể nâng lên 2 Post + 1 Tương tác hoặc cả 3 Bài Post (luôn đặt Link ở Comment #1, 0% câu link trên Caption)."
      : `Quy tắc mở Link: Tính tích lũy từ 2 bài đạt ≥ 500 lượt thích trong vòng 3–7 ngày gần nhất (hiện tại: ${breakoutPostsCount}/2 bài trong 7 ngày qua, không cần liên tiếp liền kề).`;

  const weaponRows: FacebookWeaponPerformanceRow[] = WEAPON_CATALOG.map((meta) => {
    const bucket = postsByWeapon.get(meta.code) ?? [];
    const trackedBucket = bucket.filter(hasTrackedMetrics);
    const sumReact = trackedBucket.reduce((sum, item) => sum + item.metrics.reactions, 0);
    const maxReact = trackedBucket.reduce((max, item) => Math.max(max, item.metrics.reactions), 0);
    const sumCmt = trackedBucket.reduce((sum, item) => sum + item.metrics.comments, 0);
    const sumShare = trackedBucket.reduce((sum, item) => sum + item.metrics.shares, 0);
    const sumReach = trackedBucket.reduce((sum, item) => sum + item.metrics.reach, 0);
    const er = sumReach > 0 ? round1(((sumReact + sumCmt + sumShare) / sumReach) * 100) : 0;
    return {
      code: meta.code,
      shortTag: meta.shortTag,
      name: meta.name,
      benchmarkLabel: meta.benchmarkLabel,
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
      title: "Tương tác 2 ngày gần nhất đang chững dưới 100 thích/bài — Nên tạm ngắt Link 1–2 ngày",
      detail:
        "Mẹo từ 35 Page: Khi đã mở link mà thấy Reach chững lại dưới 50–100 thích trong 2 ngày liền, bạn chỉ cần ngắt link 1–2 ngày (chạy lại 100% 0-Link) là thuật toán đẩy lên lại ngay.",
    });
  }

  const draftLinkPosts = unpostedPosts.filter((post) => classifyFacebookPostWeapon(post) === FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK);
  if (linkReadiness !== FB_STRATEGY_CONSTANTS.READINESS_READY && draftLinkPosts.length > 0) {
    const codes = draftLinkPosts.map((post) => `Bài ${String(post.order).padStart(3, "0")}`).join(", ");
    auditFindings.push({
      id: "premature-link",
      severity: "critical",
      title: isReachStalledCooldown
        ? `Đang có ${draftLinkPosts.length} bài chờ đăng gắn link Web (${codes}) trong lúc cần ngắt link hồi Reach`
        : `Có ${draftLinkPosts.length} bài chờ đăng đang gắn link Web hơi sớm (${codes})`,
      detail: isReachStalledCooldown
        ? "Tạm gỡ link ở bình luận các bài này trong 1–2 ngày để Page hồi đề xuất rồi mới gắn link trở lại."
        : "Page chưa tích lũy đủ 2 bài đạt ≥ 500 thích trong 3–7 ngày gần nhất. Bạn nên bỏ link ở bình luận để Page không bị bóp tương tác.",
    });
  }

  const trackedBlogLinkPosts = trackedPosts.filter((p) => classifyFacebookPostWeapon(p) === FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK);
  const trackedStoryZeroPosts = trackedPosts.filter((p) => classifyFacebookPostWeapon(p) === FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK);
  const blogLinkAvgReactions =
    trackedBlogLinkPosts.length > 0
      ? Math.round(trackedBlogLinkPosts.reduce((s, p) => s + p.metrics.reactions, 0) / trackedBlogLinkPosts.length)
      : 0;
  const storyZeroAvgReactions =
    trackedStoryZeroPosts.length > 0
      ? Math.round(trackedStoryZeroPosts.reduce((s, p) => s + p.metrics.reactions, 0) / trackedStoryZeroPosts.length)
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
      if (orders.length >= 2) {
        auditFindings.push({
          id: `heavy-link-low-momentum-${dayKey}`,
          severity: "warn",
          title: `Ngày ${dayKey} có ${orders.length} bài gắn link Web (${orders.map((n) => `Bài ${String(n).padStart(3, "0")}`).join(", ")}) khi bài Link còn yếu (TB ${blogLinkAvgReactions} thích)`,
          detail:
            "Khi mới ở Mốc 2 và bài gắn Link chưa hút mạnh tương tác, nên ưu tiên 2 Tương tác + 1 Bài Post Link trước; khi đà đề xuất lên Mốc 3 khỏe thì nâng lên 2–3 Bài Post Link.",
        });
      }
    });
  }

  const reelPosts = sortedPosts.filter((post) => classifyFacebookPostWeapon(post) === FB_STRATEGY_CONSTANTS.WEAPON_REEL);
  if (reelPosts.length > 0) {
    auditFindings.push({
      id: "legacy-reel",
      severity: "warn",
      title: `Trong Page có ${reelPosts.length} bài dạng Video / Reel`,
      detail: "Với hướng nuôi Page kéo người đọc sang Website, bạn nên tập trung 100% vào bài Ảnh và chữ nền màu để thu hút đúng tệp thích đọc chữ.",
    });
  }

  const engagementSequence = sortedPosts
    .map((post) => ({ order: post.order, code: classifyFacebookPostWeapon(post) }))
    .filter((item) => WEAPON_META_MAP.get(item.code)?.isEngagementWeapon);
  const repeatedPairs: string[] = [];
  for (let idx = 1; idx < engagementSequence.length; idx++) {
    if (engagementSequence[idx].code === engagementSequence[idx - 1].code) {
      const tag = WEAPON_META_MAP.get(engagementSequence[idx].code)?.shortTag || "";
      repeatedPairs.push(`${String(engagementSequence[idx - 1].order).padStart(3, "0")} & ${String(engagementSequence[idx].order).padStart(3, "0")} (${tag})`);
    }
  }
  if (repeatedPairs.length > 0) {
    auditFindings.push({
      id: "consecutive-weapon-repeat",
      severity: "warn",
      title: `Một số bài sát nhau đang lặp cùng kiểu bài: ${repeatedPairs.slice(-2).join(", ")}`,
      detail: "Hai bài liên tiếp không nên dùng giống hệt một kiểu ảnh để người xem không bị nhàm. Kế hoạch ngày tới đã tự động đổi kiểu bài khác cho bạn.",
    });
  }

  const engagementWithoutFollowersTag = unpostedPosts.filter((post) => {
    const code = classifyFacebookPostWeapon(post);
    return WEAPON_META_MAP.get(code)?.isEngagementWeapon && !/@followers|@everyone/i.test(post.comment);
  });
  if (engagementWithoutFollowersTag.length > 0) {
    auditFindings.push({
      id: "missing-followers-tag",
      severity: "warn",
      title: `${engagementWithoutFollowersTag.length} bài kéo tương tác chờ đăng chưa có chữ @followers ở bình luận`,
      detail: "Thêm @followers ở đầu bình luận đầu tiên sẽ giúp Facebook gửi thông báo nhắc fan cũ vào tương tác ngay khi bài vừa lên.",
    });
  }

  if (unpostedPosts.length >= FB_STRATEGY_CONSTANTS.BATCH_FUTURE_WARN_COUNT) {
    auditFindings.push({
      id: "batching-ahead-warn",
      severity: "warn",
      title: `Đang soạn sẵn ${unpostedPosts.length} bài chưa đăng (nhiều hơn mức 3 bài/ngày)`,
      detail: "Nên làm cuốn chiếu từng ngày (mỗi lần 3 bài cho ngày kế tiếp) dựa trên kết quả tương tác của ngày hôm trước để dễ bắt tin mới.",
    });
  }

  if (untrackedPostedCount > 0) {
    auditFindings.push({
      id: "untracked-posted-posts",
      severity: "warn",
      title: `Còn ${untrackedPostedCount} bài Đã đăng chưa lấy số liệu tương tác`,
      detail: "Bạn chỉ cần dán link bài Facebook đã đăng ở mục '2. Dán link & Lấy số liệu' để hệ thống tính chính xác kiểu bài nào hợp với Page nhất.",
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
    const codes = linkBaitPosts.slice(-3).map((p) => `Bài ${String(p.order).padStart(3, "0")}`).join(", ");
    auditFindings.push({
      id: "caption-link-bait",
      severity: "critical",
      title: `Phát hiện câu chỉ xuống bình luận / câu link trên Caption gây bóp Reach (${codes})`,
      detail:
        "Quy tắc 35 Page (0/30 bài top dùng): Tuyệt đối xóa các cụm 'read ... in the comments', 'link in comments', 'read more below' và 👇👇👇 khỏi Caption.",
    });
  }

  const metaDemotionPosts = sortedPosts.filter((post) => META_DEMOTION_PHRASE_REGEX.test(post.caption.normalize("NFKD")));
  if (metaDemotionPosts.length > 0) {
    const codes = metaDemotionPosts.slice(-3).map((p) => `Bài ${String(p.order).padStart(3, "0")}`).join(", ");
    auditFindings.push({
      id: "meta-distribution-demotion-phrase",
      severity: "warn",
      title: `Phát hiện cụm chữ giật gân / văn mẫu AI dễ bị Meta giảm phân phối (${codes})`,
      detail:
        "Theo Meta Content Distribution Guidelines, các cụm phóng đại/giấu thông tin ('has the entire NFL talking', 'sent shockwaves', 'you won't believe', 'left fans speechless') hoặc dụ share/tag sẽ bị hạ đề xuất Suggested for you. Hãy viết súc tích, minh bạch như báo chí thật.",
    });
  }

  const overlyLongLinkPosts = sortedPosts.filter((post) => {
    if (classifyFacebookPostWeapon(post) !== FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK) return false;
    const wordCount = post.caption.trim().split(/\s+/).filter(Boolean).length;
    return wordCount > 75;
  });
  if (overlyLongLinkPosts.length > 0) {
    const codes = overlyLongLinkPosts.slice(-3).map((p) => `Bài ${String(p.order).padStart(3, "0")}`).join(", ");
    auditFindings.push({
      id: "long-link-post-caption",
      severity: "warn",
      title: `Caption bài gắn Link đang quá dài (> 75 từ) làm đẩy khuất khung Bình luận chứa Link (${codes})`,
      detail:
        "Chuẩn Page Mỹ lớn (Pittsburgh Steelers): Caption bài có Link chỉ nên gọn 22–50 từ (1–2 câu sự thật sắc gọn + tối đa 1 câu hỏi ngắn) để không bị cắt 'See more' và giữ khung Bình luận chứa Link nằm ngay sát dưới ảnh trên điện thoại.",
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
    auditFindings.push({
      id: "multiple-albums-same-day",
      severity: "warn",
      title: `Ngày ${latestAlbumDay} đang dùng ${albumOrders.length} bài Album nhiều ảnh (${albumOrders.map((n) => `Bài ${String(n).padStart(3, "0")}`).join(", ")})`,
      detail:
        "Mỗi ngày chỉ nên dùng tối đa 1 bài Album 3–5 ảnh rời (ưu tiên cho Bài Post gắn Link), còn 2 bài kia dùng 1 ảnh đơn hoặc Status nền màu để tường Page tương phản đẹp và thao tác đăng nhanh.",
    });
  }

  const accidentalLinkCards = trackedPosts.filter((post) => post.metrics.insights?.fbAttachmentType === "link_card");
  if (accidentalLinkCards.length > 0) {
    const codes = accidentalLinkCards.map((p) => `Bài ${String(p.order).padStart(3, "0")}`).join(", ");
    auditFindings.push({
      id: "accidental-link-card",
      severity: "critical",
      title: `Phát hiện ${accidentalLinkCards.length} bài đăng trên Facebook ở dạng Link Card trực tiếp (${codes})`,
      detail: "Tuyệt đối không đăng Link Card trực tiếp trên bài chính — luôn đăng Ảnh thật 4:5 và thả Link ở Comment sau 10–15 phút.",
    });
  }

  const aiOnLinkPosts = sortedPosts.filter(
    (post) => post.isAiImage === true && classifyFacebookPostWeapon(post) === FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK,
  );
  if (aiOnLinkPosts.length > 0) {
    const codes = aiOnLinkPosts.map((p) => `Bài ${String(p.order).padStart(3, "0")}`).join(", ");
    auditFindings.push({
      id: "ai-image-on-link-post",
      severity: "warn",
      title: `Phát hiện bài gắn Link Web đang dùng Ảnh AI (${codes})`,
      detail:
        "Bài mở Link Blog bắt buộc dùng 100% Ảnh Thật HD sự kiện (ưu tiên Album 3–5 ảnh thật rời) để giữ độ tin cậy báo chí giúp fan Mỹ bấm đọc Blog cao nhất.",
    });
  }

  const recentWindowForAiAudit = sortedPosts.slice(-FB_STRATEGY_CONSTANTS.AI_OVERUSE_WINDOW_POSTS);
  const recentAiGeneratedPosts = recentWindowForAiAudit.filter((post) => isEffectiveAiImagePost(post));
  if (isLinkReady && recentAiGeneratedPosts.length >= FB_STRATEGY_CONSTANTS.AI_OVERUSE_MIN_COUNT) {
    auditFindings.push({
      id: "ai-image-overuse-link-stage",
      severity: "warn",
      title: `Đang dùng ${recentAiGeneratedPosts.length}/${recentWindowForAiAudit.length} bài gần đây là Ảnh AI khi Page đã mở Link Blog`,
      detail:
        "Khi đã khai thác Link Blog, nên hạ Ảnh AI xuống 2–3 bài/tuần và ưu tiên 80% Ảnh Thật HD thảo luận (BE HONEST, Tin nóng chọn phe, Ghép 3 ảnh thật) để hút tệp fan chịu đọc chữ dài (CTR cao gấp 3–4 lần).",
    });
  }

  const recentWindowForYesAudit = sortedPosts.slice(-FB_STRATEGY_CONSTANTS.REPETITIVE_YES_WINDOW_POSTS);
  const repetitiveYesPosts = recentWindowForYesAudit.filter((post) => hasRepetitiveYesBaitPhrase(post.caption));
  if (repetitiveYesPosts.length >= FB_STRATEGY_CONSTANTS.REPETITIVE_YES_MIN_COUNT) {
    const codes = repetitiveYesPosts.map((p) => `Bài ${String(p.order).padStart(3, "0")}`).join(", ");
    auditFindings.push({
      id: "repetitive-yes-bait",
      severity: "warn",
      title: `Cụm "HIT A BIG YES / SAY YES" đang lặp dày ở ${repetitiveYesPosts.length} bài gần đây (${codes})`,
      detail:
        "Lặp nguyên một mẫu câu gõ YES dễ kích hoạt bộ lọc Engagement Bait và gom tệp bấm dạo lười đọc. Hãy xoay vòng sang câu hỏi tự nhiên ('Be honest — do you still believe...', 'Drop your city...', 'One word for his legacy').",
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
    const topHijack = [...hotZeroLinkHijackPosts].sort((a, b) => b.metrics.reactions - a.metrics.reactions)[0];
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
      title: `Cơ hội đón độc giả tự nhiên: Bài #${codeLabel} (0-Link) đạt ${topHijack.metrics.reactions.toLocaleString("en-US")} thích!`,
      detail:
        "Bài 0-Link này đang có đà đề xuất mạnh — nhấn mở AI Gắn Link để đối sánh bài Web tương thích (hoặc tạo đề xuất bài Blog mới sát chủ đề) rồi thả bình luận dẫn độc giả.",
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
      title: `Phát hiện bài viết có dấu hiệu trùng câu mở đầu / tiêu đề: ${duplicateCaptionPairs.slice(-3).join(", ")}`,
      detail:
        "Đăng trùng nội dung hoặc xào lại cùng một câu mở đầu dễ bị Facebook giảm phân phối (Originality Penalty). Hãy đổi sang sự kiện hoặc góc khai thác khác.",
    });
  }

  if (auditFindings.length === 0) {
    auditFindings.push({
      id: "all-compliant",
      severity: "ok",
      title: "Lịch bài và cách vận hành Page đang rất chuẩn!",
      detail: "Tỷ lệ Ảnh Thật HD & Ảnh AI cân đối, không có từ khóa câu link và kiểm soát thời điểm thả Link hợp lý.",
    });
  }

  const engagementCandidates = WEAPON_CATALOG.filter((item) => item.isEngagementWeapon);
  const recentEngagementCodes = engagementSequence.slice(-2).map((item) => item.code);
  const lastEngagementCode = recentEngagementCodes[recentEngagementCodes.length - 1] ?? null;
  const lastEngagementWasAi =
    lastEngagementCode !== null && WEAPON_META_MAP.get(lastEngagementCode)?.imageSourceMode === "AI_GENERATED";

  const scoreWeaponForSlot = (meta: WeaponCatalogMeta, slotBonus: number): number => {
    const row = weaponRows.find((r) => r.code === meta.code);
    const actualScore = row?.trackedPosts ? row.avgReactions + row.avgComments * 1.5 : 0;
    const linkStageReaderIntentAdjustment = isLinkReady
      ? meta.code === FB_STRATEGY_CONSTANTS.WEAPON_W5
        ? 55
        : meta.code === FB_STRATEGY_CONSTANTS.WEAPON_W2
          ? 40
          : meta.imageSourceMode === "AI_GENERATED" && (lastEngagementWasAi || recentAiGeneratedPosts.length >= 3)
            ? -95
            : 0
      : 0;
    return actualScore + slotBonus + (6 - meta.priorityRank) * 20 + linkStageReaderIntentAdjustment;
  };

  const rankedForSlot1 = [...engagementCandidates].sort((a, b) => scoreWeaponForSlot(b, b.slot1Bonus) - scoreWeaponForSlot(a, a.slot1Bonus));
  const slot1Weapon =
    rankedForSlot1.find((item) => item.code !== lastEngagementCode && !recentEngagementCodes.includes(item.code)) ||
    rankedForSlot1.find((item) => item.code !== lastEngagementCode) ||
    rankedForSlot1[0];
  const slot1IsAi = slot1Weapon.imageSourceMode === "AI_GENERATED";

  const rankedForSlot3 = [...engagementCandidates].sort((a, b) => scoreWeaponForSlot(b, b.slot3Bonus) - scoreWeaponForSlot(a, a.slot3Bonus));
  const slot3Weapon =
    rankedForSlot3.find(
      (item) =>
        item.code !== slot1Weapon.code &&
        item.code !== lastEngagementCode &&
        (!slot1IsAi || item.imageSourceMode !== "AI_GENERATED"),
    ) ||
    rankedForSlot3.find(
      (item) => item.code !== slot1Weapon.code && (!slot1IsAi || item.imageSourceMode !== "AI_GENERATED"),
    ) ||
    rankedForSlot3.find((item) => item.code !== slot1Weapon.code) ||
    rankedForSlot3[1];
  const hasAiInSlot1Or3 = slot1IsAi || slot3Weapon.imageSourceMode === "AI_GENERATED";

  const slot2EngagementWeapon =
    rankedForSlot1.find(
      (item) =>
        item.code !== slot1Weapon.code &&
        item.code !== slot3Weapon.code &&
        item.code !== lastEngagementCode &&
        (!hasAiInSlot1Or3 || item.imageSourceMode !== "AI_GENERATED"),
    ) ||
    rankedForSlot1.find(
      (item) =>
        item.code !== slot1Weapon.code &&
        item.code !== slot3Weapon.code &&
        (!hasAiInSlot1Or3 || item.imageSourceMode !== "AI_GENERATED"),
    ) ||
    rankedForSlot1.find((item) => item.code !== slot1Weapon.code && item.code !== slot3Weapon.code) ||
    rankedForSlot1[2];

  const storyZeroMeta = WEAPON_META_MAP.get(FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK)!;
  const blogLinkMeta = WEAPON_META_MAP.get(FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK)!;
  const activePostMeta = isLinkReady ? blogLinkMeta : storyZeroMeta;
  const talkingRatio = followersCount > 0 ? (page.talkingAboutCount ?? 0) / followersCount : 0;
  const linkPostsHealthy = trackedBlogLinkPosts.length === 0 || blogLinkAvgReactions >= 180;
  const linkPostsBooming = trackedBlogLinkPosts.length === 0 || blogLinkAvgReactions >= 400;

  const shouldRunThreeEngagement =
    isReachStalledCooldown || (trackedCount >= 2 && avgReactions < 100 && breakoutPostsCount === 0);
  const shouldRunThreePosts =
    !shouldRunThreeEngagement &&
    ((isLinkReady && breakoutPostsCount >= 4 && avgReactions >= 950 && linkPostsBooming) ||
      (!isLinkReady && trackedStoryZeroPosts.length >= 2 && storyZeroAvgReactions >= Math.max(400, avgReactions * 1.35)));
  const shouldRunTwoPostsOneEngage =
    !shouldRunThreeEngagement &&
    !shouldRunThreePosts &&
    ((isLinkReady &&
      breakoutPostsCount >= FB_STRATEGY_CONSTANTS.BREAKOUT_POSTS_IDEAL &&
      (avgReactions >= 550 || talkingRatio >= 2.5) &&
      linkPostsHealthy) ||
      (!isLinkReady && trackedStoryZeroPosts.length >= 2 && storyZeroAvgReactions >= Math.max(220, avgReactions * 1.15)));

  const slotMetas: [WeaponCatalogMeta, WeaponCatalogMeta, WeaponCatalogMeta] = shouldRunThreeEngagement
    ? [slot1Weapon, slot2EngagementWeapon, slot3Weapon]
    : shouldRunThreePosts
      ? [activePostMeta, activePostMeta, activePostMeta]
      : shouldRunTwoPostsOneEngage
        ? [slot1Weapon, activePostMeta, activePostMeta]
        : [slot1Weapon, activePostMeta, slot3Weapon];

  const roleLabels: [string, string, string] = [
    "Đăng trước mở màn · 18:30 tối Mỹ",
    "Đăng giữa ngày đón sóng · 07:00 sáng Mỹ",
    "Đăng sau khóa sổ · 09:30 sáng Mỹ",
  ];

  const buildSlotRationale = (slotIdx: 0 | 1 | 2, meta: WeaponCatalogMeta): string => {
    const perf = weaponRows.find((r) => r.code === meta.code);
    const isPost = !meta.isEngagementWeapon;
    if (shouldRunThreeEngagement) {
      return isReachStalledCooldown
        ? `Chế độ 3 Bài Tương tác hồi Reach: tạm ngắt bài dài/link để dồn 3 vũ khí tương tác khác nhau kích nổ lại đề xuất Facebook.`
        : `Chế độ 3 Bài Tương tác kích sóng đầu: TB hiện tại (${avgReactions} thích/bài) còn thấp nên dồn 3 định dạng phản xạ nhanh để mở khóa Suggested for you.`;
    }
    if (shouldRunThreePosts) {
      return isLinkReady
        ? `Chế độ 3 Bài Post đỉnh sóng: Page đang bùng nổ (${breakoutPostsCount} bài ≥ 500 thích, TB ${avgReactions.toLocaleString("en-US")} thích) nên khai thác tối đa 3 Bài Post gắn Link Blog ở 3 góc câu chuyện khác nhau.`
        : `Chế độ 3 Bài Post kể chuyện: tệp fan Mỹ của Page phản hồi cực mạnh với bài đọc sâu (TB ${storyZeroAvgReactions.toLocaleString("en-US")} thích) nên đẩy 3 câu chuyện khác nhau để bứt tốc đề xuất.`;
    }
    if (shouldRunTwoPostsOneEngage) {
      if (!isPost) {
        return perf && perf.trackedPosts > 0
          ? `Cơ cấu 1 Tương tác + 2 Bài Post: mở màn 07:30 bằng vũ khí kéo tương tác mạnh (TB ${perf.avgReactions.toLocaleString("en-US")} thích) để bơm đà Reach cho 2 Bài Post phía sau.`
          : "Cơ cấu 1 Tương tác + 2 Bài Post: mở màn 07:30 kích sóng tương tác phản xạ nhanh làm bệ phóng cho 2 Bài Post khung sáng Mỹ.";
      }
      return isLinkReady
        ? `Cơ cấu 1 Tương tác + 2 Bài Post: Page đang ở Mốc 3 khỏe (${breakoutPostsCount} bài ≥ 500 thích, TB ${avgReactions.toLocaleString("en-US")} thích) nên khai thác 2 Bài Post gắn Link Blog vào khung sáng Mỹ (${slotIdx === 1 ? "07:00" : "09:30"} Mỹ).`
        : "Cơ cấu 1 Tương tác + 2 Bài Post (0-Link): tận dụng tệp fan thích đọc sâu với 2 câu chuyện trọn vẹn không trùng nhân vật.";
    }
    if (!isPost) {
      return perf && perf.trackedPosts > 0
        ? `Cơ cấu 2 Tương tác + 1 Bài Post: dạng này đạt TB ${perf.avgReactions.toLocaleString("en-US")} thích trên Page — giữ lửa Reach ở ${slotIdx === 0 ? "đầu ngày (18:30 tối Mỹ)" : "cuối ngày (09:30 sáng Mỹ)"}.`
        : slotIdx === 0
          ? "Cơ cấu 2 Tương tác + 1 Bài Post: mở màn ca 07:30 VN (18:30 tối Mỹ) kích phản xạ 1 giây mồi đà đề xuất cho bài giữa ngày."
          : "Cơ cấu 2 Tương tác + 1 Bài Post: khóa sổ ca 22:30 VN (09:30 sáng Mỹ) bằng định dạng khác hoàn toàn Bài #1 để nuôi thảo luận xuyên đêm.";
    }
    return isLinkReady
      ? `Cơ cấu 2 Tương tác + 1 Bài Post: Page đạt Mốc 2 (${breakoutPostsCount} bài ≥ 500 thích) — mở 1 Bài Post gắn Link Blog ở Comment #1 khung 07:00 sáng Mỹ, có 2 bài Tương tác bảo vệ Reach.`
      : "Cơ cấu 2 Tương tác + 1 Bài Post: kẹp 1 Bài Post kể chuyện trọn vẹn 0-Link vào khung 07:00 sáng Mỹ để luyện thói quen đọc sâu.";
  };

  const nextDaySlots: FacebookNextDaySlotPlan[] = ([0, 1, 2] as const).map((idx) => {
    const slotNumber = (idx + 1) as 1 | 2 | 3;
    const meta = slotMetas[idx];
    const isSlotLink = meta.code === FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK;
    return {
      slotNumber,
      postCategory: resolveWeaponRoleCategory(meta.code, isSlotLink),
      postSequenceRole: roleLabels[idx],
      timeVn: FB_STRATEGY_CONSTANTS.DAILY_SLOTS_VN[idx],
      timeUtc: FB_STRATEGY_CONSTANTS.DAILY_SLOTS_UTC[idx],
      isLinkSlot: isSlotLink,
      weaponCode: meta.code,
      weaponTitle: meta.name,
      imageSourceMode: meta.imageSourceMode,
      visualSpec: meta.buildVisualSpec(subjectLabel),
      captionSpec: meta.buildCaptionSpec(subjectLabel),
      comment1Spec: meta.buildCommentSpec(subjectLabel, linkDomainHint),
      rationale: buildSlotRationale(idx, meta),
    };
  });

  const aiPostsAll = sortedPosts.filter((post) => isEffectiveAiImagePost(post));
  const aiExplicitTaggedPosts = sortedPosts.filter((post) => post.isAiImage === true).length;
  const realPostsAll = sortedPosts.filter(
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

  const dailyMixSummary = summarizeDailySlotsMix(nextDaySlots).label;

  return {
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
  AI_GENERATED: "ẢNH AI 4:5 (Tối đa 1 bài AI/ngày · Xoay vòng câu hỏi tự nhiên tránh lặp HIT A BIG YES · Font Candara Bold Sentence Case)",
  FB_NATIVE_COLOR: "PHÔNG NỀN MÀU GỐC FACEBOOK (0% tải file ảnh .png, ≤ 115 ký tự)",
};

export function buildSingleAiSlotBriefMarkdown(page: FacebookPage, slot: FacebookAiMarketingSlotPlan): string {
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
  const isAiSlot = slot.imageSourceMode === "AI_GENERATED";
  const lines = [
    `# LỆNH SẢN XUẤT BÀI #${slot.slotNumber} (${slot.timeVn} VN / ${slot.timeUtc}) — ${page.name}`,
    `- **Phân loại bài:** ${roleName}`,
    `- **Thứ tự & Vai trò chiến thuật:** ${slot.postSequenceRole}`,
    `- **Chế độ Link:** ${slot.isLinkSlot ? "THẢ BÌNH LUẬN MỞ BÁT @followers Ở PHÚT 0 (GIỮ 0-LINK QUA VÒNG 15 PHÚT ĐẦU) -> SAU 10–15 PHÚT MỚI THẢ LINK BLOG SẠCH 2 DÒNG (Tuyệt đối 0% từ nhắc đến link/comments trên Caption)" : '100% 0-LINK (Xóa sạch thư mục blog/, đặt blog.status = "none")'}`,
    `- **Vũ khí chuẩn Skill 35 Page:** ${slot.weaponTitle} (${slot.weaponCode})`,
    `- **Nguồn hình ảnh bắt buộc:** ${AI_SLOT_IMAGE_MODE_LABELS[slot.imageSourceMode]}${photoCountNote} · **Ghi vào \`post.json\`:** \`"isAiImage": ${isAiSlot ? "true" : "false"}\``,
    `- **Chủ đề & Góc đánh tâm lý (Hook):** ${slot.topicAndHookAngle}`,
    `- **Lý do xếp ở vị trí này:** ${slot.whyOrderAndTiming}`,
    `- **Chỉ đạo sản xuất Hình ảnh (1080×1350 · 4:5):** ${slot.visualDirection}`,
    `- **Chỉ đạo viết Caption thu hút:** ${slot.captionDirection}`,
    ...(slot.curiosityGapHook ? [`- **Phân vai Tóm tắt minh bạch trên FB → Chiều sâu trên Blog (Chuẩn Luật Meta):** ${slot.curiosityGapHook}`] : []),
    ...(slot.debateClosingQuestion && !isDebateQuestionRedundantInCaption(slot.debateClosingQuestion, slot.sampleEnglishCaption)
      ? [`- **Câu hỏi thảo luận cuối bài (Giữ bình luận 15 phút đầu):** ${slot.debateClosingQuestion}`]
      : []),
    `- **Caption tiếng Anh mẫu định hướng:**`,
    slot.sampleEnglishCaption,
    ...(slot.isLinkSlot && linkComments
      ? [
          `- **Quy trình 2 Bình luận chống bóp Reach:** ${slot.firstCommentDirection}`,
          `- **Bước 1 — Phút 0 (Mở bát @followers giữ bài ở dạng 0-Link qua vòng kiểm duyệt đầu):**`,
          linkComments.minuteZeroSeedComment,
          `- **Bước 2 — Sau 10–15 phút có tương tác đầu (Thả Link Blog sạch 2 dòng · Nếu lên lịch tự động thì kèm cả 2 bình luận):**`,
          linkComments.delayedLinkComment,
        ]
      : [
          `- **Chỉ đạo Comment #1 mở bát:** ${slot.firstCommentDirection}`,
          `- **Comment #1 mẫu:**`,
          slot.sampleFirstComment,
        ]),
    ...(slot.isLinkSlot && slot.blogTopicAndAngle
      ? [`- **Cấu trúc Bài Blog 700–950 từ & Khớp kỳ vọng 3 giây đầu (Above-the-fold không đặt Ads che màn hình đầu, ~70 từ/ads, 4 ảnh thật 1280×720):** ${slot.blogTopicAndAngle}`]
      : []),
    ...(slot.isLinkSlot && slot.blogReadNextSuggestion
      ? [`- **Vòng lặp giữ chân đọc bài thứ 2 trên Web (Internal Recirculation / Read Next):** ${slot.blogReadNextSuggestion}`]
      : []),
  ];
  return `${lines.join("\n").trim()}\n`;
}

export function buildSingleSlotStrategyMarkdown(page: FacebookPage, slot: FacebookNextDaySlotPlan): string {
  return [
    `# KẾ HOẠCH BÀI #${slot.slotNumber} (${slot.timeVn} VN) — ${page.name}`,
    `- **Hình thức:** ${slot.weaponTitle} (${slot.isLinkSlot ? "Được gắn link Web ở bình luận đầu tiên" : "Không gắn link"})`,
    `- **Làm ảnh:** ${slot.visualSpec}`,
    `- **Viết nội dung:** ${slot.captionSpec}`,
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
    "## 1. Kết luận thời điểm gắn Link Web",
    `- **Mã trạng thái:** ${report.linkReadiness} (Tích lũy 7 ngày gần nhất: ${report.breakoutPostsCount}/2 bài ≥ ${FB_STRATEGY_CONSTANTS.BREAKOUT_REACTION_MIN} lượt thích · Tổng lịch sử: ${report.allTimeBreakoutPostsCount} bài)`,
    `- **Kết luận:** ${report.linkReadinessSummary}`,
    `- **Hướng dẫn gắn link:** ${report.whenToOpenLinkAdvice}`,
    "",
    "## 2. Kế hoạch 3 bài đăng ngày tiếp theo (Áp dụng chuẩn Skill 35 Page)",
    `- **Cơ cấu đề xuất theo số liệu Page:** **${report.dailyMixSummary}**`,
    "",
    ...report.nextDaySlots.flatMap((slot) => [
      `### Bài #${slot.slotNumber} — ${slot.timeVn} VN · [${slot.postCategory === "POST" ? "BÀI POST" : "BÀI TƯƠNG TÁC"}] (${slot.isLinkSlot ? "ĐẶT LINK WEB Ở BÌNH LUẬN ĐẦU TIÊN" : "KHÔNG GẮN LINK"})`,
      `- **Kiểu bài:** ${slot.weaponTitle}`,
      `- **Hình ảnh:** ${slot.visualSpec}`,
      `- **Nội dung chữ (Caption):** ${slot.captionSpec}`,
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
