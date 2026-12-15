import { FB_STRATEGY_CONSTANTS, FB_VIA_SCAN, FB_VIA_UI } from "../../../constants/facebookVia.js";
import type { FacebookMetricsScanRange, FacebookPage, FacebookPost, FacebookPostMetrics } from "../../../types/facebookVia";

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
}

export interface FacebookNextDaySlotPlan {
  slotNumber: 1 | 2 | 3;
  timeVn: string;
  timeUtc: string;
  isLinkSlot: boolean;
  weaponCode: FacebookWeaponCode;
  weaponTitle: string;
  visualSpec: string;
  captionSpec: string;
  comment1Spec: string;
  rationale: string;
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
  weaponRows: FacebookWeaponPerformanceRow[];
  auditFindings: FacebookStrategyAuditFinding[];
  nextDaySlots: FacebookNextDaySlotPlan[];
  postWeaponsByFolder: Record<string, { code: FacebookWeaponCode; shortTag: string; name: string }>;
}

interface WeaponCatalogMeta {
  code: FacebookWeaponCode;
  shortTag: string;
  name: string;
  benchmarkLabel: string;
  isEngagementWeapon: boolean;
  priorityRank: number;
  buildVisualSpec: (subject: string) => string;
  buildCaptionSpec: (subject: string) => string;
  buildCommentSpec: (subject: string) => string;
}

