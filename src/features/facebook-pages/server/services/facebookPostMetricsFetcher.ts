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
  /\b([\d.,]+(?:\s*(?:K|M|B|N|Tr))?)\s+(?:reactions?|likes?|lượt thích|cảm xúc)\b/i,
  /(?:All reactions|Tất cả cảm xúc)\s*[:·\n]\s*([\d.,]+(?:\s*(?:K|M|B|N|Tr))?)/i,
];

const TEXT_COMMENT_PATTERNS: readonly RegExp[] = [
  /\b([\d.,]+(?:\s*(?:K|M|B|N|Tr))?)\s+(?:comments?|bình luận)\b/i,
];

const TEXT_SHARE_PATTERNS: readonly RegExp[] = [
  /\b([\d.,]+(?:\s*(?:K|M|B|N|Tr))?)\s+(?:shares?|lượt chia sẻ)\b/i,
];

const TEXT_REACH_PATTERNS: readonly RegExp[] = [
  /\b([\d.,]+(?:\s*(?:K|M|B|N|Tr))?)\s+(?:people reached|accounts reached|người tiếp cận|lượt tiếp cận)\b/i,
  /(?:Post reach|Accounts reached|People reached|Số người tiếp cận|Lượt tiếp cận bài viết)\s*[:·\n\s]+([\d.,]+(?:\s*(?:K|M|B|N|Tr))?)/i,
];

const TEXT_LINK_CLICK_PATTERNS: readonly RegExp[] = [
  /\b([\d.,]+(?:\s*(?:K|M|B|N|Tr))?)\s+(?:link clicks?|lượt nhấp vào liên kết)\b/i,
  /(?:Link clicks|Lượt nhấp vào liên kết)\s*[:·\n\s]+([\d.,]+(?:\s*(?:K|M|B|N|Tr))?)/i,
];

export function parseFacebookEngagementPayload(rawHtml: string, rawVisibleText = ""): ParsedFacebookEngagementCounts {
  const html = String(rawHtml || "");
  const metaText = decodeHtmlMetaContent(html);
  const combinedText = [rawVisibleText, metaText].filter(Boolean).join("\n");

  const jsonReactions = pickBestPatternValue(html, JSON_REACTION_PATTERNS);
  const textReactions = pickBestPatternValue(combinedText, TEXT_REACTION_PATTERNS);
  const jsonComments = pickBestPatternValue(html, JSON_COMMENT_PATTERNS);
  const textComments = pickBestPatternValue(combinedText, TEXT_COMMENT_PATTERNS);
  const jsonShares = pickBestPatternValue(html, JSON_SHARE_PATTERNS);
  const textShares = pickBestPatternValue(combinedText, TEXT_SHARE_PATTERNS);
  const jsonReach = pickBestPatternValue(html, JSON_REACH_PATTERNS);
  const textReach = pickBestPatternValue(combinedText, TEXT_REACH_PATTERNS);
  const jsonClicks = pickBestPatternValue(html, JSON_LINK_CLICK_PATTERNS);
  const textClicks = pickBestPatternValue(combinedText, TEXT_LINK_CLICK_PATTERNS);

  const reactions = jsonReactions.matched ? Math.max(jsonReactions.value, textReactions.value) : textReactions.value;
  const comments = jsonComments.matched ? Math.max(jsonComments.value, textComments.value) : textComments.value;
  const shares = jsonShares.matched ? Math.max(jsonShares.value, textShares.value) : textShares.value;
  const reach = jsonReach.matched ? Math.max(jsonReach.value, textReach.value) : textReach.value;
  const linkClicks = jsonClicks.matched ? Math.max(jsonClicks.value, textClicks.value) : textClicks.value;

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

  const publicHtml = await fetch(normalizedUrl, {
    headers: {
      "User-Agent": FB_VIA_BROWSER.PUBLIC_FETCH_UA,
      Accept: FB_VIA_BROWSER.PUBLIC_FETCH_ACCEPT,
      "Accept-Language": FB_VIA_BROWSER.PUBLIC_FETCH_LANG,
    },
    redirect: "follow",
    signal: AbortSignal.timeout(FB_VIA_BROWSER.PUBLIC_FETCH_TIMEOUT_MS),
  })
    .then((res) => (res.ok ? res.text() : ""))
    .catch(() => "");

  if (publicHtml) {
    const parsedPublic = parseFacebookEngagementPayload(publicHtml, "");
    if (parsedPublic.matchedAny && (parsedPublic.reactions > 0 || parsedPublic.comments > 0 || parsedPublic.shares > 0)) {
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
    const parsedIsolated = parseFacebookEngagementPayload(isolatedSnapshot.html, isolatedSnapshot.text);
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
