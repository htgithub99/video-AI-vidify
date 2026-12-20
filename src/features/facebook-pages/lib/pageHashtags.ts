export const hashtagGuidance = (allowWeb: boolean) =>
  "Hashtags are optional. Default to zero. Use none for engagement questions, check-ins or native color posts. " +
  "For stories, news" + (allowWeb ? " or link posts" : "") +
  ", use at most two only when a specific event, series or community tag adds context. Keep at least one caption untagged in a multi-post batch. Never pad, repeat a tag set or use generic reach tags. Put any tags on a separate final line.";
export const hashtagRule = hashtagGuidance(true);

const tag = /(?<![\p{L}\p{M}\p{N}_#])#([\p{L}\p{M}\p{N}_]+)/gu;
const generic = /^#(?:viral|fyp|trending|foryou|foryoupage|viralpost|explorepage)$/i;
const valid = /^#(?=[\p{L}\p{M}\p{N}_]*\p{L})[\p{L}\p{M}\p{N}_]+$/u;

export function captionTags(text: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const [value] of text.normalize("NFC").replace(/(?:https?:\/\/|www\.)\S+/gi, "").matchAll(tag)) {
    const key = value.toLowerCase();
    if (valid.test(value) && !seen.has(key)) {
      tags.push(value);
      seen.add(key);
    }
  }
  return tags;
}

export type TagContext = {
  imageSourceMode?: string;
  strategy?: string;
  postCategory?: string;
  newsSource?: unknown;
  weaponCode?: string;
  usedHashtagSets?: Set<string>;
  omitHashtags?: boolean;
};

export function hashtagLimit(context?: TagContext) {
  if (!context) return 5;
  if (context.omitHashtags || context.imageSourceMode === "FB_NATIVE_COLOR" || context.weaponCode === "W3_LOYALTY_CHECKIN" ||
      context.strategy === "Engagement" || context.postCategory === "ENGAGEMENT") return 0;
  return context.imageSourceMode === "AI_GENERATED" ? 1 : 2;
}

export function formatHashtags(text: string, context?: TagContext, suggested?: unknown): string {
  const extra = Array.isArray(suggested) ? suggested.flatMap(value => {
    if (typeof value !== "string") return [];
    const candidate = "#" + value.trim().replace(/^#/, "").replace(/\s+/g, "");
    return valid.test(candidate) ? [candidate] : [];
  }) : [];
  const candidates = captionTags([text, ...extra].join("\n")).filter(t => !generic.test(t));
  const tags = candidates.slice(0, hashtagLimit(context));
  const used = context?.usedHashtagSets;
  const key = () => tags.map(t => t.toLowerCase()).sort().join(" ");
  if (used && tags.length) {
    // Retain the most specific suggestion. Only substitute alternatives supplied by the AI.
    for (const alternative of candidates.slice(tags.length)) {
      if (!used.has(key())) break;
      tags[tags.length - 1] = alternative;
    }
    while (tags.length && used.has(key())) tags.pop();
  }
  // Keep words that are part of a sentence. Only remove the trailing block of tags.
  let end = text.length;
  for (const match of [...text.matchAll(tag)].reverse()) {
    const start = match.index!;
    if (!valid.test(match[0]) || !/^[\s,]*$/.test(text.slice(start + match[0].length, end))) break;
    end = start;
  }
  const body = text.slice(0, end).replace(tag, (match, word: string) => valid.test(match) ? word : match).trim();
  if (!body && !tags.length) return "";
  if (tags.length) used?.add(key());
  return [body, tags.join(" ")].filter(Boolean).join("\n\n");
}
