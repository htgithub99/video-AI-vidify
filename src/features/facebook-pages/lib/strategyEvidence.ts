import type { FacebookPost as Post } from "../../../types/facebookVia.js";
import { clicks, isLink, linkType, median, published } from "./marketingAnalytics.js";
import { checkpoint, hour } from "./smartScan.js";
import { referenceUse } from "./captionReference.js";
import { captionWordCount } from "./pageEditorial.js";

const metrics = ["reactions", "comments", "shares", "clicks"] as const;
type Metric = typeof metrics[number];

function observed(p: Post, key: Metric, now: number) {
  const at = Date.parse(p.metrics.fetchedAt || "");
  if (Number.isFinite(at) && (at > now || at < published(p))) return;
  if (key === "clicks") return isLink(p) ? clicks(p) : undefined;
  const value = p.metrics[key];
  if (!p.metrics.missing?.includes(key) && Number.isFinite(value) && value > 0) return value;
}

const plain = (text = "") => (text || "").replace(/https?:\/\/\S+/gi, "").replace(/\s+/g, " ").trim();

// Raw totals identify examples worth reading. Only matching checkpoints give a baseline.
export function pageStandouts(recent: Post[], now: number) {
  const selected = new Map<Post, Metric[]>();
  for (const key of metrics) {
    const leaders = recent.map(p => ({p, value: observed(p, key, now) ?? 0}))
      .filter(row => row.value > 0).sort((a,b) => b.value - a.value)
      .slice(0, 2);
    for (const {p} of leaders) selected.set(p, [...(selected.get(p) ?? []), key]);
  }
  // A current placement cannot establish that the link was present at an earlier scan.
  function comparablePoint(post: Post, h: number) {
    const sample = checkpoint(post, h, now);
    if (!sample || linkType(post) === "Chưa rõ") return;
    if (!isLink(post)) return sample;
    const web = post.metrics.web;
    const linked = web?.linkedAt ? Date.parse(web.linkedAt) : published(post) + (web?.delay ?? NaN) * 60000;
    if (linked >= published(post) && linked <= Date.parse(sample.at)) return sample;
  }
  const examples = new Set(selected.keys());
  const rows = [...selected].map(([p, highestObserved]) => {
    const comparisons = [24,72].flatMap(h => {
      const point = comparablePoint(p,h);
      if (!point) return [];
      const metric = highestObserved[0] === "clicks" ? "linkClicks" : highestObserved[0];
      if (point[metric] == null) return [];
      const peers = recent.filter(other => linkType(other) === linkType(p))
        .flatMap(other => {
          const sample = comparablePoint(other,h);
          return sample && sample[metric] != null ? [{other, sample}] : [];
        });
      if (peers.length < 5) return [];
      const middle = median(peers.map(row => row.sample[metric]!))!;
      const typical = peers.filter(row => !selected.has(row.other))
        .sort((a,b) => Math.abs(a.sample[metric]!-middle) - Math.abs(b.sample[metric]!-middle))[0];
      if (typical) examples.add(typical.other);
      const values = (key: "reactions"|"comments"|"shares") => [point[key], median(peers.map(row => row.sample[key]))];
      return [{h,n:peers.length,clicks:metric==="linkClicks"?[point.linkClicks,middle]:undefined,typicalPost:typical?.other.order,reactions:values("reactions"),comments:values("comments"),shares:values("shares")}];
    });
    const age = Date.parse(p.metrics.fetchedAt || "") - published(p);
    return {post:p.order, highestObserved, ageHours:Number.isFinite(age) ? Math.round(age/hour) : undefined,
      words:captionWordCount(p.caption), firstComment:plain(p.comment).slice(0,140) || undefined,
      format:p.publishedWithoutImage ? "text" : p.contentKind, comparisons:comparisons.length ? comparisons : undefined};
  });
  return {posts:[...examples], rows};
}

// Rank each cohort separately so a popular non-link post never displaces a link example.
// Unknown placement and too-young snapshots cannot establish comparable results.
export function editorialStandouts(recent: Post[], now: number) {
  const eligible = recent.filter(p => referenceUse(p,now) === "writing");
  const groups = [false, true].map(linked => pageStandouts(eligible.filter(p => isLink(p) === linked), now));
  return { rows: groups.flatMap(g => g.rows), posts: groups.flatMap(g => g.posts) };
}

export function angleSummary(p: Post) {
  const body = p.blogBody || "";
  const sections = [...body.matchAll(/^#{2,4}\s+(.+)$/gm)].map(m => plain(m[1]))
    .filter(t => !/^read next/i.test(t)).slice(0,5);
  const lead = body.split(/\r?\n/).find(line => /^[\p{L}\d]/u.test(line.trim()) && line.length > 35);
  return plain([p.blogMeta || lead, ...sections].filter(Boolean).join(" | ")).slice(0,340);
}

export function pairEvidence(posts: Post[], now: number, allowed: Set<string>) {
  const groups = new Map<string, number[]>();
  for (const p of posts) {
    if (p.publishedWithoutImage || !p.layoutId || !p.imageStyle || p.status !== "posted" || linkType(p)==="Chưa rõ") continue;
    const pair = p.layoutId+":"+p.imageStyle;
    if (!allowed.has(pair)) continue;
    const sample = checkpoint(p,24,now);
    if (!sample?.reach) continue;
    const linked = isLink(p);
    const web = p.metrics.web;
    const placed = web?.linkedAt ? Date.parse(web.linkedAt) : published(p)+(web?.delay ?? NaN)*60000;
    if (linked && (!(placed<=Date.parse(sample.at)) || sample.linkClicks==null)) continue;
    const key = pair + (linked ? " clicks/reach" : " interactions/reach");
    const values = groups.get(key) ?? [];
    values.push((linked ? sample.linkClicks! : sample.reactions+sample.comments+sample.shares)/sample.reach);
    groups.set(key,values);
  }
  return [...groups].flatMap(([pair,values])=>values.length>=5?[{pair,n:values.length,median:median(values)}]:[]);
}
