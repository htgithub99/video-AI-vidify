import type { FacebookPost } from "../../../types/facebookVia.js";
import { engagementBait, lowSignalCaption, normalizeCaption } from "./engagementBait.js";
import { linkType, published } from "./marketingAnalytics.js";
import { storySignals } from "./captionReview.mjs";
import { captionExcerpt, cliches } from "./postCraft.js";

export type ReferenceUse = "writing" | "counts only" | "avoid only";
const forcedChoice = /\b(?:pick|choose|select|type|comment|drop|write|reply with|post)\s+(?:(?:just|only|the|your|a|one|single)\s+){0,3}(?:letters?|numbers?|digits?)\b|\b(?:type|comment|drop|reply with|write)\s+["']?[a-i](?:["']?(?:\s+or\s+["']?[a-i]["']?)?)(?=\s*[.!?,…]|$)|\b(?:we will|we'll)\s+feature\b/i;
const filler = cliches.map(phrase => new RegExp("\\b" + phrase.replace(/\s+/g, "\\s+") + "\\b","i"));

export function wordingRestricted(caption: string) {
  const text = normalizeCaption(caption).replace(/\s+/g," ");
  return forcedChoice.test(text) || filler.some(pattern => pattern.test(text));
}

// Decisions are scoped to editorial learning. Operational quotas and saved history stay unchanged.
export function referenceUse(p: FacebookPost, now: number): ReferenceUse {
  const start = published(p);
  if (p.status !== "posted" || !(now-start >= 86400000) ||
      engagementBait(p.caption) || lowSignalCaption(p.caption)) return "avoid only";
  const scan = Date.parse(p.metrics.fetchedAt || "");
  if (linkType(p)==="Chưa rõ" || (Number.isFinite(scan) && (scan>now || scan-start<20*3600000)) ||
      wordingRestricted(p.caption) || engagementBait(p.comment) || wordingRestricted(p.comment)) return "counts only";
  return "writing";
}

// A bag of subjects and details preserves repeat detection without showing the original call to action.
export function avoidanceHint(caption: string) {
  const { names, terms, numbers } = storySignals(caption || "");
  const stop = /^(pick|choose|letter|letters|vote|type|yes|amen|drop|comment|comments|share|feature|tell|followers|like|reply|why|wins|winner|through|number|numbers|select|write)$/i;
  return {use:"avoid only", subjects:[...names].filter(t=>!stop.test(t)).slice(0,12),
    details:[...terms].filter(t=>!stop.test(t)).slice(0,12).sort(), dates:[...numbers].filter(t=>/^(19|20)\d\d$/.test(t)).slice(0,4)};
}

export function historyCopy(p: FacebookPost, limit: number, now: number) {
  if (referenceUse(p,now)==="counts only" || engagementBait(p.caption) || lowSignalCaption(p.caption) || wordingRestricted(p.caption) ||
      engagementBait(p.comment) || wordingRestricted(p.comment)) return avoidanceHint(p.caption);
  return captionExcerpt(p.caption, limit);
}
