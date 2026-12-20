import type { FacebookPost as Post, PageGrowthMode, MetricSample } from "../../../types/facebookVia.js";
import { FB_VIA_BROWSER } from "../../../constants/facebookVia.js";
import { clicks, isLink, linkType, measured, median, period, published, samples } from "./marketingAnalytics.js";
import { captionTags } from "./pageHashtags.js";

export const hour = 3600000;
const windows = [
  [1, 0.25],
  [6, 1],
  [24, 4],
  [72, 12],
  [168, 24],
] as const;
export function checkpoint(p: Post, hours: number, now: number, start = published(p)) {
  const tolerance = windows.find(([h]) => h === hours)?.[1] ?? 0;
  const distance = (s: MetricSample) => Math.abs((Date.parse(s.at) - start) / hour - hours);
  return samples(p.metrics)
    .filter((s) => !s.missing?.length && Date.parse(s.at) <= now && distance(s) <= tolerance)
    .sort((a, b) => distance(a) - distance(b))[0];
}
export function scanKey(url: string) {
  if (!url?.trim()) return "";
  try {
    const u = new URL(/^https?:\/\//i.test(url.trim()) ? url.trim() : "https://" + url.trim());
    if (
      !FB_VIA_BROWSER.FB_ALLOWED_HOST_SUFFIXES.some((h) => u.hostname === h || u.hostname.endsWith("." + h)) ||
      u.username ||
      u.password ||
      u.pathname === "/" ||
      /^\/(?:login|checkpoint|challenge|l\.php|sharer)(?:[./]|$)/i.test(u.pathname)
    )
      return "";
    for (const key of [...u.searchParams.keys()])
      if (/^(fbclid|mibextid|ref|utm_.*|__.*)$/i.test(key)) u.searchParams.delete(key);
    u.searchParams.sort();
    return u.hostname.replace(/^(www|m|mbasic)\./, "") + u.pathname.replace(/\/+$/, "") + u.search;
  } catch {
    return "";
  }
}
export function uniqueTargets<T extends { postUrl: string }>(posts: readonly T[]) {
  const seen = new Set<string>();
  return posts.filter((p) => {
    const key = scanKey(p.postUrl);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
const score = (s: MetricSample) => s.reactions + s.comments + s.shares;
export function movement(p: Post, now: number) {
  const history = samples(p.metrics)
    .filter((s) => !s.missing?.length && Date.parse(s.at) <= now && Date.parse(s.at) >= published(p))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const last = history.at(-1);
  if (!last) return {};
  const previous = (s: MetricSample) => [...history].reverse().find((x) => Date.parse(s.at) - Date.parse(x.at) >= hour / 4);
  const b = previous(last);
  if (!b) return { last: last.at };
  const rate = (x: MetricSample, y: MetricSample) => ((score(y) - score(x)) * hour) / (Date.parse(y.at) - Date.parse(x.at));
  const speed = rate(b, last),
    a = previous(b),
    prior = a && rate(a, b);
  const trend =
    speed <= 0
      ? "flat"
      : prior == null
        ? "rising"
        : speed > prior * 1.5
          ? "accelerating"
          : speed < prior * 0.5
            ? "slowing"
            : "sustained";
  return { last: last.at, perHour: +speed.toFixed(2), trend };
}
export function linkTiming(p: Post, now: number) {
  const web = p.metrics.web;
  const time = web?.linkedAt ? Date.parse(web.linkedAt) : web?.delay != null ? published(p) + web.delay * 60000 : NaN;
  if (!(time >= published(p) && time <= now)) return;
  const before = samples(p.metrics)
    .filter((s) => !s.missing?.length && Date.parse(s.at) <= time && Date.parse(s.at) >= Math.max(published(p), time - hour))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
  const mins = (time - published(p)) / 60000;
  return {
    at: new Date(time).toISOString(),
    group: mins <= 15 ? "≤15m" : mins <= 60 ? "15–60m" : mins <= 360 ? "1–6h" : mins <= 1440 ? "6–24h" : ">24h",
    before: before?.at,
    after: [1, 6, 24].map((h) => {
      const s = checkpoint(p, h, now, time);
      return { h, at: s?.at, delta: s && before ? score(s) - score(before) : null };
    }),
  };
}
export function dueAt(p: Post, now: number) {
  const due = (start: number, limit: number) =>
    windows.find(([h, t]) => h <= limit && Math.abs((now - start) / hour - h) <= t && !checkpoint(p, h, now, start))?.[0];
  const post = due(published(p), 168);
  const link = linkTiming(p, now);
  const after = link && due(Date.parse(link.at), 24);
  return [post && post + "h", after && "link +" + after + "h"].filter(Boolean).join(" · ");
}
export function scanGroups(all: Post[], now = Date.now()) {
  const valid = uniqueTargets(all.filter((p) => p.status === "posted").sort((a, b) => b.order - a.order));
  const unscanned = valid.filter((p) => !measured(p.metrics));
  const due = valid.filter(
    (p) => dueAt(p, now) && !(p.metrics.missing?.length && now - Date.parse(p.metrics.fetchedAt || "") < hour / 4),
  );
  const growing = valid.filter((p) => {
    const v = movement(p, now),
      age = (now - Date.parse(p.metrics.fetchedAt || v.last || "")) / hour;
    return (v.perHour ?? 0) > 0 && age >= 1 && age <= 24;
  });
  return {
    smart: uniqueTargets([...due, ...unscanned, ...growing]),
    due,
    growing,
    linked: valid.filter(isLink),
    unscanned,
    missingUrl: all.filter((p) => p.status==="posted" && !scanKey(p.postUrl)),
    all,
  };
}
export type ScanFilter = keyof ReturnType<typeof scanGroups>;

export function quality(posts: readonly Post[], now = Date.now()) {
  const list = period(posts, 30, now),
    groups = scanGroups(list, now);
  const count = (test: (p: Post) => unknown) => list.filter(test).length;
  const at = (p: Post, h: number) => checkpoint(p, h, now);
  return {
    total: list.length,
    measured: count((p) => measured(p.metrics)),
    missing: groups.missingUrl.length,
    unscanned: groups.unscanned.length,
    smart: groups.smart.length,
    due: groups.due.length,
    h24: count((p) => at(p, 24)),
    h72: count((p) => at(p, 72)),
    paired: count((p) => at(p, 24) && at(p, 72)),
    reach: count((p) => p.metrics.reach > 0 || p.metrics.reachKnown),
    clicks: count((p) => clicks(p) != null),
    captions: count((p) => p.caption.trim()),
    comments: count((p) => p.metrics.insights?.sampleComments?.length),
    timed: count((p) => linkTiming(p, now)),
  };
}
export const modeAdvice: Record<PageGrowthMode, string> = {
  auto: "Ưu tiên bổ sung URL và các mốc thiếu trước khi đổi tỷ lệ bài.",
  launch: "Theo dõi 1h, 6h và 24h để thử góc mở bài trong chu kỳ 14 ngày.",
  growth: "Chọn chuỗi có chia sẻ tăng từ 24h đến 72h trên cùng bài.",
  recovery: "Đối chiếu bài chững với bài còn tăng cùng tuổi, thử lại một góc.",
  traffic: "Đối chiếu click, phiên web và giờ thả link. Thiếu click thì chưa kết luận hiệu quả.",
  steady: "So trung vị 24h theo từng tuần và kiểm tra lại ở 7 ngày.",
  link_push: "Chỉ dùng 2 bài link phù hợp nhất, đo click và phiên web của từng bài.",
};
export function evidence(posts: readonly Post[], now = Date.now()) {
  const list = period(posts, 30, now);
  const pairs = list.flatMap((p) => {
    const a = checkpoint(p, 24, now),
      b = checkpoint(p, 72, now);
    return a && b ? [b.shares - a.shares] : [];
  });
  const cohorts = new Map<string, number[]>();
  for (const p of list) {
    const s = checkpoint(p, 24, now);
    const timing = linkTiming(p, now);
    const key = timing ? timing.group : linkType(p) === "0-Link" ? "0-Link" : undefined;
    if (!s || !key || (timing && Date.parse(timing.at) > Date.parse(s.at))) continue;
    const values = cohorts.get(key) ?? [];
    values.push(score(s));
    cohorts.set(key, values);
  }
  return {
    coverage: quality(list, now),
    pairedShareChange: median(pairs),
    linkGroups24h: [...cohorts].map(([group, v]) => ({ group, n: v.length, median: v.length >= 5 ? median(v) : null })),
  };
}
const cache = new Map<string, ReturnType<typeof describe>>();
function describe(caption: string) {
  const tags = captionTags(caption);
  return {
    tags,
    words: caption.split(/\s+/).filter(Boolean).length,
    hook: caption.split(/\n|(?<=[.!?])\s/)[0].slice(0, 90),
    possibleSubject: caption.match(/\b[A-Z][a-z]+(?: [A-Z][a-z]+){1,3}\b/)?.[0],
    toneHint: /remember|memories|nostalgi/i.test(caption)
      ? "nostalgia"
      : /heartbreak|loss|miss you/i.test(caption)
        ? "sadness"
        : /proud|victory|celebrat/i.test(caption)
          ? "pride"
          : undefined,
  };
}
export function features(p: Post, now: number, baseline: number | null) {
  const text = p.caption.trim();
  if (!cache.has(text)) {
    if (cache.size >= 400) cache.delete(cache.keys().next().value!);
    cache.set(text, describe(text));
  }
  const d = cache.get(text)!;
  const dayOne = checkpoint(p, 24, now);
  return {
    ...d,
    theme: p.metrics.web?.subject || d.tags[0],
    movement: movement(p, now),
    linkTiming: linkTiming(p, now),
    vsPage24h: dayOne && baseline != null ? dayOne.reactions - baseline : null,
  };
}
