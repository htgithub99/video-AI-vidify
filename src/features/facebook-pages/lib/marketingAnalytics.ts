import { captionTags } from "./pageHashtags.js";
import type { FacebookPost as Post, FacebookPostMetrics as Metrics, WebOutcome, MetricSample } from "../../../types/facebookVia";

export function cleanWeb(raw?: WebOutcome) {
  const data: WebOutcome = {};
  for (const k of ["clicks", "impressions", "sessions", "views", "revenue", "delay", "goal"] as const) {
    const n = raw?.[k];
    if (typeof n === "number" && Number.isFinite(n) && n >= 0 && (k === "revenue" || Number.isSafeInteger(n))) data[k] = n;
  }
  for (const k of ["campaign", "strategy", "subject", "placement"] as const) {
    const v = raw?.[k];
    if (typeof v === "string" && v.trim()) data[k] = v.trim().slice(0, 120);
  }
  if (raw?.linkedAt && Number.isFinite(Date.parse(raw.linkedAt))) data.linkedAt = new Date(raw.linkedAt).toISOString();
  return data;
}

export function samples(m: Partial<Metrics>): MetricSample[] {
  const list = Array.isArray(m.history)
    ? m.history
        .slice(-200)
        .filter(
          (x) =>
            x &&
            typeof x.at === "string" &&
            Number.isFinite(Date.parse(x.at)) &&
            [x.reactions, x.comments, x.shares].every((n) => Number.isFinite(n) && n >= 0),
        )
    : [];
  if (m.fetchedAt && Number.isFinite(Date.parse(m.fetchedAt)) && list.at(-1)?.at !== m.fetchedAt) {
    list.push({
      at: m.fetchedAt,
      source:m.source,
      ...(m.clicksKnown || m.linkClicks ? {linkClicks:m.linkClicks}:{}),
      ...(m.missing?.length?{missing:m.missing}:{}),
      reactions: m.reactions ?? 0,
      comments: m.comments ?? 0,
      shares: m.shares ?? 0,
      ...(m.reach || m.reachKnown ? { reach: m.reach } : {}),
    });
  }
  return list.slice(-200);
}

export const measured = (m: Metrics) =>
  !!(m.fetchedAt && Number.isFinite(Date.parse(m.fetchedAt))) || [m.reach, m.reactions, m.comments, m.shares, m.linkClicks].some((n) => n > 0);
