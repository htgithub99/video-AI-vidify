import { FB_VIA_BROWSER, FB_VIA_ERRORS, FB_VIA_UI } from "../../../../constants/facebookVia.js";
import type { FacebookPostMetrics } from "../../../../types/facebookVia";
import { evaluateUrlInIsolatedPublicBrowser } from "./facebookBrowserService.js";

export interface ParsedFacebookEngagementCounts {
  reach: number;
  reactions: number;
  comments: number;
  shares: number;
  linkClicks: number;
  matchedAny: boolean;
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
];

const JSON_COMMENT_PATTERNS: readonly RegExp[] = [
  /"comment_rendering_instance"\s*:\s*\{\s*"comments"\s*:\s*\{\s*"total_count"\s*:\s*(\d+)/i,
  /"total_comment_count"\s*:\s*(\d+)/i,
  /"comment_count"\s*:\s*\{\s*"total_count"\s*:\s*(\d+)/i,
  /"comments"\s*:\s*\{\s*"total_count"\s*:\s*(\d+)/i,
  /"i18n_comment_count"\s*:\s*"([\d.,]+\s*(?:K|M|B|N|Tr)?)"/i,
];

const JSON_SHARE_PATTERNS: readonly RegExp[] = [
  /"share_count"\s*:\s*\{\s*"count"\s*:\s*(\d+)/i,
  /"reshares"\s*:\s*\{\s*"count"\s*:\s*(\d+)/i,
  /"global_share_count"\s*:\s*(\d+)/i,
  /"i18n_share_count"\s*:\s*"([\d.,]+\s*(?:K|M|B|N|Tr)?)"/i,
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

const TEXT_REACTION_PATTERNS: readonly RegExp[] = [
  /(?:^|[\n·•,|])\s*([\d.,]+(?:\s*(?:K|M|B|N|Tr))?)\s+(?:reactions?|likes?|lượt thích|cảm xúc)\b/i,
  /(?:All reactions|Tất cả cảm xúc)\s*[:·\n]\s*([\d.,]+(?:\s*(?:K|M|B|N|Tr))?)/i,
];

const TEXT_COMMENT_PATTERNS: readonly RegExp[] = [
  /(?:^|[\n·•,|])\s*([\d.,]+(?:\s*(?:K|M|B|N|Tr))?)\s+(?:comments?|bình luận)\b/i,
];

const TEXT_SHARE_PATTERNS: readonly RegExp[] = [
  /(?:^|[\n·•,|])\s*([\d.,]+(?:\s*(?:K|M|B|N|Tr))?)\s+(?:shares?|lượt chia sẻ)\b/i,
];

const TEXT_REACH_PATTERNS: readonly RegExp[] = [
  /\b([\d.,]+(?:\s*(?:K|M|B|N|Tr))?)\s+(?:people reached|accounts reached|người tiếp cận|lượt tiếp cận)\b/i,
  /(?:Post reach|Accounts reached|People reached|Số người tiếp cận|Lượt tiếp cận bài viết)\s*[:·\n\s]+([\d.,]+(?:\s*(?:K|M|B|N|Tr))?)/i,
];

const TEXT_LINK_CLICK_PATTERNS: readonly RegExp[] = [
  /\b([\d.,]+(?:\s*(?:K|M|B|N|Tr))?)\s+(?:link clicks?|lượt nhấp vào liên kết)\b/i,
  /(?:Link clicks|Lượt nhấp vào liên kết)\s*[:·\n\s]+([\d.,]+(?:\s*(?:K|M|B|N|Tr))?)/i,
];

function extractMetaUrlFromHtml(html: string): string {
  const ogHit =
    /<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i.exec(html) ||
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:url["']/i.exec(html) ||
    /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i.exec(html);
  return ogHit?.[1] ? ogHit[1].replace(/&amp;/g, "&") : "";
}

function extractTargetRelayJsonScope(html: string, resolvedUrl = ""): string {
  if (!html.includes("subscription_target_id") && !html.includes("ZmVlZGJhY2s6")) {
    return html;
  }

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
    const subRegex = /"subscription_target_id"\s*:\s*"(\d+)"/g;
    let match = subRegex.exec(afterAnchor);
    while (match) {
      if (targetSubscriptionId && match[1] !== targetSubscriptionId) {
        const cutPos = Math.max(0, leadOffset + match.index - 80);
        return windowText.slice(0, cutPos);
      }
      match = subRegex.exec(afterAnchor);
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
      const rawWindow = html.slice(start, Math.min(html.length, hitIdx + 2600));
      slices.push(truncateAtForeignPost(rawWindow, hitIdx - start + subNeedle.length));
      fromIdx = hitIdx + subNeedle.length;
    }
  }

  feedbackIdsB64.forEach((b64) => {
    const idNeedle = `"id":"${b64}"`;
    let fromIdx = 0;
    while (true) {
      const hitIdx = html.indexOf(idNeedle, fromIdx);
      if (hitIdx < 0) break;
      const start = Math.max(0, hitIdx - 120);
      const rawWindow = html.slice(start, Math.min(html.length, hitIdx + 950));
      slices.push(truncateAtForeignPost(rawWindow, hitIdx - start + idNeedle.length));
      fromIdx = hitIdx + idNeedle.length;
    }
  });

  return slices.length > 0 ? slices.join("\n") : html;
}

export function parseFacebookEngagementPayload(rawHtml: string, rawVisibleText = "", resolvedUrl = ""): ParsedFacebookEngagementCounts {
  const html = String(rawHtml || "");
  const scopedJsonHtml = extractTargetRelayJsonScope(html, resolvedUrl);

  const jsonReactions = pickBestPatternValue(scopedJsonHtml, JSON_REACTION_PATTERNS);
  const jsonComments = pickBestPatternValue(scopedJsonHtml, JSON_COMMENT_PATTERNS);
  const jsonShares = pickBestPatternValue(scopedJsonHtml, JSON_SHARE_PATTERNS);
  const jsonReach = pickBestPatternValue(scopedJsonHtml, JSON_REACH_PATTERNS);
  const jsonClicks = pickBestPatternValue(scopedJsonHtml, JSON_LINK_CLICK_PATTERNS);

  const hasStructuredRelayCounts = jsonReactions.matched || jsonComments.matched || jsonShares.matched;
  const fallbackTextSource = hasStructuredRelayCounts
    ? String(rawVisibleText || "")
    : [rawVisibleText, decodeHtmlMetaContent(html)].filter(Boolean).join("\n");

  const textReactions = jsonReactions.matched ? { value: 0, matched: false } : pickBestPatternValue(fallbackTextSource, TEXT_REACTION_PATTERNS);
  const textComments = jsonComments.matched ? { value: 0, matched: false } : pickBestPatternValue(fallbackTextSource, TEXT_COMMENT_PATTERNS);
  const textShares = jsonShares.matched ? { value: 0, matched: false } : pickBestPatternValue(fallbackTextSource, TEXT_SHARE_PATTERNS);
  const textReach = jsonReach.matched ? { value: 0, matched: false } : pickBestPatternValue(fallbackTextSource, TEXT_REACH_PATTERNS);
  const textClicks = jsonClicks.matched ? { value: 0, matched: false } : pickBestPatternValue(fallbackTextSource, TEXT_LINK_CLICK_PATTERNS);

  const reactions = jsonReactions.matched ? jsonReactions.value : textReactions.value;
  const comments = jsonComments.matched ? jsonComments.value : textComments.value;
  const shares = jsonShares.matched ? jsonShares.value : textShares.value;
  const reach = jsonReach.matched ? jsonReach.value : textReach.value;
  const linkClicks = jsonClicks.matched ? jsonClicks.value : textClicks.value;

  const matchedAny = [
    jsonReactions.matched,
    textReactions.matched,
    jsonComments.matched,
    textComments.matched,
    jsonShares.matched,
    textShares.matched,
    jsonReach.matched,
    textReach.matched,
    jsonClicks.matched,
    textClicks.matched,
  ].some(Boolean);

  return { reach, reactions, comments, shares, linkClicks, matchedAny };
}

interface GraphApiPostResponse {
  reactions?: { summary?: { total_count?: number } };
  comments?: { summary?: { total_count?: number } };
  shares?: { count?: number };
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
  const fields = "reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0),shares,insights.metric(post_impressions_unique,post_clicks_by_type)";
  const endpoint = targetId
    ? `${FB_VIA_BROWSER.GRAPH_API_BASE_URL}/${encodeURIComponent(targetId)}?fields=${encodeURIComponent(fields)}&access_token=${encodeURIComponent(token)}`
    : `${FB_VIA_BROWSER.GRAPH_API_BASE_URL}/?id=${encodeURIComponent(normalizedUrl)}&fields=og_object{id,engagement}&access_token=${encodeURIComponent(token)}`;
  const payload = await fetch(endpoint, { signal: AbortSignal.timeout(FB_VIA_BROWSER.PUBLIC_FETCH_TIMEOUT_MS) })
    .then((res) => (res.ok ? (res.json() as Promise<GraphApiPostResponse>) : null))
    .catch(() => null);
  if (!payload || payload.error) return null;

  const reactions = Number(payload.reactions?.summary?.total_count ?? payload.og_object?.engagement?.count ?? 0) || 0;
  const comments = Number(payload.comments?.summary?.total_count ?? 0) || 0;
  const shares = Number(payload.shares?.count ?? 0) || 0;
  let reach = 0;
  let linkClicks = 0;
  (payload.insights?.data ?? []).forEach((item) => {
    const val = item.values?.[0]?.value;
    if (item.name === "post_impressions_unique" && typeof val === "number") {
      reach = Math.max(0, Math.round(val));
    }
    if (item.name === "post_clicks_by_type" && val && typeof val === "object") {
      const clickVal = Number((val as Record<string, number>)["link clicks"] ?? 0);
      if (Number.isFinite(clickVal) && clickVal > 0) linkClicks = Math.round(clickVal);
    }
  });
  const hasCounts = payload.reactions !== undefined || payload.comments !== undefined || payload.shares !== undefined || Boolean(payload.og_object);
  return hasCounts ? { reach, reactions, comments, shares, linkClicks, matchedAny: true } : null;
}

export async function fetchFacebookPostMetricsByUrl(
  rawUrl: string,
  graphAccessToken = "",
): Promise<{ normalizedUrl: string; metrics: FacebookPostMetrics; source: "graph_api" | "scanner_chrome" | "public" }> {
  const normalizedUrl = validateFacebookPostUrl(rawUrl);
  const nowIso = new Date().toISOString();

  if (graphAccessToken.trim()) {
    const graphCounts = await tryFetchViaMetaGraphApi(normalizedUrl, graphAccessToken);
    if (graphCounts && graphCounts.matchedAny) {
      return {
        normalizedUrl,
        source: FB_VIA_UI.METRICS_SOURCE_GRAPH_API,
        metrics: {
          reach: graphCounts.reach,
          reactions: graphCounts.reactions,
          comments: graphCounts.comments,
          shares: graphCounts.shares,
          linkClicks: graphCounts.linkClicks,
          fetchedAt: nowIso,
          source: FB_VIA_UI.METRICS_SOURCE_GRAPH_API,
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

  if (publicRes && publicRes.html) {
    if (graphAccessToken.trim() && publicRes.finalUrl !== normalizedUrl) {
      const resolvedGraphCounts = await tryFetchViaMetaGraphApi(publicRes.finalUrl, graphAccessToken);
      if (resolvedGraphCounts && resolvedGraphCounts.matchedAny) {
        return {
          normalizedUrl,
          source: FB_VIA_UI.METRICS_SOURCE_GRAPH_API,
          metrics: {
            reach: resolvedGraphCounts.reach,
            reactions: resolvedGraphCounts.reactions,
            comments: resolvedGraphCounts.comments,
            shares: resolvedGraphCounts.shares,
            linkClicks: resolvedGraphCounts.linkClicks,
            fetchedAt: nowIso,
            source: FB_VIA_UI.METRICS_SOURCE_GRAPH_API,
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
          reach: parsedPublic.reach,
          reactions: parsedPublic.reactions,
          comments: parsedPublic.comments,
          shares: parsedPublic.shares,
          linkClicks: parsedPublic.linkClicks,
          fetchedAt: nowIso,
          source: FB_VIA_UI.METRICS_SOURCE_PUBLIC,
        },
      };
    }
  }

  const isolatedSnapshot = await evaluateUrlInIsolatedPublicBrowser(normalizedUrl);
  if (isolatedSnapshot && (isolatedSnapshot.html || isolatedSnapshot.text)) {
    const parsedIsolated = parseFacebookEngagementPayload(
      isolatedSnapshot.html,
      isolatedSnapshot.text,
      isolatedSnapshot.finalUrl,
    );
    if (parsedIsolated.matchedAny) {
      return {
        normalizedUrl,
        source: FB_VIA_UI.METRICS_SOURCE_SCANNER_CHROME,
        metrics: {
          reach: parsedIsolated.reach,
          reactions: parsedIsolated.reactions,
          comments: parsedIsolated.comments,
          shares: parsedIsolated.shares,
          linkClicks: parsedIsolated.linkClicks,
          fetchedAt: nowIso,
          source: FB_VIA_UI.METRICS_SOURCE_SCANNER_CHROME,
        },
      };
    }
  }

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

export function parseFacebookPageFollowersPayload(rawHtml: string, rawVisibleText = ""): { followersCount: number; matched: boolean } {
  const html = String(rawHtml || "");
  const metaText = decodeHtmlMetaContent(html);
  const fromMeta = pickBestPatternValue(metaText, META_FOLLOWERS_PATTERNS);
  if (fromMeta.matched) {
    return { followersCount: fromMeta.value, matched: true };
  }
  const fromJson = pickBestPatternValue(html, JSON_FOLLOWERS_PATTERNS);
  if (fromJson.matched) {
    return { followersCount: fromJson.value, matched: true };
  }
  const fromText = pickBestPatternValue(String(rawVisibleText || ""), META_FOLLOWERS_PATTERNS);
  if (fromText.matched) {
    return { followersCount: fromText.value, matched: true };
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
}): Promise<{ followersCount: number; resolvedPageUrl: string; source: "graph_api" | "scanner_chrome" | "public" }> {
  const token = String(options.graphAccessToken || "").trim();
  if (token) {
    const graphRes = await fetch(
      `${FB_VIA_BROWSER.GRAPH_API_BASE_URL}/me?fields=id,followers_count,fan_count,link&access_token=${encodeURIComponent(token)}`,
      { signal: AbortSignal.timeout(FB_VIA_BROWSER.PUBLIC_FETCH_TIMEOUT_MS) },
    )
      .then((res) =>
        res.ok
          ? (res.json() as Promise<{ id?: string; followers_count?: number; fan_count?: number; link?: string; error?: unknown }>)
          : null,
      )
      .catch(() => null);
    if (graphRes && !graphRes.error && (typeof graphRes.followers_count === "number" || typeof graphRes.fan_count === "number")) {
      const count = Math.max(0, Math.round(Number(graphRes.followers_count ?? graphRes.fan_count ?? 0)));
      const link = graphRes.link || (graphRes.id ? `https://www.facebook.com/profile.php?id=${graphRes.id}` : "");
      return { followersCount: count, resolvedPageUrl: link, source: FB_VIA_UI.METRICS_SOURCE_GRAPH_API };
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
          resolvedPageUrl: isolatedSnap.finalUrl || profileUrl,
          source: FB_VIA_UI.METRICS_SOURCE_SCANNER_CHROME,
        };
      }
    }
  }

  throw new Error(FB_VIA_ERRORS.FETCH_FOLLOWERS_FAILED);
}
