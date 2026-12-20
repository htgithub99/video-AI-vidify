import type { FacebookPost } from "../../../types/facebookVia";
import { checkpoint } from "./smartScan.js";
import { clicks, day, linkType, median, published, stats } from "./marketingAnalytics.js";

export const layouts = {
  L01: ["Chân dung cận mặt", "A", "Cắt cận khuôn mặt, giữ mắt và biểu cảm rõ nét."],
  L02: ["Toàn cảnh", "A", "Đặt nhân vật trong bối cảnh rộng, giữ chi tiết địa điểm."],
  L03: ["Ghép đôi trên dưới", "A/B", "Đặt hai khoảnh khắc liên quan theo chiều dọc."],
  L04: ["Ghép đôi trái phải", "AB", "Chia đôi chiều ngang, cân tầm mắt hai chủ thể."],
  L05: ["Ảnh lớn bên trái", "AAB/AAC", "Ảnh chính bên trái 56%, hai ảnh nhỏ bên phải, viền trắng 6–8 px."],
  L06: ["Ảnh lớn phía trên", "AA/AA/BC", "Ảnh chính phía trên, hai ảnh chi tiết ngang hàng phía dưới."],
  L07: ["Lưới bốn ảnh", "AB/CD", "Bốn ô bằng nhau, đọc từ trái sang phải."],
  L08: ["Ghép năm ảnh", "BAAC/DAAE", "Ảnh chính ở giữa, bốn khoảnh khắc phụ ở hai bên."],
  L09: ["Lưới chín ảnh", "ABC/DEF/GHI", "Chín ô đều nhau, đánh dấu A–I để người xem đối chiếu."],
  L10: ["Album ảnh rời", "ABC", "Đăng từng tệp riêng, ảnh mở đầu rõ chủ thể, các ảnh sau bổ sung chi tiết."],
  L11: ["Ảnh trích dẫn", "A", "Đặt trích dẫn đã xác minh và tên người nói trong vùng trống dễ đọc."],
  L12: ["Ảnh tin tức", "A", "Ảnh tràn viền, chuyển tối ở đáy, tiêu đề ngắn, không hộp viền."],
  L13: ["Quá khứ và hiện tại", "AB", "Ảnh cũ bên trái, ảnh mới bên phải, đối chiếu đúng nhân vật và thời điểm."],
  L14: ["Ảnh nhỏ lồng góc", "AAB", "Ảnh chính tràn khung, lồng ảnh phụ ở góc dưới, tránh che mặt."],
  L15: ["Tư liệu báo chí", "A", "Giữ bối cảnh gốc, ghi nguồn và thời điểm đã kiểm chứng trong chú thích."],
  L16: ["Nền màu Facebook", "COLOR", "Bài chữ ngắn trên nền màu có sẵn của Facebook, không tải tệp ảnh."],
} as const;
export type LayoutId = keyof typeof layouts;
export const layoutsEn: Record<LayoutId, readonly [string, string, string]> = {
  L01: ["Close-up portrait", "A", "Crop close to the face while keeping eyes and expression sharp."],
  L02: ["Wide shot", "A", "Frame the subject in a wide setting while preserving location details."],
  L03: ["Top-bottom split", "A/B", "Stack two related moments vertically."],
  L04: ["Left-right split", "AB", "Split horizontally and align eye levels across both subjects."],
  L05: ["Hero left + two right", "AAB/AAC", "Main image on the left (56%) with two detail shots on the right and a 6–8 px white gutter."],
  L06: ["Hero top + two bottom", "AA/AA/BC", "Main image across the top with two side-by-side detail shots underneath."],
  L07: ["Four-photo grid", "AB/CD", "Four equal tiles arranged in reading order from left to right."],
  L08: ["Five-photo centerpiece", "BAAC/DAAE", "Main image centered with four supporting moments flanking both sides."],
  L09: ["Nine-photo grid", "ABC/DEF/GHI", "Nine equal cells labeled A–I for viewer comparison."],
  L10: ["Multi-photo album", "ABC", "Upload each file separately: clear lead subject first, supporting details after."],
  L11: ["Quote card", "A", "Place a verified quote and speaker attribution inside clean negative space."],
  L12: ["News headline photo", "A", "Full-bleed photo with subtle bottom gradient and concise headline, no heavy border."],
  L13: ["Then and now", "AB", "Archival photo on the left, recent photo on the right, matching subject and era."],
  L14: ["Corner picture-in-picture", "AAB", "Full-frame main photo with a secondary inset at the bottom corner without covering faces."],
  L15: ["Press archive photo", "A", "Preserve original framing and credit verified source and date in the caption."],
  L16: ["Facebook native color background", "COLOR", "Short text-only post using Facebook's native color background. No image file."],
};
export const layoutIds = Object.keys(layouts) as LayoutId[];
export const isLayout = (id: unknown): id is LayoutId => typeof id === "string" && Object.hasOwn(layouts, id);
export function layoutBrief(id: LayoutId, count = 3, lang: "vi" | "en" = "vi") {
  const dict = lang === "en" ? layoutsEn : layouts;
  const [name, grid, instruction] = dict[id];
  const album = id === "L10", nativeColor = id === "L16";
  const sources = nativeColor ? 0 : album ? ([3, 4, 5].includes(count) ? count : 3) : new Set(grid.replaceAll("/", "")).size;
  const text =
    lang === "en"
      ? `${id} · ${name} · ${nativeColor ? "0 image files · native Facebook background" : `${sources} source photo${sources > 1 ? "s" : ""} · ${album ? `${sources} separate files` : "1 post file"} · 4:5 (1080×1350)`}. ${instruction}`
      : id + " · " + name + " · " + (nativeColor ? "0 tệp ảnh · nền màu Facebook có sẵn" : sources + " ảnh nguồn · " + (album ? sources + " tệp rời" : "1 tệp đăng") + " · 4:5 (1080×1350)" ) + ". " + instruction;
  return { name, sources, files: nativeColor ? 0 : album ? sources : 1, instruction, text };
}
// A planning menu leaves the album size open. Concrete production slots keep exact counts.
export function layoutMenuEntry(id:LayoutId) {
  const brief = layoutBrief(id, 3, "en");
  return id === "L10"
    ? "L10 · " + brief.name + " · 3–5 source photos · 3–5 separate files (one per source) · 4:5 (1080×1350). " + brief.instruction
    : brief.text;
}
export function attachLayoutSuggestions(posts: FacebookPost[], slots: readonly {sampleEnglishCaption: string; layoutId?: LayoutId}[]) {
  const key = (text: string) => typeof text === "string" ? text.normalize("NFC").trim().replace(/\s+/g, " ") : "";
  const proposals = new Map<string, LayoutId | undefined>();
  for (const slot of slots) {
    const caption = key(slot?.sampleEnglishCaption);
    if (caption) proposals.set(caption, proposals.has(caption) || !isLayout(slot.layoutId) ? undefined : slot.layoutId);
  }
  const seen = new Set<string>();
  for (const post of posts) {
    const caption = key(post.caption);
    if (seen.has(caption)) proposals.delete(caption);
    seen.add(caption);
  }
  for (const post of posts) {
    const suggestion = proposals.get(key(post.caption));
    if (suggestion && post.contentKind !== "video" && !actualLayout(post)) post.aiLayoutSuggestion = suggestion;
  }
}

