export const hashtagRule = "Chọn hashtag theo nhân vật, đội, cộng đồng, chủ đề hoặc sự kiện thực sự có trong bài. Thể thao ưu tiên vận động viên, đội và giải. Giải trí ưu tiên nghệ sĩ, tác phẩm và cộng đồng. Thời sự và chính trị dùng tên sự kiện, địa điểm hoặc tổ chức trung lập. Không lặp máy móc bộ thẻ, không dùng #viral, #fyp, #trending. Bài tương tác 1–2, kể chuyện hoặc gắn link 2–3, tin mới có nguồn 2–4. Riêng ảnh chữ và nền màu 0–1. Tối đa 5, không thêm thẻ không liên quan để đủ số lượng. Đặt ở dòng cuối, cách nội dung một dòng trống.";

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
};

export function hashtagLimit(context?: TagContext) {
  if (!context) return 5;
  if (context.imageSourceMode === "FB_NATIVE_COLOR" || context.imageSourceMode === "AI_GENERATED" || context.weaponCode === "W3_LOYALTY_CHECKIN") return 1;
  if (context.newsSource) return 4;
  if (context.strategy === "Engagement" || context.postCategory === "ENGAGEMENT") return 2;
  return 3;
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
    const minimum = hashtagLimit(context) === 2 ? 1 : 2;
    while (tags.length > minimum && used.has(key())) tags.pop();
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
  const formatted = [body, tags.join(" ")].filter(Boolean).join("\n\n");
  if (context?.imageSourceMode === "FB_NATIVE_COLOR" && formatted.length > 115) return body;
  if (tags.length) used?.add(key());
  return formatted;
}
