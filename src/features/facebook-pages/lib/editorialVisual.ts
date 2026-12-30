import { isLayout, isTreatment, layoutBrief, layoutStyles, type LayoutId } from "./photoLayouts.js";
import type { ContentFormat } from "./contentFormats.js";

// Keep the renderer as the source of truth, including the one variable-size album.
export function visualRequirements(ids: readonly LayoutId[], documentary: boolean) {
  return Object.fromEntries(ids.map(id => {
    const { sources, files } = layoutBrief(id);
    return [id, { sources: id === "L10" ? [3, 4, 5] : sources,
      files: id === "L10" ? "one per photo" : files, styles: layoutStyles(id, documentary) }];
  }));
}

const choices: Partial<Record<ContentFormat, readonly string[]>> = {
  matchup: ["L04:MATCHUP", "L16:OVERLAY"], vote: ["L09:INFO"], career_timeline: ["L20:INFO"],
  memory_question: ["L16:OVERLAY"],
};
export const choicePair = (f: ContentFormat, pairs: readonly string[]) => choices[f]?.find(pair => pairs.includes(pair));

export function validatePairs(pairs: readonly string[], documentary: boolean, required?: Record<string, string>) {
  if (!pairs.length) throw new Error("Thiếu bố cục phù hợp cho bài Facebook.");
  for (const pair of pairs) {
    const [id, style, ...extra] = pair.split(":");
    if (extra.length || !isLayout(id) || !isTreatment(style) || !layoutStyles(id, documentary).includes(style))
      throw new Error("Bố cục và kiểu ảnh không tương thích: " + pair);
  }
  for (const [format, pair] of Object.entries(required ?? {})) {
    if (choicePair(format as ContentFormat, pairs) !== pair)
      throw new Error("Bố cục không khớp dạng bài: " + format);
  }
}

export const visualConsistency = "Use the final layout's exact photo count and labels. CLEAN has no added text, even for a question. QUESTION and SIGN carry the complete question. OVERLAY carries a short question or hook. HEADLINE states the fact. INFO uses only verified labels or figures in the specified cells. Keep event text separate from discussion prompts. Check the final subject, date and claim across caption, photo, first comment and article. Remove any promise the article does not deliver.";