export function actualLayout(p: FacebookPost) {
  if (p.contentKind === "video") return;
  if (isLayout(p.layoutId)) return p.layoutId;
  if (p.layoutId !== null && p.metrics.insights?.fbAttachmentType === "multi_photo" && [3, 4, 5].includes(p.assets.filter((a) => a.mediaType === "image").length)) return "L10";
}
export function layoutHistory(posts: readonly FacebookPost[], now = Date.now()) {
  const eligible = posts.flatMap(p=>{
    if(p.status!=="posted" || published(p)<now-90*day) return [];
    const sample=checkpoint(p,24,now);
    if(!sample) return [];
    const current=sample.at===p.metrics.fetchedAt;
    const metrics={...p.metrics,...sample,fetchedAt:sample.at,missing:[],reach:sample.reach??0,reachKnown:sample.reach!=null,
      linkClicks:sample.linkClicks??0,clicksKnown:sample.linkClicks!=null,
      web:current?p.metrics.web:undefined,insights:current?p.metrics.insights:undefined};
    return [{...p,metrics}];
  });
  return layoutIds.map((id) => {
    const group = eligible.filter((p) => actualLayout(p) === id);
    const links = group.filter((p) => !["Chưa rõ", "0-Link"].includes(linkType(p)));
    const organic = group.filter((p) => linkType(p) === "0-Link" && p.metrics.reach > 0);
    const rate = median(organic.map(({ metrics: m }) => (100 * (m.reactions + m.comments + m.shares)) / m.reach));
    const { ctr, ctrN } = stats(links);
    return { id, n: group.length, reach: stats(group).reach, clicks: stats(links).clicks, clickN: links.filter((p) => clicks(p) != null).length, ctr, ctrN, rate, rateN: organic.length };
  });
}
export type LayoutHistory = ReturnType<typeof layoutHistory>;
export const linkLayouts: LayoutId[] = ["L03", "L05", "L06", "L13", "L14"];
export function recommendLayouts(history: LayoutHistory, link: boolean, offset: number, used: Set<LayoutId>) {
  const pool = link ? linkLayouts : layoutIds;
  const rotating = [...pool.slice(offset % pool.length), ...pool.slice(0, offset % pool.length)].filter((id) => !used.has(id));
  const ranked = history.filter((h) => !used.has(h.id) && (link ? layoutBrief(h.id).sources > 1 && h.id !== "L10" && h.ctrN >= 5 : h.rateN >= 5)).sort((a, b) => (link ? b.ctr! - a.ctr! : b.rate! - a.rate!));
  const best = ranked[0];
  const choices = best ? [best.id] : rotating;
  const reason = best ? (link ? "CTR " + best.ctr!.toFixed(2) + "% trên " + best.ctrN + " bài có link" : "Trung vị tương tác/tiếp cận " + best.rate!.toFixed(2) + "% trên " + best.rateN + " bài không link") : "Thử nghiệm luân phiên vì chưa đủ 5 bài có số đo phù hợp cho mỗi bố cục khả dụng.";
  return { choices, reason };
}
