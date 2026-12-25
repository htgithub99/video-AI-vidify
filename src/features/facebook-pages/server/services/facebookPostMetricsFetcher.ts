import { FB_VIA_BROWSER, FB_VIA_ERRORS, FB_VIA_UI } from "../../../../constants/facebookVia.js";
import type {
  FacebookDetectedAttachmentType,
  FacebookPostMetrics,
  FacebookPostMetricsInsights,
  FacebookReactionBreakdown,
} from "../../../../types/facebookVia";
import { evaluateUrlInIsolatedPublicBrowser } from "./facebookBrowserService.js";
import {commentSignals} from "../../lib/commentSignals.js";

export interface ParsedFacebookEngagementCounts {
  reach: number;
  reactions: number;
  comments: number;
  shares: number;
  linkClicks: number;
  matchedAny: boolean;
  missing?: FacebookPostMetrics['missing'];
  reachKnown?: boolean;
  clicksKnown?: boolean;
  insights?: FacebookPostMetricsInsights;
}

export function validateFacebookPostUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) throw new Error(FB_VIA_ERRORS.POST_URL_REQUIRED);
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw new Error(FB_VIA_ERRORS.POST_URL_INVALID_FB);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(FB_VIA_ERRORS.POST_URL_INVALID_FB);
  }
  const host = parsed.hostname.toLowerCase();
  const isAllowed = FB_VIA_BROWSER.FB_ALLOWED_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
  if (!isAllowed) throw new Error(FB_VIA_ERRORS.POST_URL_INVALID_FB);
  return parsed.toString();
}

export function extractFacebookGraphPostId(normalizedUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(normalizedUrl);
  } catch {
    return "";
  }
  const storyFbid = parsed.searchParams.get("story_fbid") || parsed.searchParams.get("fbid") || "";
  const pageIdParam = parsed.searchParams.get("id") || "";
  if (storyFbid && pageIdParam && /^\d+$/.test(pageIdParam) && /^\d+$/.test(storyFbid)) {
    return `${pageIdParam}_${storyFbid}`;
  }
  if (storyFbid) return storyFbid;
  const pathHit = /\/(?:posts|videos|reel|photos)\/([A-Za-z0-9._-]+)/i.exec(parsed.pathname);
  if (pathHit && pathHit[1]) return pathHit[1];
  return "";
}

export function parseCompactMetricNumber(rawToken: string): number {
  const cleaned = String(rawToken || "")
    .replace(/\u00a0/g, " ")
    .trim();
  if (!cleaned) return 0;
  const match = /^([\d.,]+)\s*(tr|k|m|b|n)?$/i.exec(cleaned);
  if (!match) return 0;
  const digitsPart = match[1];
  const suffix = (match[2] || "").toLowerCase();
  const multiplierMap: Record<string, number> = {
    k: 1_000,
    n: 1_000,
    m: 1_000_000,
    tr: 1_000_000,
    b: 1_000_000_000,
  };
  const multiplier = suffix ? (multiplierMap[suffix] ?? 1) : 1;
  if (multiplier > 1) {
    const decimalNormalized = digitsPart.replace(/,/g, ".");
    const numeric = Number(decimalNormalized);
    return Number.isFinite(numeric) && numeric >= 0 ? Math.round(numeric * multiplier) : 0;
  }
  const integerOnly = digitsPart.replace(/[.,]/g, "");
  const parsedInt = Number(integerOnly);
  return Number.isFinite(parsedInt) && parsedInt >= 0 ? Math.round(parsedInt) : 0;
}

const pickBestPatternValue = (source: string, patterns: readonly RegExp[]): { value: number; matched: boolean } => {
  let best = 0;
  let matched = false;
  patterns.forEach((pattern) => {
    const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
    const globalRegex = new RegExp(pattern.source, flags);
    let hit = globalRegex.exec(source);
    while (hit) {
      const candidateToken = hit[1] ?? hit[2] ?? "";
      const parsed = parseCompactMetricNumber(candidateToken);
      if (parsed > 0 || /^\s*0\s*$/.test(candidateToken)) {
        matched = true;
        if (parsed > best) best = parsed;
      }
      hit = globalRegex.exec(source);
    }
  });
  return { value: best, matched };
};

const decodeHtmlMetaContent = (html: string): string => {
  const metaMatches = html.match(/<meta[^>]+content=["'][^"']+["'][^>]*>/gi) ?? [];
  return metaMatches
    .map((tag) => {
      const contentHit = /content=["']([^"']+)["']/i.exec(tag);
      return contentHit ? contentHit[1] : "";
    })
    .filter(Boolean)
    .join("\n")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");
};