const WEAPON_CATALOG: readonly WeaponCatalogMeta[] = [
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_W3,
    shortTag: "Điểm danh fan",
    name: "Ảnh điện ảnh điểm danh fan trung thành",
    benchmarkLabel: "Kỳ vọng thực tế: 1.600 – 3.300+ lượt thích · Dễ kéo bình luận nhất",
    isEngagementWeapon: true,
    priorityRank: 1,
    buildVisualSpec: (subject) =>
      `Ảnh dọc 4:5 chân thực của ${subject}, phần dưới phủ nền tối nhẹ và đặt dòng chữ điểm danh những ai vẫn luôn ủng hộ ${subject}.`,
    buildCaptionSpec: (subject) =>
      `Chỉ viết gọn 1 dòng gồm 2–3 hashtag quen thuộc của cộng đồng ${subject} để người xem tập trung đọc chữ trên ảnh.`,
    buildCommentSpec: (subject) =>
      `@followers Checking in! Drop your city or state below if you're still riding with ${subject} for life! 👇❤️`,
  },
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_W1,
    shortTag: "Cầm bảng hỏi",
    name: "Ảnh nhân vật cầm bảng giấy hỏi trực tiếp",
    benchmarkLabel: "Kỳ vọng thực tế: 1.300 – 4.200+ lượt thích · Tạo phản hồi rất nhanh",
    isEngagementWeapon: true,
    priorityRank: 2,
    buildVisualSpec: (subject) =>
      `Ảnh chân dung 4:5 ấm áp: ${subject} nhìn thẳng, cầm bảng giấy trắng ghi câu hỏi ngắn dễ trả lời (ví dụ: "Bạn còn nhớ / yêu thích ${subject} chứ?").`,
    buildCaptionSpec: (subject) =>
      `1 câu hỏi ngắn gọn dưới 18 từ gợi kỷ niệm đẹp với ${subject}, thêm 1–2 biểu tượng cảm xúc.`,
    buildCommentSpec: (subject) =>
      `@followers Always and forever! ❤️ Share your honest answer or favorite memory of ${subject} below! 👇`,
  },
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_W2,
    shortTag: "Ghép 3 ảnh",
    name: "Ghép 3 ảnh thật sắc nét (không chèn chữ)",
    benchmarkLabel: "Kỳ vọng thực tế: 1.200 – 3.100+ lượt thích · Facebook ưu tiên phân phối",
    isEngagementWeapon: true,
    priorityRank: 3,
    buildVisualSpec: (subject) =>
      `Khung dọc 4:5 ghép 3 ảnh thật đẹp nhất của ${subject} (1 ảnh dọc lớn bên trái + 2 ảnh vuông bên phải), rõ khuôn mặt, không chèn bất kỳ chữ nào lên ảnh.`,
    buildCaptionSpec: (subject) =>
      `1 câu kêu gọi ngắn gọn để fan thả tim hoặc bấm YES ủng hộ ${subject}.`,
    buildCommentSpec: (subject) =>
      `@followers YES FOREVER! ❤️ Drop a YES below if ${subject} will always have a special place in your heart! 👇`,
  },
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_W5,
    shortTag: "Bình chọn / Thảo luận",
    name: "Ảnh tin nóng hoặc bảng chọn phương án thảo luận",
    benchmarkLabel: "Kỳ vọng thực tế: Hút bình luận tranh luận hai chiều sôi nổi",
    isEngagementWeapon: true,
    priorityRank: 4,
    buildVisualSpec: (subject) =>
      `Ảnh dọc 4:5 đặt câu hỏi thảo luận trực diện ("Thật lòng nhé...") hoặc bảng 9 ô A–I để fan chọn ra 3 khoảnh khắc đáng nhớ nhất của ${subject}.`,
    buildCaptionSpec: (subject) =>
      `Câu hỏi mời fan chọn 1 phương án yêu thích nhất liên quan đến ${subject}.`,
    buildCommentSpec: (subject) =>
      `@followers Tough choice! I'm picking mine first — what are your top picks for ${subject}? Let's hear it below! 👇🔥`,
  },
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_W4,
    shortTag: "Chữ nền màu",
    name: "Bài chữ ngắn trên phông nền màu có sẵn của Facebook",
    benchmarkLabel: "Kỳ vọng thực tế: Hiển thị chữ to nổi bật trên bảng tin, không dùng file ảnh",
    isEngagementWeapon: true,
    priorityRank: 5,
    buildVisualSpec: () =>
      "Không tải ảnh lên — chọn trực tiếp ô phông nền màu nổi bật của Facebook khi đăng bài để chữ hiển thị to và rõ.",
    buildCaptionSpec: (subject) =>
      `1 câu hỏi thật ngắn gọn (tối đa 115 ký tự): "Nếu chỉ được chọn MỘT điều gắn với ${subject} mãi mãi, bạn chọn gì?".`,
    buildCommentSpec: (subject) =>
      `@followers Mine is locked in! Drop yours in the comments and let's see which ${subject} favorite wins! 👇`,
  },
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK,
    shortTag: "Kể chuyện",
    name: "Bài kể chuyện cảm xúc (chưa gắn link Web)",
    benchmarkLabel: "Giữ chân người đọc lâu hơn để Page nhanh được Facebook đề xuất",
    isEngagementWeapon: false,
    priorityRank: 6,
    buildVisualSpec: (subject) =>
      `Ghép 2 ảnh thật giàu cảm xúc của ${subject} mở rộng hết khung 4:5, không chèn chữ lên ảnh.`,
    buildCaptionSpec: (subject) =>
      `Mở đầu bằng một con số hoặc câu nói ấn tượng về ${subject}; chia thành 4–5 đoạn ngắn dễ đọc (mỗi đoạn 1–2 câu), kết bằng câu hỏi gợi suy nghĩ.`,
    buildCommentSpec: (subject) =>
      `Viết 1 bình luận chia sẻ cảm nhận chân thành về câu chuyện của ${subject} để mở đầu cuộc trò chuyện (không đặt link).`,
  },
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK,
    shortTag: "Bài gắn link Web",
    name: "Bài kể chuyện + đặt link Web ở bình luận đầu tiên",
    benchmarkLabel: "Kéo lượt đọc sang Website an toàn sau khi Page đã có tương tác mạnh",
    isEngagementWeapon: false,
    priorityRank: 7,
    buildVisualSpec: (subject) =>
      `Ảnh dọc 4:5 gợi sự tò mò hoặc ghép 2 ảnh thật về ${subject} (tuyệt đối không dán link trực tiếp lên bài chính).`,
    buildCaptionSpec: (subject) =>
      `Mở đầu hấp dẫn về ${subject}, kể 4–5 đoạn ngắn tạo điểm lửng tự nhiên để người đọc muốn xem tiếp chi tiết ở phần bình luận.`,
    buildCommentSpec: () =>
      `Read more:\nhttps://dailynotes.blogbio.app/...`,
  },
  {
    code: FB_STRATEGY_CONSTANTS.WEAPON_REEL,
    shortTag: "Video / Reel",
    name: "Bài Video / Reel ngắn",
    benchmarkLabel: "Không khuyến khích — nên ưu tiên bài Ảnh để giữ tệp thích đọc bài viết",
    isEngagementWeapon: false,
    priorityRank: 8,
    buildVisualSpec: () => "Tạm ngưng đăng Video/Reel trong giai đoạn nuôi tệp độc giả.",
    buildCaptionSpec: () => "Chuyển sang các dạng bài Ảnh 4:5 hoặc chữ nền màu ở trên.",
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
  const paragraphCount = caption.split(/\r?\n\s*\r?\n/).filter((block) => Boolean(block.trim())).length;

  if (paragraphCount >= 3 || caption.length > 260) {
    return FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK;
  }
  if (
    post.assets.length === 0 ||
    /nền màu|colored status|background status/.test(combinedLower) ||
    (caption.length > 0 && caption.length <= FB_STRATEGY_CONSTANTS.COLORED_STATUS_MAX_CHARS && /only (?:listen to|keep|pick|choose) one\b/i.test(caption))
  ) {
    return FB_STRATEGY_CONSTANTS.WEAPON_W4;
  }
  if (
    /check\s*in\b|checking\s*in\s*from|fair-weather|fair weather|still riding with|loyal for life/.test(combinedLower) ||
    (/^#[a-z0-9_#\s]+$/i.test(caption) && caption.length <= 80)
  ) {
    return FB_STRATEGY_CONSTANTS.WEAPON_W3;
  }
  if (/holding sign|cầm bảng|bảng giấy|be honest with me|did you love my|do i still have fans|rate my/.test(combinedLower)) {
    return FB_STRATEGY_CONSTANTS.WEAPON_W1;
  }
  if (/be honest:|do you still support|breaking|just in|1,000 comments|pick 3|choose 3|a[–-]i\b|grid/.test(combinedLower)) {
    return FB_STRATEGY_CONSTANTS.WEAPON_W5;
  }
  return FB_STRATEGY_CONSTANTS.WEAPON_W2;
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
    ? `Tương tác 2 ngày gần nhất đang chững lại dưới ${FB_STRATEGY_CONSTANTS.STALL_REACTION_MAX} lượt thích/bài. Áp dụng mẹo từ 35 Page: tạm ngắt Link 1–2 ngày (chạy lại 100% 0-Link) để thuật toán Facebook đẩy đề xuất lên lại ngay.`
    : linkReadiness === FB_STRATEGY_CONSTANTS.READINESS_READY
      ? breakoutPostsCount >= FB_STRATEGY_CONSTANTS.BREAKOUT_POSTS_IDEAL
        ? `Page đã đạt Mốc 3 ổn định với ${breakoutPostsCount} bài ≥ ${FB_STRATEGY_CONSTANTS.BREAKOUT_REACTION_MIN} thích trong 7 ngày gần nhất (trung bình ${avgReactions.toLocaleString("en-US")} thích/bài). Chạy đều mỗi ngày: 2 bài kéo tương tác 0-Link (07:30 & 22:30) + 1 bài kể chuyện gắn Link Blog ở Comment #1 (20:00).`
        : `Page đã đạt Mốc 2 với ${breakoutPostsCount} bài ≥ ${FB_STRATEGY_CONSTANTS.BREAKOUT_REACTION_MIN} thích tích lũy trong 3–7 ngày gần nhất (trung bình ${avgReactions.toLocaleString("en-US")} thích/bài). Bắt đầu mở thử 1 bài gắn Link Blog ở Comment #1 khung 20:00 giữa ngày, giữ 2 bài 0-Link (07:30 & 22:30).`
      : linkReadiness === FB_STRATEGY_CONSTANTS.READINESS_WARMING
        ? hasFarApartOldBreakouts
          ? `Page từng có ${allTimeBreakoutPostsCount} bài ≥ 500 thích trước đây nhưng cách quá 7 ngày (trong 7 ngày gần nhất mới có ${breakoutPostsCount}/2 bài ≥ 500 thích). Cần thêm ${remainingBreakoutNeeded} bài ≥ 500 thích trong 3–7 ngày gần nhất để mở Link an toàn.`
          : breakoutPostsCount === 1
            ? `Page đang ở Mốc 1 (1 bài ≥ 500 thích trong 7 ngày gần nhất — Facebook vừa mở khóa đề xuất lần đầu). Vẫn giữ 100% 0-Link và cần thêm 1 bài ≥ 500 thích trong vòng 3–7 ngày để lên Mốc 2 mở Link.`
            : `Tương tác đang tăng (trung bình ${avgReactions.toLocaleString("en-US")} thích/bài). Cần tích lũy đủ 2 bài ≥ 500 thích trong vòng 3–7 ngày gần nhất (không cần liên tiếp trong 1 ngày) để mở gắn Link Web.`
        : trackedCount === 0
          ? "Chưa có số liệu từ các bài đã đăng nên hệ thống tạm giữ chế độ an toàn: chưa gắn link Web. Bạn hãy bấm 'Quét bài mới' hoặc chuyển sang mục '2. Dán link & Lấy số liệu' để đọc tương tác."
          : `Hiện trung bình đạt ${avgReactions.toLocaleString("en-US")} lượt thích/bài, chưa có bài nào vượt mốc 500 thích trong 7 ngày gần nhất. Giai đoạn này giữ 100% 0-Link để nuôi mở khóa đề xuất.`;

  const whenToOpenLinkAdvice = isReachStalledCooldown
    ? "Cách hồi Reach nhanh (Mẹo 35 Page): Tạm ngắt Link 1–2 ngày (chạy 3 bài 0-Link/ngày), ngay khi bài kéo tương tác bật lên trên 200–500 thích trở lại thì mở lại Link ở ca 20:00."
    : linkReadiness === FB_STRATEGY_CONSTANTS.READINESS_READY
      ? "Cách đăng bài có link: Hai bài Sáng (07:30) và Đêm (22:30) giữ 100% 0-Link để giữ lửa Reach; chỉ đặt Link Blog duy nhất ở bình luận đầu tiên (Comment #1) của bài Kể chuyện khung 20:00 giữa ngày."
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
  Array.from(linkPostsByDay.entries()).forEach(([dayKey, orders]) => {
    if (orders.length > 1) {
      auditFindings.push({
        id: `duplicate-link-day-${dayKey}`,
        severity: "critical",
        title: `Ngày ${dayKey} đang có ${orders.length} bài cùng gắn link Web (${orders.map((n) => `Bài ${String(n).padStart(3, "0")}`).join(", ")})`,
        detail: "Mỗi ngày chỉ nên gắn link Web tối đa 1 bài vào ca 20:00 giữa ngày. Hai bài 07:30 và 22:30 nên để thuần 0-Link kéo tương tác.",
      });
    }
  });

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

  if (auditFindings.length === 0) {
    auditFindings.push({
      id: "all-compliant",
      severity: "ok",
      title: "Lịch bài và cách vận hành Page đang rất chuẩn!",
      detail: "Các bài xoay vòng đa dạng không bị trùng lặp, bình luận đầu tiên có @followers và kiểm soát thời điểm gắn link Web hợp lý.",
    });
  }

  const engagementCandidates = WEAPON_CATALOG.filter((item) => item.isEngagementWeapon);
  const recentEngagementCodes = engagementSequence.slice(-2).map((item) => item.code);
  const lastEngagementCode = recentEngagementCodes[recentEngagementCodes.length - 1] ?? null;

  const rankedEngagementWeapons = [...engagementCandidates].sort((a, b) => {
    const rowA = weaponRows.find((r) => r.code === a.code);
    const rowB = weaponRows.find((r) => r.code === b.code);
    const scoreA = (rowA?.trackedPosts ? rowA.avgReactions : 0) + (6 - a.priorityRank) * 25;
    const scoreB = (rowB?.trackedPosts ? rowB.avgReactions : 0) + (6 - b.priorityRank) * 25;
    return scoreB - scoreA;
  });

  const slot1Weapon =
    rankedEngagementWeapons.find((item) => item.code !== lastEngagementCode && !recentEngagementCodes.includes(item.code)) ||
    rankedEngagementWeapons.find((item) => item.code !== lastEngagementCode) ||
    rankedEngagementWeapons[0];

  const slot3Weapon =
    rankedEngagementWeapons.find((item) => item.code !== slot1Weapon.code && item.code !== lastEngagementCode) ||
    rankedEngagementWeapons.find((item) => item.code !== slot1Weapon.code) ||
    rankedEngagementWeapons[1];

  const slot1Perf = weaponRows.find((r) => r.code === slot1Weapon.code);
  const slot3Perf = weaponRows.find((r) => r.code === slot3Weapon.code);
  const isMiddaySlot2Link = linkReadiness === FB_STRATEGY_CONSTANTS.READINESS_READY;
  const slot2StoryMeta = WEAPON_META_MAP.get(
    isMiddaySlot2Link ? FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK : FB_STRATEGY_CONSTANTS.WEAPON_STORY_0LINK,
  )!;

  const nextDaySlots: FacebookNextDaySlotPlan[] = [
    {
      slotNumber: 1,
      timeVn: FB_STRATEGY_CONSTANTS.DAILY_SLOTS_VN[0],
      timeUtc: FB_STRATEGY_CONSTANTS.DAILY_SLOTS_UTC[0],
      isLinkSlot: false,
      weaponCode: slot1Weapon.code,
      weaponTitle: slot1Weapon.name,
      visualSpec: slot1Weapon.buildVisualSpec(subjectLabel),
      captionSpec: slot1Weapon.buildCaptionSpec(subjectLabel),
      comment1Spec: slot1Weapon.buildCommentSpec(subjectLabel),
      rationale:
        slot1Perf && slot1Perf.trackedPosts > 0
          ? `Đang mang về trung bình ${slot1Perf.avgReactions.toLocaleString("en-US")} lượt thích trên Page và khác kiểu với bài vừa đăng.`
          : "Kéo tương tác 0-Link mở màn ca Sáng 07:30 và không trùng với kiểu bài liền trước.",
    },
    {
      slotNumber: 2,
      timeVn: FB_STRATEGY_CONSTANTS.DAILY_SLOTS_VN[1],
      timeUtc: FB_STRATEGY_CONSTANTS.DAILY_SLOTS_UTC[1],
      isLinkSlot: isMiddaySlot2Link,
      weaponCode: slot2StoryMeta.code,
      weaponTitle: slot2StoryMeta.name,
      visualSpec: slot2StoryMeta.buildVisualSpec(subjectLabel),
      captionSpec: slot2StoryMeta.buildCaptionSpec(subjectLabel),
      comment1Spec: slot2StoryMeta.buildCommentSpec(subjectLabel),
      rationale: isReachStalledCooldown
        ? "Tạm chạy bài kể chuyện 0-Link trong 1–2 ngày để hồi Reach sau khi tương tác chững dưới 100 thích."
        : isMiddaySlot2Link
          ? `Page đã tích lũy ${breakoutPostsCount} bài ≥ 500 thích trong 3–7 ngày gần nhất nên mở gắn Link Blog ở Comment #1 khung 20:00 giữa ngày.`
          : "Kẹp bài kể chuyện 0-Link ở khung 20:00 giữa ngày để giữ chân người đọc và nuôi đề xuất (chờ đủ 2 bài ≥ 500 thích trong 3–7 ngày).",
    },
    {
      slotNumber: 3,
      timeVn: FB_STRATEGY_CONSTANTS.DAILY_SLOTS_VN[2],
      timeUtc: FB_STRATEGY_CONSTANTS.DAILY_SLOTS_UTC[2],
      isLinkSlot: false,
      weaponCode: slot3Weapon.code,
      weaponTitle: slot3Weapon.name,
      visualSpec: slot3Weapon.buildVisualSpec(subjectLabel),
      captionSpec: slot3Weapon.buildCaptionSpec(subjectLabel),
      comment1Spec: slot3Weapon.buildCommentSpec(subjectLabel),
      rationale:
        slot3Perf && slot3Perf.trackedPosts > 0
          ? `Đạt trung bình ${slot3Perf.avgReactions.toLocaleString("en-US")} lượt thích/bài — giữ 0-Link ca 22:30 để giữ lửa Reach cho ngày hôm sau.`
          : "Kéo tương tác 0-Link khóa sổ ca Đêm 22:30 (khác hoàn toàn định dạng ca Sáng 07:30) để giữ lửa Reach.",
    },
  ];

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
    weaponRows,
    auditFindings,
    nextDaySlots,
    postWeaponsByFolder,
  };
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
    ...report.nextDaySlots.flatMap((slot) => [
      `### Bài #${slot.slotNumber} — ${slot.timeVn} VN (${slot.isLinkSlot ? "ĐẶT LINK WEB Ở BÌNH LUẬN ĐẦU TIÊN" : "KHÔNG GẮN LINK"})`,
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