export const published = (p: Post) => Date.parse(p.metrics.insights?.fbPublishedAt || p.postedAt || p.scheduledAt || "");
export const clicks = (p: Post) => p.metrics.web?.clicks ?? (p.metrics.linkClicks > 0 || p.metrics.clicksKnown ? p.metrics.linkClicks : undefined);
export const impressions = (p: Post) => p.metrics.web?.impressions ?? p.metrics.insights?.impressions;
export function isArticleCandidate(value:string) {
  try {
    const url = new URL(value);
    return /^https?:$/.test(url.protocol) && !url.username && !url.password &&
      !/(^|\.)(facebook\.com|fb\.watch|fb\.com|fbcdn\.net|giphy\.com|tenor\.com|gph\.is)$/i.test(url.hostname) &&
      !/\.(gif|png|jpe?g|webp|mp4|webm)$/i.test(url.pathname);
  } catch { return false; }
}
export function linkType(p: Post, lang: "vi" | "en" = "vi") {
  const raw = (() => {
    if (p.metrics.web?.linkedAt || p.metrics.web?.delay != null) return "Có link";
    if (p.metrics.web?.placement) return p.metrics.web.placement;
    const urls = (p.caption + " " + p.comment).match(/https?:\/\/[^\s]+/gi) || [];
    if (urls.some(isArticleCandidate)) return "Có link";
    return p.blogUrl || p.blogBody || p.blogTitle || p.blogAssets?.length || /\[LINK_BLOG/i.test(p.comment) ? "Chưa rõ" : "0-Link";
  })();
  if (lang !== "en") return raw;
  const mapEn: Record<string, string> = {
    "Có link": "With link",
    "Chưa rõ": "Unknown",
    "0-Link": "0-Link",
    "Trực tiếp": "Direct link",
    "Rút gọn": "Shortened URL",
    "Tên miền thương hiệu": "Branded domain",
  };
  return mapEn[raw] || raw;
}
export const isLink = (p: Post) => !["0-Link", "Chưa rõ"].includes(linkType(p, "vi"));
export function median(a: number[]) {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? (s[Math.floor((s.length - 1) / 2)] + s[Math.floor(s.length / 2)]) / 2 : null;
}
export function total(a: (number | undefined)[]) {
  const v = a.filter((n): n is number => n != null && Number.isFinite(n));
  return v.length ? v.reduce((a, b) => a + b, 0) : null;
}
export function stats(posts: Post[]) {
  const tracked = posts.filter((p) => measured(p.metrics));
  const r = tracked.filter(p=>!p.metrics.missing?.includes("reactions")).map((p) => p.metrics.reactions);
  const pairs = posts.filter((p) => clicks(p) != null && (impressions(p) ?? 0) > 0);
  const views = posts.filter((p) => p.metrics.web?.revenue != null && (p.metrics.web.views ?? 0) > 0);
  return {
    n: posts.length,
    measured: tracked.length,
    median: median(r),
    mean: r.length ? Math.round((total(r) ?? 0) / r.length) : null,
    reach: median(tracked.flatMap((p) => (p.metrics.reach > 0 || p.metrics.reachKnown ? [p.metrics.reach] : []))),
    top2: total(r)
      ? Math.round(
          (100 *
            [...r]
              .sort((a, b) => b - a)
              .slice(0, 2)
              .reduce((a, b) => a + b, 0)) /
            total(r)!,
        )
      : null,
    comments: median(tracked.filter(p=>!p.metrics.missing?.includes("comments")).map((p) => p.metrics.comments)),
    shares: median(tracked.filter(p=>!p.metrics.missing?.includes("shares")).map((p) => p.metrics.shares)),
    clicks: total(posts.map(clicks)),
    ctrN: pairs.length,
    ctr: pairs.length ? (100 * total(pairs.map(clicks))!) / total(pairs.map(impressions))! : null,
    sessions: total(posts.map((p) => p.metrics.web?.sessions)),
    views: total(posts.map((p) => p.metrics.web?.views)),
    revenue: total(posts.map((p) => p.metrics.web?.revenue)),
    rpm: views.length ? (1000 * total(views.map((p) => p.metrics.web!.revenue))!) / total(views.map((p) => p.metrics.web!.views))! : null,
  };
}
export const day = 86400000;
export function period(posts: readonly Post[], days: number, now = Date.now()) {
  return posts.filter((p) => p.status === "posted" && published(p) <= now && published(p) > now - days * day);
}
export function hashtagKeys(p: Post, lang: "vi" | "en" = "vi") {
  const tags = captionTags(p.caption).map(t => t.toLowerCase());
  return tags.length ? tags : [lang === "vi" ? "Không có hashtag" : "No hashtags"];
}
export function segment(posts: Post[], key: (p: Post) => string | string[]) {
  const groups = new Map<string, Post[]>();
  for (const p of posts) {
    const keys = key(p);
    for (const k of typeof keys === "string" ? [keys] : keys) {
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k)!.push(p);
    }
  }
  return [...groups].map(([name, v]) => ({ name, ...stats(v) })).sort((a, b) => b.measured - a.measured);
}
export const strategies = ["Engagement", "Golden Storytelling", "Hybrid"];
export const style = (p: Post, lang: "vi" | "en" = "vi") => {
  if (p.metrics.web?.strategy) return p.metrics.web.strategy;
  if (p.caption.trim().split(/\s+/).length >= 200) return lang === "en" ? "Long storytelling (est.)" : "Kể chuyện dài (ước tính)";
  if (isLink(p)) return lang === "en" ? "Short / medium link" : "Link ngắn / vừa";
  return lang === "en" ? "Unassigned" : "Chưa gán";
};
export const stageLimit = (stage:number) => Math.max(0,Math.min(3,stage-1));
export function decision(posts: readonly Post[], now = Date.now(), lang: "vi" | "en" = "vi") {
  const recent = period(posts, 30, now),
    all = stats(recent),
    links = recent.filter(isLink),
    base = recent.filter((p) => linkType(p) === "0-Link");
  const link = stats(links),
    zero = stats(base);
  const strong = period(posts, 7, now).filter(p => !p.metrics.missing?.includes("reactions") && p.metrics.reactions >= Math.max(500, (all.median ?? 0) * 1.25)).length;
  const mature = links.filter((p) => p.metrics.reach > 0 && clicks(p) != null && Date.parse(p.metrics.fetchedAt || "") - published(p) >= day);
  const current = stats(period(mature, 7, now)),
    prior = stats(period(mature, 7, now - 7 * day));
  const fall =
    current.n >= 3 &&
    prior.n >= 3 &&
    ((current.reach ?? 0) < 0.75 * (prior.reach ?? 0) || current.clicks! / current.n < (0.75 * prior.clicks!) / prior.n);
  const proof = mature.filter((p) => (clicks(p) ?? 0) > 0).length;
  const covered = all.n > 0 && all.measured / all.n >= 0.75;
  let stage = covered && ((all.measured >= 5 && strong >= 2) || proof >= 3) ? 2 : 1;
  if (covered && proof >= 5 && current.n >= 3) stage = 3;
  if (stage === 3 && proof >= 10 && prior.n >= 3 && current.sessions && current.sessions > 0) stage = 4;
  if (stage === 4 && proof >= 16 && (current.revenue ?? 0) > 0 && (prior.revenue ?? 0) > 0) stage = 5;
  if (fall) stage = Math.max(1, stage - 1);
  const count = stage <= 2 ? 3 : 4;
  const quota = stageLimit(stage);
  const past = segment(recent, style);
  const reason =
    lang === "en"
      ? fall
        ? "Median Reach or clicks/post dropped over 25% vs last week. Stepping down 1 testing stage."
        : !covered
          ? "Tracking coverage is under 75%. Scan more post metrics before scaling links."
          : stage === 1 ? "Measure 5 posts with 2 standouts or document 3 proven link posts before the first trial." : stage < 3
            ? "Need at least 5 link posts with 24h+ clicks & Reach (including 3 from this week)."
            : "Monitor Reach, clicks/post, GA4 sessions, and revenue across the last 2 weeks."
      : fall
        ? "Reach trung vị hoặc click/bài giảm trên 25% so với tuần trước. Giảm một mức thử nghiệm."
        : !covered
          ? "Độ phủ dưới 75%. Bổ sung dữ liệu trước khi mở rộng."
          : stage === 1 ? "Đo ít nhất 5 bài có 2 bài nổi bật hoặc ghi nhận 3 bài link hiệu quả để thử link." : stage < 3
            ? "Cần ít nhất 5 bài link có click và Reach sau 24h, trong đó 3 bài đủ dữ liệu tuần này."
            : "Theo dõi Reach, click/bài, phiên và doanh thu ở hai tuần gần nhất.";
  // Reach of link posts relative to organic posts at the 24h checkpoint over 14 days (3+ posts each).
  const reachAt24 = (p: Post) => {
    const h = samples(p.metrics).find((s) => Date.parse(s.at) - published(p) >= day && s.reach != null);
    return h?.reach ?? (Date.parse(p.metrics.fetchedAt || "") - published(p) >= day && p.metrics.reach > 0 ? p.metrics.reach : undefined);
  };
  const window14 = period(posts, 14, now);
  const linkReach = window14.filter(isLink).flatMap((p) => reachAt24(p) ?? []);
  const organicReach = window14.filter((p) => linkType(p) === "0-Link").flatMap((p) => reachAt24(p) ?? []);
  const linkReachRatio = linkReach.length >= 3 && organicReach.length >= 3 && median(organicReach)! > 0
    ? Math.round((median(linkReach)! / median(organicReach)!) * 100) / 100 : undefined;
  return { stage, count, quota, reason, all, link, zero, strong, proof, current, prior, past, linkReachRatio };
}