const JSON_REACTION_PATTERNS: readonly RegExp[] = [
  /"reaction_count"\s*:\s*\{\s*"count"\s*:\s*(\d+)/i,
  /"unified_reactors"\s*:\s*\{\s*"count"\s*:\s*(\d+)/i,
  /"reactors"\s*:\s*\{\s*"count"\s*:\s*(\d+)/i,
  /"likers"\s*:\s*\{\s*"count"\s*:\s*(\d+)/i,
  /"i18n_reaction_count"\s*:\s*"([\d.,]+\s*(?:K|M|B|N|Tr)?)"/i,
  /"reaction_count_reduced"\s*:\s*"([\d.,]+\s*(?:K|M|B|N|Tr)?)"/i,
];

const JSON_COMMENT_PATTERNS: readonly RegExp[] = [
  /"comment_rendering_instance"\s*:\s*\{\s*"comments"\s*:\s*\{\s*"total_count"\s*:\s*(\d+)/i,
  /"total_comment_count"\s*:\s*(\d+)/i,
  /"comment_count"\s*:\s*\{\s*"total_count"\s*:\s*(\d+)/i,
  /"comments"\s*:\s*\{\s*"total_count"\s*:\s*(\d+)/i,
  /"i18n_comment_count"\s*:\s*"([\d.,]+\s*(?:K|M|B|N|Tr)?)"/i,
  /"comment_count_reduced"\s*:\s*"([\d.,]+\s*(?:K|M|B|N|Tr)?)"/i,
];

const JSON_SHARE_PATTERNS: readonly RegExp[] = [
  /"share_count"\s*:\s*\{\s*"count"\s*:\s*(\d+)/i,
  /"reshares"\s*:\s*\{\s*"count"\s*:\s*(\d+)/i,
  /"global_share_count"\s*:\s*(\d+)/i,
  /"i18n_share_count"\s*:\s*"([\d.,]+\s*(?:K|M|B|N|Tr)?)"/i,
  /"share_count_reduced"\s*:\s*"([\d.,]+\s*(?:K|M|B|N|Tr)?)"/i,
];

const JSON_REACH_PATTERNS: readonly RegExp[] = [
  /"post_impressions_unique"\s*:\s*(\d+)/i,
  /"organic_reach"\s*:\s*(\d+)/i,
  /"people_reached"\s*:\s*(\d+)/i,
  /"post_reach"\s*:\s*(\d+)/i,
  /"reach_count"\s*:\s*(\d+)/i,
];

const JSON_LINK_CLICK_PATTERNS: readonly RegExp[] = [
  /"link_clicks"\s*:\s*(\d+)/i,
  /"outbound_clicks"\s*:\s*(\d+)/i,
  /"link_click_count"\s*:\s*(\d+)/i,
];

const COMPACT_METRIC_TOKEN = String.raw`([\d.,]+(?:[ \t\u00a0]*(?:K|M|B|N|Tr)\b)?)`;

const TEXT_REACTION_PATTERNS: readonly RegExp[] = [
  new RegExp(
    String.raw`(?:^|[\n·•|])\s*(?:Like,\s*|Thích,\s*)?${COMPACT_METRIC_TOKEN}\s+(?:reactions?|likes?|lượt thích|cảm xúc)\s*(?=$|[\n·•|])`,
    "i",
  ),
  new RegExp(
    String.raw`(?:All reactions|Tất cả cảm xúc)[ \t\u00a0]*[:·\n][ \t\u00a0\n]*${COMPACT_METRIC_TOKEN}`,
    "i",
  ),
];

const TEXT_COMMENT_PATTERNS: readonly RegExp[] = [
  new RegExp(
    String.raw`(?:^|[\n·•|])\s*(?:Comment,\s*|Bình luận,\s*)?${COMPACT_METRIC_TOKEN}\s+(?:comments?|bình luận)\s*(?=$|[\n·•|])`,
    "i",
  ),
];

const TEXT_SHARE_PATTERNS: readonly RegExp[] = [
  new RegExp(
    String.raw`(?:^|[\n·•|])\s*(?:Share,\s*|Chia sẻ,\s*)?${COMPACT_METRIC_TOKEN}\s+(?:shares?|lượt chia sẻ)\s*(?=$|[\n·•|])`,
    "i",
  ),
];

const TEXT_REACH_PATTERNS: readonly RegExp[] = [
  new RegExp(
    String.raw`\b${COMPACT_METRIC_TOKEN}\s+(?:people reached|accounts reached|người tiếp cận|lượt tiếp cận)\b`,
    "i",
  ),
  new RegExp(
    String.raw`(?:Post reach|Accounts reached|People reached|Số người tiếp cận|Lượt tiếp cận bài viết)\s*[:·\n\s]+${COMPACT_METRIC_TOKEN}`,
    "i",
  ),
];

const TEXT_LINK_CLICK_PATTERNS: readonly RegExp[] = [
  new RegExp(String.raw`\b${COMPACT_METRIC_TOKEN}\s+(?:link clicks?|lượt nhấp vào liên kết)\b`, "i"),
  new RegExp(String.raw`(?:Link clicks|Lượt nhấp vào liên kết)\s*[:·\n\s]+${COMPACT_METRIC_TOKEN}`, "i"),
];

function extractMetaUrlFromHtml(html: string): string {
  const ogHit =
    /<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i.exec(html) ||
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:url["']/i.exec(html) ||
    /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i.exec(html);
  return ogHit?.[1] ? ogHit[1].replace(/&amp;/g, "&") : "";
}

function extractTargetRelayJsonScope(html: string, resolvedUrl = ""): string {
  const hasRelayMarkers =
    html.includes("subscription_target_id") ||
    html.includes("ZmVlZGJhY2s6") ||
    /"target_group"\s*:|\/groups\/\d+\/permalink\//i.test(html);

  const metaUrl = extractMetaUrlFromHtml(html);
  const urlCandidates = [metaUrl, resolvedUrl].filter(Boolean);

  let targetSubscriptionId = "";
  const apiPermalinkHit = /"subscription_target_id"\s*:\s*"(\d+)"[^{]{0,180}"comment_list_renderer"\s*:\s*\{\s*"__typename"\s*:\s*"XFBCommentListRendererForCommentsAPIPermalink"/.exec(
    html,
  );
  if (apiPermalinkHit?.[1]) {
    targetSubscriptionId = apiPermalinkHit[1];
  }

  if (!targetSubscriptionId) {
    for (const candidate of urlCandidates) {
      const numericTailHit =
        /\/(?:posts|videos|reel|photos)\/(?:[^/?#]+\/)?(\d+)\/?(?:[?#]|$)/i.exec(candidate) ||
        /[?&](?:story_fbid|fbid)=(\d+)(?:&|$)/i.exec(candidate);
      if (numericTailHit?.[1]) {
        targetSubscriptionId = numericTailHit[1];
        break;
      }
    }
  }

  if (!hasRelayMarkers && !targetSubscriptionId) {
    return html;
  }

  if (!targetSubscriptionId) {
    const firstSubHit = /"subscription_target_id"\s*:\s*"(\d+)"/.exec(html);
    if (firstSubHit?.[1]) targetSubscriptionId = firstSubHit[1];
  }

  const feedbackIdsB64 = new Set<string>();
  urlCandidates.forEach((candidate) => {
    const pfbidMatches = candidate.match(/pfbid[A-Za-z0-9]+/g) ?? [];
    pfbidMatches.forEach((pfbid) => {
      feedbackIdsB64.add(Buffer.from(`feedback:${pfbid}`, "utf8").toString("base64"));
    });
  });

  if (targetSubscriptionId) {
    feedbackIdsB64.add(Buffer.from(`feedback:${targetSubscriptionId}`, "utf8").toString("base64"));
    const subNeedle = `"subscription_target_id":"${targetSubscriptionId}"`;
    let fromIdx = 0;
    while (true) {
      const hitIdx = html.indexOf(subNeedle, fromIdx);
      if (hitIdx < 0) break;
      const nearbyBefore = html.slice(Math.max(0, hitIdx - 280), hitIdx);
      const b64Matches = nearbyBefore.match(/ZmVlZGJhY2s6[A-Za-z0-9+/=]+/g) ?? [];
      b64Matches.forEach((b64) => feedbackIdsB64.add(b64));
      fromIdx = hitIdx + subNeedle.length;
    }
  }

  const truncateAtForeignPost = (windowText: string, leadOffset: number): string => {
    const afterAnchor = windowText.slice(leadOffset);
    const foreignRegex = /"(?:subscription_target_id|post_id)"\s*:\s*"(\d+)"/g;
    let match = foreignRegex.exec(afterAnchor);
    while (match) {
      if (targetSubscriptionId && match[1] !== targetSubscriptionId) {
        const cutPos = Math.max(0, leadOffset + match.index - 80);
        return windowText.slice(0, cutPos);
      }
      match = foreignRegex.exec(afterAnchor);
    }
    return windowText;
  };

  const slices: string[] = [];
  if (targetSubscriptionId) {
    const subNeedle = `"subscription_target_id":"${targetSubscriptionId}"`;
    let fromIdx = 0;
    while (true) {
      const hitIdx = html.indexOf(subNeedle, fromIdx);
      if (hitIdx < 0) break;
      const start = Math.max(0, hitIdx - 140);
      const rawWindow = html.slice(start, Math.min(html.length, hitIdx + 3200));
      slices.push(truncateAtForeignPost(rawWindow, hitIdx - start + subNeedle.length));
      fromIdx = hitIdx + subNeedle.length;
    }

    // Support Reel / video Relay blocks keyed by shareable_url (/reel/<id>) or video_id.
    const reelAnchorNeedles = [
      `\\/reel\\/${targetSubscriptionId}`,
      `/reel/${targetSubscriptionId}`,
      `"video_id":"${targetSubscriptionId}"`,
    ];
    reelAnchorNeedles.forEach((needle) => {
      let idx = 0;
      while (true) {
        const hitIdx = html.indexOf(needle, idx);
        if (hitIdx < 0) break;
        const start = Math.max(0, hitIdx - 320);
        const rawWindow = html.slice(start, Math.min(html.length, hitIdx + 1800));
        slices.push(truncateAtForeignPost(rawWindow, hitIdx - start + needle.length));
        idx = hitIdx + needle.length;
      }
    });
  }

  feedbackIdsB64.forEach((b64) => {
    const idNeedle = `"id":"${b64}"`;
    let fromIdx = 0;
    while (true) {
      const hitIdx = html.indexOf(idNeedle, fromIdx);
      if (hitIdx < 0) break;
      const start = Math.max(0, hitIdx - 120);
      const rawWindow = html.slice(start, Math.min(html.length, hitIdx + 1200));
      slices.push(truncateAtForeignPost(rawWindow, hitIdx - start + idNeedle.length));
      fromIdx = hitIdx + idNeedle.length;
    }
  });

  if (slices.length > 0) {
    return slices.join("\n");
  }

  // Never fall back to unscoped multi-post HTML when Relay markers or a known target post ID exist,
  // otherwise "Related posts" / "Recent posts" blocks below the target post pollute comment/reaction counts.
  return hasRelayMarkers || Boolean(targetSubscriptionId) ? "" : html;
}

const FOREIGN_FEED_SECTION_BOUNDARY =
  /(?:^|\n)\s*(?:Recent posts|Related posts|Bài viết gần đây|Bài viết liên quan|Titles are generated by AI from Meta|More posts|Explore more|(?:See more|Xem thêm|More) from [^\n]+)\s*(?:\n|$)/i;

const UFI_ACTION_BAR_BOUNDARY = /\n\s*(?:Like|Thích)\s*\n\s*(?:Comment|Bình luận)(?:\s*\n|$)/i;

function isolatePrimaryPostVisibleText(rawVisibleText: string): {
  scopedText: string;
  hasCompleteUfiActionBar: boolean;
} {
  const normalized = String(rawVisibleText || "").replace(/\r\n/g, "\n");
  if (!normalized.trim()) {
    return { scopedText: "", hasCompleteUfiActionBar: false };
  }
  const foreignBoundaryMatch = FOREIGN_FEED_SECTION_BOUNDARY.exec(normalized);
  const beforeForeign = foreignBoundaryMatch
    ? normalized.slice(0, foreignBoundaryMatch.index)
    : normalized;

  const actionBarMatch = UFI_ACTION_BAR_BOUNDARY.exec(beforeForeign);
  if (!actionBarMatch) {
    return { scopedText: beforeForeign, hasCompleteUfiActionBar: false };
  }

  // Keep only the lines above the primary post's Like/Comment action bar so rendered user
  // comment bodies and any lower feed cards cannot be misparsed as post engagement counts.
  const beforeActionBar = beforeForeign.slice(0, actionBarMatch.index);
  const nonEmptyLines = beforeActionBar
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const ufiTailWindow = nonEmptyLines.slice(-8).join("\n");
  return { scopedText: ufiTailWindow, hasCompleteUfiActionBar: true };
}

const round1 = (value: number): number => Math.round(value * 10) / 10;

const FB_RELAY_REACTION_ID_MAP: Record<string, keyof FacebookReactionBreakdown> = {
  "1635855486666999": "like",
  "1678524932434102": "love",
  "613557422527858": "care",
  "115940658764963": "haha",
  "478547315650144": "wow",
  "908563459236466": "sad",
  "444813342392137": "angry",
};

const buildComputedVelocityInsights = (
  base: FacebookPostMetricsInsights,
  counts: { reactions: number; comments: number; shares: number },
  scanTimestampMs = Date.now(),
): FacebookPostMetricsInsights | undefined => {
  const next: FacebookPostMetricsInsights = { ...base };
  if (counts.reactions > 0) {
    if (counts.comments > 0) next.commentToReactionPct = round1((counts.comments / counts.reactions) * 100);
    if (counts.shares > 0) next.shareToReactionPct = round1((counts.shares / counts.reactions) * 100);
  }
  if (next.fbPublishedAt) {
    const pubMs = new Date(next.fbPublishedAt).getTime();
    if (Number.isFinite(pubMs) && pubMs > 946684800000 && pubMs <= scanTimestampMs + 300000) {
      const ageHours = Math.max(0.1, (scanTimestampMs - pubMs) / 3_600_000);
      next.ageHoursAtScan = round1(ageHours);
      if (counts.reactions > 0) next.reactionsPerHour = round1(counts.reactions / ageHours);
      if (counts.comments > 0) next.commentsPerHour = round1(counts.comments / ageHours);
    }
  }
  return Object.keys(next).length > 0 ? next : undefined;
};

function parseRelayPostDeepInsights(
  scopedHtml: string,
  fullHtml: string,
  counts: { reactions: number; comments: number; shares: number },
  scanNowMs = Date.now(),
): FacebookPostMetricsInsights | undefined {
  const base: FacebookPostMetricsInsights = {};

  const creationHit =
    /"creation_time"\s*:\s*(\d{10})\b/.exec(scopedHtml) ||
    /"publish_time"\s*:\s*(\d{10})\b/.exec(scopedHtml) ||
    (scopedHtml.length > 0 ? /"creation_time"\s*:\s*(\d{10})\b/.exec(fullHtml) : null);
  if (creationHit?.[1]) {
    const unixMs = Number(creationHit[1]) * 1000;
    if (Number.isFinite(unixMs) && unixMs > 946684800000) {
      base.fbPublishedAt = new Date(unixMs).toISOString();
    }
  }

  const breakdown: Partial<FacebookReactionBreakdown> = {};
  const edgeRegex = /"node"\s*:\s*\{\s*"id"\s*:\s*"(\d+)"[^}]*\}\s*,\s*"reaction_count"\s*:\s*(\d+)/g;
  let edgeMatch = edgeRegex.exec(scopedHtml);
  while (edgeMatch) {
    const key = FB_RELAY_REACTION_ID_MAP[edgeMatch[1]];
    const countVal = Number(edgeMatch[2]) || 0;
    if (key && countVal > 0) {
      breakdown[key] = Math.max(breakdown[key] ?? 0, countVal);
    }
    edgeMatch = edgeRegex.exec(scopedHtml);
  }
  const namedReactionRegex = /"reaction_type"\s*:\s*"(LIKE|LOVE|CARE|HAHA|WOW|SAD|ANGRY)"[^{}]{0,120}?"(?:reaction_count|count)"\s*:\s*(\d+)/gi;
  let namedMatch = namedReactionRegex.exec(scopedHtml);
  while (namedMatch) {
    const key = namedMatch[1].toLowerCase() as keyof FacebookReactionBreakdown;
    const countVal = Number(namedMatch[2]) || 0;
    if (countVal > 0) {
      breakdown[key] = Math.max(breakdown[key] ?? 0, countVal);
    }
    namedMatch = namedReactionRegex.exec(scopedHtml);
  }
  if (Object.keys(breakdown).length > 0) {
    base.reactionBreakdown = breakdown;
  }

  const detectSource = scopedHtml.length > 0 ? (scopedHtml.length > 200 ? scopedHtml : fullHtml) : "";
  const attachmentType: FacebookDetectedAttachmentType = /StoryAttachmentAlbumStyleRenderer|CollageAttachment/i.test(detectSource)
    ? "multi_photo"
    : /"__typename"\s*:\s*"Video"|StoryAttachmentVideoStyleRenderer/i.test(detectSource)
      ? "video"
      : /TextFormatMetadata|"preset_id"\s*:\s*"\d+"/i.test(detectSource) && !/StoryAttachmentPhotoStyleRenderer/i.test(detectSource)
        ? "colored_text"
        : /StoryAttachmentPhotoStyleRenderer|"__typename"\s*:\s*"Photo"/i.test(detectSource)
          ? "photo"
          : /StoryAttachmentGenericLinkRenderer|ExternalUrl/i.test(detectSource)
            ? "link_card"
            : "unknown";
  if (attachmentType !== "unknown") {
    base.fbAttachmentType = attachmentType;
  }

  const sampleComments: string[] = [];
  const commentRegex = /"__typename"\s*:\s*"Comment"(?:(?!"__typename")[\s\S]){0,600}?"(?:preferred_body|body)"\s*:\s*\{[^{}]{0,140}?"text"\s*:\s*"([^"\\]{4,160})"/g;
  let cmtHit = commentRegex.exec(scopedHtml);
  while (cmtHit && sampleComments.length < 5) {
    const text = cmtHit[1]
      .replace(/\\n/g, " ")
      .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
      .trim();
    if (
      text.length >= 4 &&
      !/@followers|@everyone|^read more:/i.test(text) &&
      !sampleComments.includes(text)
    ) {
      sampleComments.push(text);
    }
    cmtHit = commentRegex.exec(scopedHtml);
  }
  if (sampleComments.length > 0) {
    base.sampleComments = commentSignals(sampleComments);
  }

  return buildComputedVelocityInsights(base, counts, scanNowMs);
}

const requiresLogin=(url="")=>/^https?:\/\/[^/]+\/(?:login|checkpoint|challenge)(?:[/?\.]|$)/i.test(url);
export function parseFacebookEngagementPayload(rawHtml: string, rawVisibleText = "", resolvedUrl = ""): ParsedFacebookEngagementCounts {
  const html = String(rawHtml || "");
  if (requiresLogin(resolvedUrl)) return {reach:0,reactions:0,comments:0,shares:0,linkClicks:0,matchedAny:false};
  const scopedJsonHtml = extractTargetRelayJsonScope(html, resolvedUrl);

  const jsonReactions = pickBestPatternValue(scopedJsonHtml, JSON_REACTION_PATTERNS);
  const jsonComments = pickBestPatternValue(scopedJsonHtml, JSON_COMMENT_PATTERNS);
  const jsonShares = pickBestPatternValue(scopedJsonHtml, JSON_SHARE_PATTERNS);
  const jsonReach = pickBestPatternValue(scopedJsonHtml, JSON_REACH_PATTERNS);
  const jsonClicks = pickBestPatternValue(scopedJsonHtml, JSON_LINK_CLICK_PATTERNS);

  const { scopedText: isolatedVisibleText, hasCompleteUfiActionBar } =
    isolatePrimaryPostVisibleText(rawVisibleText);
  const metaContentText = decodeHtmlMetaContent(html);
  const fallbackTextSource = [isolatedVisibleText, metaContentText].filter(Boolean).join("\n");

  const textReactions = jsonReactions.matched
    ? { value: 0, matched: false }
    : pickBestPatternValue(fallbackTextSource, TEXT_REACTION_PATTERNS);
  const textComments = jsonComments.matched
    ? { value: 0, matched: false }
    : pickBestPatternValue(fallbackTextSource, TEXT_COMMENT_PATTERNS);
  const textShares = jsonShares.matched
    ? { value: 0, matched: false }
    : pickBestPatternValue(fallbackTextSource, TEXT_SHARE_PATTERNS);
  const textReach = jsonReach.matched
    ? { value: 0, matched: false }
    : pickBestPatternValue(fallbackTextSource, TEXT_REACH_PATTERNS);
  const textClicks = jsonClicks.matched
    ? { value: 0, matched: false }
    : pickBestPatternValue(fallbackTextSource, TEXT_LINK_CLICK_PATTERNS);

  // When the primary post's Like/Comment UFI action bar is rendered in DOM, Facebook hides
  // zero-valued reaction/comment/share summary labels; treat omitted summary lines as confirmed 0.
  const reactionsMatched = jsonReactions.matched || textReactions.matched || hasCompleteUfiActionBar;
  const commentsMatched = jsonComments.matched || textComments.matched || hasCompleteUfiActionBar;
  const sharesMatched = jsonShares.matched || textShares.matched || hasCompleteUfiActionBar;

  const reactions = jsonReactions.matched ? jsonReactions.value : textReactions.value;
  const comments = jsonComments.matched ? jsonComments.value : textComments.value;
  const shares = jsonShares.matched ? jsonShares.value : textShares.value;
  const reach = jsonReach.matched ? jsonReach.value : textReach.value;
  const linkClicks = jsonClicks.matched ? jsonClicks.value : textClicks.value;

  const matchedAny = [
    reactionsMatched,
    commentsMatched,
    sharesMatched,
    jsonReach.matched,
    textReach.matched,
    jsonClicks.matched,
    textClicks.matched,
  ].some(Boolean);

  const insights = matchedAny
    ? parseRelayPostDeepInsights(scopedJsonHtml, html, { reactions, comments, shares })
    : undefined;

  const missing: FacebookPostMetrics["missing"] = [];
  if (!reactionsMatched) missing.push("reactions");
  if (!commentsMatched) missing.push("comments");
  if (!sharesMatched) missing.push("shares");
  return {
    missing,
    reachKnown: jsonReach.matched || textReach.matched,
    clicksKnown: jsonClicks.matched || textClicks.matched,
    reach,
    reactions,
    comments,
    shares,
    linkClicks,
    matchedAny,
    ...(insights ? { insights } : {}),
  };
}

interface GraphApiReactionSummaryNode {
  summary?: { total_count?: number };
}

interface GraphApiPostResponse {
  created_time?: string;
  reactions?: { summary?: { total_count?: number } };
  r_like?: GraphApiReactionSummaryNode;
  r_love?: GraphApiReactionSummaryNode;
  r_care?: GraphApiReactionSummaryNode;
  r_haha?: GraphApiReactionSummaryNode;
  r_wow?: GraphApiReactionSummaryNode;
  r_sad?: GraphApiReactionSummaryNode;
  r_angry?: GraphApiReactionSummaryNode;
  comments?: {
    data?: Array<{ message?: string }>;
    summary?: { total_count?: number };
  };
  shares?: { count?: number };
  attachments?: {
    data?: Array<{ media_type?: string; type?: string }>;
  };
  insights?: {
    data?: Array<{
      name?: string;
      values?: Array<{ value?: number | Record<string, number> }>;
    }>;
  };
  og_object?: {
    id?: string;
    engagement?: { count?: number };
  };
  error?: { message?: string };
}

async function tryFetchViaMetaGraphApi(normalizedUrl: string, rawToken: string): Promise<ParsedFacebookEngagementCounts | null> {
  const token = rawToken.trim();
  if (!token) return null;
  let targetId = extractFacebookGraphPostId(normalizedUrl);
  if (targetId && !targetId.includes("_")) {
    const meRes = await fetch(`${FB_VIA_BROWSER.GRAPH_API_BASE_URL}/me?fields=id&access_token=${encodeURIComponent(token)}`, {
      signal: AbortSignal.timeout(FB_VIA_BROWSER.PUBLIC_FETCH_TIMEOUT_MS),
    })
      .then((res) => (res.ok ? (res.json() as Promise<{ id?: string }>) : null))
      .catch(() => null);
    if (meRes?.id && /^\d+$/.test(targetId)) {
      targetId = `${meRes.id}_${targetId}`;
    }
  }
  const richFields = [
    "created_time",
    "reactions.summary(total_count).limit(0)",
    "reactions.type(LIKE).limit(0).summary(total_count).as(r_like)",
    "reactions.type(LOVE).limit(0).summary(total_count).as(r_love)",
    "reactions.type(CARE).limit(0).summary(total_count).as(r_care)",
    "reactions.type(HAHA).limit(0).summary(total_count).as(r_haha)",
    "reactions.type(WOW).limit(0).summary(total_count).as(r_wow)",
    "reactions.type(SAD).limit(0).summary(total_count).as(r_sad)",
    "reactions.type(ANGRY).limit(0).summary(total_count).as(r_angry)",
    "comments.limit(5).summary(total_count){message}",
    "shares",
    "attachments{media_type,type}",
    "insights.metric(post_impressions,post_impressions_unique,post_engaged_users,post_clicks_by_type,post_negative_feedback)",
  ].join(",");
  const basicFields = "created_time,reactions.summary(total_count).limit(0),comments.limit(5).summary(total_count){message},shares,attachments{media_type,type}";

  let payload: GraphApiPostResponse | null = null;
  if (targetId) {
    payload = await fetch(
      `${FB_VIA_BROWSER.GRAPH_API_BASE_URL}/${encodeURIComponent(targetId)}?fields=${encodeURIComponent(richFields)}&access_token=${encodeURIComponent(token)}`,
      { signal: AbortSignal.timeout(FB_VIA_BROWSER.PUBLIC_FETCH_TIMEOUT_MS) },
    )
      .then((res) => (res.ok ? (res.json() as Promise<GraphApiPostResponse>) : null))
      .catch(() => null);
    if (!payload || payload.error) {
      payload = await fetch(
        `${FB_VIA_BROWSER.GRAPH_API_BASE_URL}/${encodeURIComponent(targetId)}?fields=${encodeURIComponent(basicFields)}&access_token=${encodeURIComponent(token)}`,
        { signal: AbortSignal.timeout(FB_VIA_BROWSER.PUBLIC_FETCH_TIMEOUT_MS) },
      )
        .then((res) => (res.ok ? (res.json() as Promise<GraphApiPostResponse>) : null))
        .catch(() => null);
    }
  } else {
    payload = await fetch(
      `${FB_VIA_BROWSER.GRAPH_API_BASE_URL}/?id=${encodeURIComponent(normalizedUrl)}&fields=og_object{id,engagement}&access_token=${encodeURIComponent(token)}`,
      { signal: AbortSignal.timeout(FB_VIA_BROWSER.PUBLIC_FETCH_TIMEOUT_MS) },
    )
      .then((res) => (res.ok ? (res.json() as Promise<GraphApiPostResponse>) : null))
      .catch(() => null);
  }
  if (!payload || payload.error) return null;

  const reactions = Number(payload.reactions?.summary?.total_count ?? payload.og_object?.engagement?.count ?? 0) || 0;
  const comments = Number(payload.comments?.summary?.total_count ?? 0) || 0;
  const shares = Number(payload.shares?.count ?? 0) || 0;
  let reach = 0;
  let linkClicks = 0;
  let reachKnown=false, clicksKnown=false;
  const rawInsights: FacebookPostMetricsInsights = {};
  if (payload.created_time) {
    const parsedCreated = new Date(payload.created_time);
    if (!Number.isNaN(parsedCreated.getTime())) rawInsights.fbPublishedAt = parsedCreated.toISOString();
  }
  const reactionBreakdown: Partial<FacebookReactionBreakdown> = {};
  const graphReactionPairs: ReadonlyArray<[keyof FacebookReactionBreakdown, GraphApiReactionSummaryNode | undefined]> = [
    ["like", payload.r_like],
    ["love", payload.r_love],
    ["care", payload.r_care],
    ["haha", payload.r_haha],
    ["wow", payload.r_wow],
    ["sad", payload.r_sad],
    ["angry", payload.r_angry],
  ];
  graphReactionPairs.forEach(([key, node]) => {
    const val = Number(node?.summary?.total_count ?? 0) || 0;
    if (val > 0) reactionBreakdown[key] = Math.round(val);
  });
  if (Object.keys(reactionBreakdown).length > 0) rawInsights.reactionBreakdown = reactionBreakdown;

  const firstAtt = payload.attachments?.data?.[0];
  if (firstAtt) {
    const attKey = `${firstAtt.media_type || ""} ${firstAtt.type || ""}`.toLowerCase();
    rawInsights.fbAttachmentType = attKey.includes("album")
      ? "multi_photo"
      : attKey.includes("video")
        ? "video"
        : attKey.includes("share") || attKey.includes("link")
          ? "link_card"
          : attKey.includes("photo")
            ? "photo"
            : "unknown";
  }

  const sampleComments = (payload.comments?.data ?? [])
    .map((item) => String(item.message || "").replace(/\s+/g, " ").trim())
    .filter((msg) => msg.length >= 4 && !/@followers|@everyone|^read more:/i.test(msg))
    .slice(0, 5);
  if (sampleComments.length > 0) rawInsights.sampleComments = commentSignals(sampleComments);

  (payload.insights?.data ?? []).forEach((item) => {
    const val = item.values?.[0]?.value;
    if (item.name === "post_impressions_unique" && typeof val === "number") {
      reachKnown=true;
      reach = Math.max(0, Math.round(val));
    }
    if (item.name === "post_impressions" && typeof val === "number" && val > 0) {
      rawInsights.impressions = Math.round(val);
    }
    if (item.name === "post_engaged_users" && typeof val === "number" && val > 0) {
      rawInsights.engagedUsers = Math.round(val);
    }
    if (item.name === "post_negative_feedback" && typeof val === "number" && val > 0) {
      rawInsights.negativeFeedback = Math.round(val);
    }
    if (item.name === "post_clicks_by_type" && val && typeof val === "object") {
      const mapObj = val as Record<string, number>;
      const clickVal = Number(mapObj["link clicks"] ?? 0);
      if (mapObj["link clicks"] != null && Number.isFinite(clickVal) && clickVal >= 0) {clicksKnown=true; linkClicks = Math.round(clickVal);}
      const photoVal = Number(mapObj["photo view"] ?? 0);
      if (Number.isFinite(photoVal) && photoVal > 0) rawInsights.photoViews = Math.round(photoVal);
      const otherVal = Number(mapObj["other clicks"] ?? 0);
      if (Number.isFinite(otherVal) && otherVal > 0) rawInsights.otherClicks = Math.round(otherVal);
    }
  });
  const insights = buildComputedVelocityInsights(rawInsights, { reactions, comments, shares });
  const missing:FacebookPostMetrics["missing"]=[];
  if(payload.reactions?.summary?.total_count==null) missing.push("reactions");
  if(payload.comments?.summary?.total_count==null) missing.push("comments");
  if(payload.shares?.count==null) missing.push("shares");
  const hasCounts = [payload.reactions?.summary?.total_count,payload.comments?.summary?.total_count,payload.shares?.count].some(n=>typeof n==="number");
  return hasCounts ? { missing, reachKnown, clicksKnown, reach, reactions, comments, shares, linkClicks, matchedAny: true, ...(insights ? { insights } : {}) } : null;
}

export async function fetchFacebookPostMetricsByUrl(
  rawUrl: string,
  graphAccessToken = "",
): Promise<{ normalizedUrl: string; metrics: FacebookPostMetrics; source: "graph_api" | "scanner_chrome" | "public" }> {
  const normalizedUrl = validateFacebookPostUrl(rawUrl);


  if (graphAccessToken.trim()) {
    const graphCounts = await tryFetchViaMetaGraphApi(normalizedUrl, graphAccessToken);
    if (graphCounts && graphCounts.matchedAny) {
      return {
        normalizedUrl,
        source: FB_VIA_UI.METRICS_SOURCE_GRAPH_API,
        metrics: {
          missing: graphCounts.missing, reachKnown: graphCounts.reachKnown, clicksKnown: graphCounts.clicksKnown,
          reach: graphCounts.reach,
          reactions: graphCounts.reactions,
          comments: graphCounts.comments,
          shares: graphCounts.shares,
          linkClicks: graphCounts.linkClicks,
          fetchedAt: new Date().toISOString(),
          source: FB_VIA_UI.METRICS_SOURCE_GRAPH_API,
          ...(graphCounts.insights ? { insights: graphCounts.insights } : {}),
        },
      };
    }
  }

  const publicRes = await fetch(normalizedUrl, {
    headers: {
      "User-Agent": FB_VIA_BROWSER.PUBLIC_FETCH_UA,
      Accept: FB_VIA_BROWSER.PUBLIC_FETCH_ACCEPT,
      "Accept-Language": FB_VIA_BROWSER.PUBLIC_FETCH_LANG,
      ...FB_VIA_BROWSER.PUBLIC_NAV_HEADERS,
    },
    redirect: "follow",
    signal: AbortSignal.timeout(FB_VIA_BROWSER.PUBLIC_FETCH_TIMEOUT_MS),
  })
    .then(async (res) => (res.ok ? { html: await res.text(), finalUrl: res.url || normalizedUrl } : null))
    .catch(() => null);

  if (publicRes && publicRes.html && !requiresLogin(publicRes.finalUrl)) {
    if (graphAccessToken.trim() && publicRes.finalUrl !== normalizedUrl) {
      const resolvedGraphCounts = await tryFetchViaMetaGraphApi(publicRes.finalUrl, graphAccessToken);
      if (resolvedGraphCounts && resolvedGraphCounts.matchedAny) {
        return {
          normalizedUrl,
          source: FB_VIA_UI.METRICS_SOURCE_GRAPH_API,
          metrics: {
            missing: resolvedGraphCounts.missing, reachKnown: resolvedGraphCounts.reachKnown, clicksKnown: resolvedGraphCounts.clicksKnown,
            reach: resolvedGraphCounts.reach,
            reactions: resolvedGraphCounts.reactions,
            comments: resolvedGraphCounts.comments,
            shares: resolvedGraphCounts.shares,
            linkClicks: resolvedGraphCounts.linkClicks,
            fetchedAt: new Date().toISOString(),
            source: FB_VIA_UI.METRICS_SOURCE_GRAPH_API,
            ...(resolvedGraphCounts.insights ? { insights: resolvedGraphCounts.insights } : {}),
          },
        };
      }
    }

    const parsedPublic = parseFacebookEngagementPayload(publicRes.html, "", publicRes.finalUrl);
    if (parsedPublic.matchedAny) {
      return {
        normalizedUrl,
        source: FB_VIA_UI.METRICS_SOURCE_PUBLIC,
        metrics: {
          missing: parsedPublic.missing, reachKnown: parsedPublic.reachKnown, clicksKnown: parsedPublic.clicksKnown,
          reach: parsedPublic.reach,
          reactions: parsedPublic.reactions,
          comments: parsedPublic.comments,
          shares: parsedPublic.shares,
          linkClicks: parsedPublic.linkClicks,
          fetchedAt: new Date().toISOString(),
          source: FB_VIA_UI.METRICS_SOURCE_PUBLIC,
          ...(parsedPublic.insights ? { insights: parsedPublic.insights } : {}),
        },
      };
    }
  }

  const isolatedSnapshot = await evaluateUrlInIsolatedPublicBrowser(normalizedUrl);
  if (
    isolatedSnapshot &&
    (isolatedSnapshot.html ||
      isolatedSnapshot.primaryArticleText ||
      isolatedSnapshot.reelAriaText ||
      isolatedSnapshot.text)
  ) {
    const scopedDomText =
      [isolatedSnapshot.primaryArticleText, isolatedSnapshot.reelAriaText].filter(Boolean).join("\n") ||
      isolatedSnapshot.text;
    const parsedIsolated = parseFacebookEngagementPayload(
      isolatedSnapshot.html,
      scopedDomText,
      isolatedSnapshot.finalUrl,
    );
    if (parsedIsolated.matchedAny) {
      return {
        normalizedUrl,
        source: FB_VIA_UI.METRICS_SOURCE_SCANNER_CHROME,
        metrics: {
          missing: parsedIsolated.missing, reachKnown: parsedIsolated.reachKnown, clicksKnown: parsedIsolated.clicksKnown,
          reach: parsedIsolated.reach,
          reactions: parsedIsolated.reactions,
          comments: parsedIsolated.comments,
          shares: parsedIsolated.shares,
          linkClicks: parsedIsolated.linkClicks,
          fetchedAt: new Date().toISOString(),
          source: FB_VIA_UI.METRICS_SOURCE_SCANNER_CHROME,
          ...(parsedIsolated.insights ? { insights: parsedIsolated.insights } : {}),
        },
      };
    }
  }

  if(requiresLogin(publicRes?.finalUrl) || requiresLogin(isolatedSnapshot?.finalUrl)) throw new Error("Facebook yêu cầu đăng nhập");
  throw new Error(FB_VIA_ERRORS.FETCH_METRICS_FAILED);
}

const META_FOLLOWERS_PATTERNS: readonly RegExp[] = [
  /\b([\d.,]+(?:\s*(?:K|M|B|N|Tr))?)\s+(?:followers|người theo dõi)\b/i,
  /\b([\d.,]+(?:\s*(?:K|M|B|N|Tr))?)\s+(?:likes|lượt thích)\s*[·•]/i,
];

const JSON_FOLLOWERS_PATTERNS: readonly RegExp[] = [
  /"followers_count"\s*:\s*(\d+)/i,
  /"follower_count"\s*:\s*(\d+)/i,
  /"page_likers"\s*:\s*\{\s*"global_likers_count"\s*:\s*(\d+)/i,
  /"global_likers"\s*:\s*\{\s*"count"\s*:\s*(\d+)/i,
  /"text"\s*:\s*"([\d.,]+(?:\s*(?:K|M|B|N|Tr))?)\s+(?:followers|người theo dõi)"/i,
];

const META_TALKING_ABOUT_PATTERNS: readonly RegExp[] = [
  /\b([\d.,]+(?:\s*(?:K|M|B|N|Tr))?)\s+(?:talking about this|người đang nói về điều này)\b/i,
  /"talking_about_count"\s*:\s*(\d+)/i,
];

export function parseFacebookPageFollowersPayload(
  rawHtml: string,
  rawVisibleText = "",
): { followersCount: number; talkingAboutCount?: number; matched: boolean } {
  const html = String(rawHtml || "");
  const metaText = decodeHtmlMetaContent(html);
  const talkingHit = pickBestPatternValue(`${metaText}\n${html}\n${rawVisibleText}`, META_TALKING_ABOUT_PATTERNS);
  const extraTalking = talkingHit.matched && talkingHit.value > 0 ? { talkingAboutCount: talkingHit.value } : {};
  const fromMeta = pickBestPatternValue(metaText, META_FOLLOWERS_PATTERNS);
  if (fromMeta.matched) {
    return { followersCount: fromMeta.value, ...extraTalking, matched: true };
  }
  const fromJson = pickBestPatternValue(html, JSON_FOLLOWERS_PATTERNS);
  if (fromJson.matched) {
    return { followersCount: fromJson.value, ...extraTalking, matched: true };
  }
  const fromText = pickBestPatternValue(String(rawVisibleText || ""), META_FOLLOWERS_PATTERNS);
  if (fromText.matched) {
    return { followersCount: fromText.value, ...extraTalking, matched: true };
  }
  return { followersCount: 0, matched: false };
}

const isLikelyPostLink = (urlStr: string): boolean =>
  /\/(?:share\/[pv]|posts|videos|reel|photo)|permalink\.php|story_fbid=|fbid=/i.test(urlStr);

const extractPageNumericIdFromPostUrlOrHtml = (urlStr: string, html = ""): string => {
  const directQueryId = /[?&]id=(\d+)(?:&|$)/.exec(urlStr)?.[1];
  if (directQueryId && !/profile\.php/i.test(urlStr)) return directQueryId;
  const directPathId = /facebook\.com\/(\d+)\/(?:posts|videos|photos|reel)\//i.exec(urlStr)?.[1];
  if (directPathId) return directPathId;
  if (html) {
    const metaUrl = extractMetaUrlFromHtml(html);
    const metaPathId = /facebook\.com\/(\d+)\/(?:posts|videos|photos|reel)\//i.exec(metaUrl)?.[1];
    if (metaPathId) return metaPathId;
    const owningId = /"owning_profile"\s*:\s*\{[^{}]*"id"\s*:\s*"(\d+)"/.exec(html)?.[1];
    if (owningId) return owningId;
  }
  return "";
};

async function resolveFacebookPageProfileUrlFromCandidate(rawCandidate: string): Promise<string> {
  const normalized = validateFacebookPostUrl(rawCandidate);
  if (!isLikelyPostLink(normalized)) {
    return normalized;
  }
  const fastId = extractPageNumericIdFromPostUrlOrHtml(normalized);
  if (fastId) {
    return `https://www.facebook.com/profile.php?id=${fastId}`;
  }
  const res = await fetch(normalized, {
    headers: {
      "User-Agent": FB_VIA_BROWSER.PUBLIC_FETCH_UA,
      Accept: FB_VIA_BROWSER.PUBLIC_FETCH_ACCEPT,
      "Accept-Language": FB_VIA_BROWSER.PUBLIC_FETCH_LANG,
      ...FB_VIA_BROWSER.PUBLIC_NAV_HEADERS,
    },
    redirect: "follow",
    signal: AbortSignal.timeout(FB_VIA_BROWSER.PUBLIC_FETCH_TIMEOUT_MS),
  }).catch(() => null);
  if (!res || !res.ok) return "";
  const html = await res.text().catch(() => "");
  const resolvedId = extractPageNumericIdFromPostUrlOrHtml(res.url || normalized, html);
  return resolvedId ? `https://www.facebook.com/profile.php?id=${resolvedId}` : "";
}

export async function fetchFacebookPageFollowers(options: {
  explicitUrl?: string;
  cachedPageUrl?: string;
  samplePostUrls?: readonly string[];
  username?: string;
  graphAccessToken?: string;
}): Promise<{ followersCount: number; talkingAboutCount: number; resolvedPageUrl: string; source: "graph_api" | "scanner_chrome" | "public" }> {
  const token = String(options.graphAccessToken || "").trim();
  if (token) {
    const graphRes = await fetch(
      `${FB_VIA_BROWSER.GRAPH_API_BASE_URL}/me?fields=id,followers_count,fan_count,talking_about_count,link&access_token=${encodeURIComponent(token)}`,
      { signal: AbortSignal.timeout(FB_VIA_BROWSER.PUBLIC_FETCH_TIMEOUT_MS) },
    )
      .then((res) =>
        res.ok
          ? (res.json() as Promise<{
              id?: string;
              followers_count?: number;
              fan_count?: number;
              talking_about_count?: number;
              link?: string;
              error?: unknown;
            }>)
          : null,
      )
      .catch(() => null);
    if (graphRes && !graphRes.error && (typeof graphRes.followers_count === "number" || typeof graphRes.fan_count === "number")) {
      const count = Math.max(0, Math.round(Number(graphRes.followers_count ?? graphRes.fan_count ?? 0)));
      const talking = Math.max(0, Math.round(Number(graphRes.talking_about_count ?? 0)));
      const link = graphRes.link || (graphRes.id ? `https://www.facebook.com/profile.php?id=${graphRes.id}` : "");
      return { followersCount: count, talkingAboutCount: talking, resolvedPageUrl: link, source: FB_VIA_UI.METRICS_SOURCE_GRAPH_API };
    }
  }

  const candidateProfileUrls: string[] = [];
  const pushUnique = (u: string) => {
    const clean = u.trim();
    if (clean && !candidateProfileUrls.includes(clean)) candidateProfileUrls.push(clean);
  };

  if (options.explicitUrl && options.explicitUrl.trim()) {
    const resolvedExplicit = await resolveFacebookPageProfileUrlFromCandidate(options.explicitUrl.trim());
    if (resolvedExplicit) pushUnique(resolvedExplicit);
  }
  if (options.cachedPageUrl && options.cachedPageUrl.trim()) {
    const resolvedCached = await resolveFacebookPageProfileUrlFromCandidate(options.cachedPageUrl.trim()).catch(() => "");
    if (resolvedCached) pushUnique(resolvedCached);
  }
  for (const postUrl of (options.samplePostUrls ?? []).slice(0, 2)) {
    if (!postUrl || !postUrl.trim()) continue;
    const resolvedFromPost = await resolveFacebookPageProfileUrlFromCandidate(postUrl.trim()).catch(() => "");
    if (resolvedFromPost) {
      pushUnique(resolvedFromPost);
      break;
    }
  }
  const cleanUsername = String(options.username || "")
    .trim()
    .replace(/^@/, "");
  if (cleanUsername && /^[A-Za-z0-9._-]+$/.test(cleanUsername)) {
    pushUnique(`https://www.facebook.com/${cleanUsername}`);
  }

  if (candidateProfileUrls.length === 0) {
    throw new Error(FB_VIA_ERRORS.FETCH_FOLLOWERS_NEED_LINK);
  }

  for (const profileUrl of candidateProfileUrls) {
    const publicRes = await fetch(profileUrl, {
      headers: {
        "User-Agent": FB_VIA_BROWSER.PUBLIC_FETCH_UA,
        Accept: FB_VIA_BROWSER.PUBLIC_FETCH_ACCEPT,
        "Accept-Language": FB_VIA_BROWSER.PUBLIC_FETCH_LANG,
        ...FB_VIA_BROWSER.PUBLIC_NAV_HEADERS,
      },
      redirect: "follow",
      signal: AbortSignal.timeout(FB_VIA_BROWSER.PUBLIC_FETCH_TIMEOUT_MS),
    })
      .then(async (res) => (res.ok ? { html: await res.text(), finalUrl: res.url || profileUrl } : null))
      .catch(() => null);

    if (publicRes && publicRes.html) {
      const parsed = parseFacebookPageFollowersPayload(publicRes.html, "");
      if (parsed.matched) {
        return {
          followersCount: parsed.followersCount,
          talkingAboutCount: parsed.talkingAboutCount ?? 0,
          resolvedPageUrl: publicRes.finalUrl,
          source: FB_VIA_UI.METRICS_SOURCE_PUBLIC,
        };
      }
    }

    const isolatedSnap = await evaluateUrlInIsolatedPublicBrowser(profileUrl);
    if (isolatedSnap && (isolatedSnap.html || isolatedSnap.text)) {
      const parsedSnap = parseFacebookPageFollowersPayload(isolatedSnap.html, isolatedSnap.text);
      if (parsedSnap.matched) {
        return {
          followersCount: parsedSnap.followersCount,
          talkingAboutCount: parsedSnap.talkingAboutCount ?? 0,
          resolvedPageUrl: isolatedSnap.finalUrl || profileUrl,
          source: FB_VIA_UI.METRICS_SOURCE_SCANNER_CHROME,
        };
      }
    }
  }

  throw new Error(FB_VIA_ERRORS.FETCH_FOLLOWERS_FAILED);
}
