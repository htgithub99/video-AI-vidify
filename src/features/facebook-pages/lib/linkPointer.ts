import type { FacebookPost as Post, LinkPointer } from "../../../types/facebookVia.js";
import { clicks, isLink, median, published } from "./marketingAnalytics.js";
import { checkpoint, hour } from "./smartScan.js";

// A link post ends its caption with one honest pointer naming what the article adds.
// "detail" promises a fact, number or timeline; "visual" promises photos or a clip.
export const linkPointers = ["detail", "visual"] as const satisfies readonly LinkPointer[];
export const isLinkPointer = (v: unknown): v is LinkPointer => linkPointers.includes(v as LinkPointer);

const visualWords = /\b(?:photos?|pictures?|pics|images?|clips?|videos?|footage|gallery|snapshots?|portraits?)\b/i;
const pointsToComment = /\b(?:first|pinned)?\s*comments?\b|\bbelow\b/i;

/** Saved kind first; older posts are read from the last caption sentence that points to the comment. */
export function pointerKind(p: Pick<Post, "caption" | "linkPointer">): LinkPointer | undefined {
  if (isLinkPointer(p.linkPointer)) return p.linkPointer;
  const sentences = (p.caption || "").replace(/#[\p{L}\p{N}_]+/gu, " ").split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
  const pointer = [...sentences].reverse().find((s) => pointsToComment.test(s));
  if (!pointer) return undefined;
  return visualWords.test(pointer) ? "visual" : "detail";
}

/** Link clicks per reach about 24h after publishing; undefined when that is not measured. */
export function clickRate24h(p: Post, now: number) {
  const start = published(p);
  if (!Number.isFinite(start) || now - start < 20 * hour) return undefined;
  const s = checkpoint(p, 24, now, start);
  if (s && s.linkClicks != null && (s.reach ?? 0) > 0) return s.linkClicks / s.reach!;
  // No measured reach: hand-entered Meta views stand in for it.
  if (s && s.linkClicks != null && (p.metrics.views ?? 0) > 0) return s.linkClicks / p.metrics.views!;
  // Fall back to the stored totals only when they were read near the 24h mark.
  const age = (Date.parse(p.metrics.fetchedAt || "") - start) / hour;
  const c = clicks(p);
  return age >= 20 && age <= 36 && c != null && p.metrics.reach > 0 ? c / p.metrics.reach : undefined;
}

export const MIN_POINTER_POSTS = 3;
const MARGIN = 1.2;

export function pointerTest(posts: readonly Post[], now: number) {
  const links = posts.filter((p) => p.status === "posted" && isLink(p) && published(p) <= now).sort((a, b) => published(a) - published(b));
  const groups = Object.fromEntries(linkPointers.map((k) => [k, [] as number[]])) as Record<LinkPointer, number[]>;
  for (const p of links) {
    const kind = pointerKind(p);
    const rate = kind && clickRate24h(p, now);
    if (kind && rate != null) groups[kind].push(rate);
  }
  const stats = linkPointers.map((kind) => ({ kind, n: groups[kind].length, median: groups[kind].length ? median(groups[kind]) : undefined }));
  const [a, b] = stats;
  let winner: LinkPointer | undefined;
  if (a.n >= MIN_POINTER_POSTS && b.n >= MIN_POINTER_POSTS && a.median != null && b.median != null) {
    if (a.median >= b.median * MARGIN && a.median > 0) winner = a.kind;
    else if (b.median >= a.median * MARGIN && b.median > 0) winner = b.kind;
  }
  const last = [...links].reverse().map(pointerKind).find(Boolean);
  const fewer = a.n === b.n ? undefined : a.n < b.n ? a.kind : b.kind;
  // With a winner use it on two of every three link posts so the other kind keeps being measured.
  const winnerRun = winner ? [...links].reverse().map(pointerKind).filter(Boolean).slice(0, 2) : [];
  const next: LinkPointer = winner
    ? (winnerRun.length === 2 && winnerRun.every((k) => k === winner) ? linkPointers.find((k) => k !== winner)! : winner)
    : fewer ?? (last ? linkPointers.find((k) => k !== last)! : "detail");
  return { stats, winner, next };
}

const pct = (v?: number) => (v == null ? "n/a" : (v * 100).toFixed(2) + "%");

export function pointerBrief(posts: readonly Post[], now: number) {
  const { stats, winner, next } = pointerTest(posts, now);
  const measured = stats.map((s) => `${s.kind} ${s.n} post${s.n === 1 ? "" : "s"}, median ${pct(s.median)}`).join("; ");
  const verdict = winner
    ? `${winner} wins on this Page (at least ${MIN_POINTER_POSTS} each and ${Math.round((MARGIN - 1) * 100)}% ahead): use it on most link posts and keep the other on every third to recheck.`
    : `No winner yet (needs ${MIN_POINTER_POSTS} measured link posts of each kind and a ${Math.round((MARGIN - 1) * 100)}% lead): keep alternating.`;
  return `Link pointer test (24h link clicks per reach): ${measured}. ${verdict} Today's first link post uses a ${next} pointer${winner ? "" : "; any second link post that day uses the other kind"}. The suggested kind applies only if verified in the article. If unavailable, use the supported kind instead. Never promise missing media or a comment that is not live yet. Record the actual kind as linkPointer "detail" or "visual" in that post's post.json.`;
}