/** Link ladder: share of daily posts that may carry a link, raised only while link posts keep their reach. */
export function linkLadder(base: { stage: number; linkReachRatio?: number }, maxRung = 3) {
  const r = base.linkReachRatio;
  let rung = base.stage >= 4 && (r ?? 0) >= 0.8 ? 3 : base.stage >= 3 && (r ?? 0) >= 0.7 ? 2 : base.stage >= 2 ? 1 : 0;
  if (r != null && r < 0.6) rung = Math.max(0, rung - 1);
  rung = Math.min(rung, maxRung);
  const next = rung >= maxRung ? "top rung for this topic" : rung === 0 ? "stage 2: 5 measured posts with 2 standouts, or 3 proven link posts"
    : rung === 1 ? "stage 3 and link reach ratio ≥ 0.7 (3+ link and 3+ organic posts measured at 24h in 14 days)" : "stage 4 and link reach ratio ≥ 0.8";
  return { rung, maxRung, ratio: r, postsPerDay: [2, 3, 3, 4][rung], next };
}
/** Links allowed on a date by the ladder. Rung 1 links every second day. */
export function ladderLinks(base: { stage: number; linkReachRatio?: number }, date: string, maxRung = 3) {
  const { rung } = linkLadder(base, maxRung);
  return rung === 1 ? (Math.round(Date.parse(date) / day) % 2 === 0 ? 1 : 0) : [0, 1, 1, 2][rung];
}
