import type { FacebookPost } from "../../../types/facebookVia";
import { checkpoint } from "./smartScan.js";
import { clicks, day, linkType, median, published, stats } from "./marketingAnalytics.js";

export const layouts = {
  L01: ["Chân dung cận mặt", "A", "Cắt cận khuôn mặt, giữ mắt và biểu cảm rõ nét."],
  L02: ["Toàn cảnh", "A", "Đặt nhân vật trong bối cảnh rộng, giữ chi tiết địa điểm."],
  L03: ["Ghép đôi trên dưới", "A/B", "Hai cảnh liên quan, ghép sát hoặc kẻ trắng mảnh hơi nghiêng."],
  L04: ["Ghép đôi trái phải", "AB", "Hai nửa liền nhau, cân tầm mắt, ưu tiên hướng nhìn vào giữa."],
  L05: ["Ghép 3 ảnh vát chéo", "AAB/AAC", "Ảnh chính toàn thân, bên kia là chân dung và ảnh hoạt động. Viền trắng mảnh, đường chia gấp khúc."],
  L06: ["Ảnh lớn trên hoặc dưới", "AA/AA/BC", "Ảnh lớn trên hoặc dưới, hai ảnh còn lại đặt cạnh nhau."],
  L07: ["Lưới bốn ảnh", "AB/CD", "Bốn ô bằng nhau, đọc từ trái sang phải."],
  L08: ["Ghép năm ảnh", "BAAC/DAAE", "Ảnh chính ở giữa, bốn khoảnh khắc phụ ở hai bên."],
  L09: ["Lưới chín ảnh", "ABC/DEF/GHI", "Chín ô đều nhau, đánh dấu A–I để người xem đối chiếu."],
  L10: ["Album ảnh rời", "ABC", "Đăng từng tệp riêng, ảnh mở đầu rõ chủ thể, các ảnh sau bổ sung chi tiết."],
  L11: ["Ảnh trích dẫn", "A", "Chuyển tối mềm ở đáy. Chữ trắng đậm căn giữa, dấu ngoặc giữa hai nét mảnh màu Page."],
  L12: ["Ảnh tin tức", "A", "Ảnh tràn viền, tối dần phía dưới. Nhãn đỏ vát chéo bên trái, hai sọc đỏ và gạch trắng. Tiêu đề trắng hai dòng căn giữa, chừa khoảng trống dưới đáy."],
  L13: ["Quá khứ và hiện tại", "AB", "Ảnh cũ bên trái, ảnh mới bên phải, đối chiếu đúng nhân vật và thời điểm."],
  L14: ["Ảnh nhỏ lồng góc", "AAB", "Ảnh phụ hình tròn viền trắng mảnh ở góc trống, tránh mặt và vùng chữ."],
  L15: ["Tư liệu báo chí", "A", "Giữ bối cảnh gốc, ghi nguồn và thời điểm đã kiểm chứng trong chú thích."],
  L16: ["Chữ trên ảnh", "A", "Ảnh tràn khung, tối dần phía dưới. Chữ trắng in hoa, đậm nghiêng, căn giữa 2–4 dòng, không dải tin."],
  L17: ["Lưới 6 chân dung có tên", "ABC/DEF", "Sáu chân dung thật 2 hàng × 3 cột. Mỗi ô ghi tên, vai hoặc vị trí, năm hay tuổi đã kiểm chứng. Dải tiêu đề tối ở đáy."],
  L18: ["Xưa và nay cả nhóm", "ABCD/EFGH", "Hàng trên 4 ảnh xưa, hàng dưới 4 ảnh nay cùng thứ tự người. Mỗi ô ghi tên và tuổi hoặc năm. Dải tiêu đề giữa hai hàng."],
  L19: ["Ngôi sao và 4 vai diễn", "BAD/CAE", "Chân dung lớn ở cột giữa, hai ảnh vai diễn mỗi bên. Mỗi ảnh vai ghi tên phim và năm đã kiểm chứng."],
  L20: ["Lưới 9 vai diễn", "ABC/DEF/GHI", "Chín ô vai diễn 3×3 theo thứ tự năm, mỗi ô ghi tên phim, năm và tên vai."],
  L21: ["Dòng thời gian tuổi", "AB/CD", "Bốn chân dung cùng một người qua bốn giai đoạn, mỗi ô ghi tuổi và năm chụp đã kiểm chứng."],
  L22: ["Dàn diễn viên xưa và nay theo cặp", "ABCDEF/GHIJKL", "Dải tiêu đề tên phim và năm; sáu cặp ô xưa và nay, mỗi cặp ghi tên, tuổi lúc đó và tuổi hiện nay hoặc năm mất."],
  L23: ["Một đời người", "AAA/BCD", "Chân dung lớn phía trên, tên và năm sinh – năm mất (hoặc lời chúc sinh nhật) ở giữa, ba ảnh thật ở ba giai đoạn bên dưới, mỗi ảnh ghi năm."],
} as const;
export type LayoutId = keyof typeof layouts;
export const layoutsEn: Record<LayoutId, readonly [string, string, string]> = {
  L01: ["Close-up portrait", "A", "Crop close to the face while keeping eyes and expression sharp."],
  L02: ["Wide shot", "A", "Frame the subject in a wide setting while preserving location details."],
  L03: ["Top-bottom split", "A/B", "Stack related scenes edge to edge or with a fine, slightly tilted white seam."],
  L04: ["Left-right split", "AB", "Join two portraits edge to edge, eyes aligned and facing inward when possible."],
  L05: ["Angled triptych", "AAB/AAC", "Three distinct moments of one subject. Full-height hero on the right, portrait upper left and activity lower left. Thin white seams: bend the vertical divider toward the stacked panels from x54% at top to x47% at y53%, then x52% at bottom. Slope the short seam from y55% at left up to that joint. Mirror for left."],
  L06: ["Wide hero + two details", "AA/AA/BC", "Wide hero above or below two equal side-by-side details."],
  L07: ["Four-photo grid", "AB/CD", "Four equal tiles arranged in reading order from left to right."],
  L08: ["Five-photo centerpiece", "BAAC/DAAE", "Main image centered with four supporting moments flanking both sides."],
  L09: ["Nine-photo grid", "ABC/DEF/GHI", "Nine equal cells labeled A–I for viewer comparison."],
  L10: ["Multi-photo album", "ABC", "Upload each file separately: clear lead subject first, supporting details after."],
  L11: ["Quote card", "A", "Verified quote only. Fade to black, center bold white text below a quotation mark flanked by two fine lines in Page colors. Credit speaker in caption."],
  L12: ["News headline photo", "A", "Full-bleed photo with a soft dark fade at the bottom. Keep faces above the NEWS treatment."],
  L13: ["Then and now", "AB", "Archival photo on the left, recent photo on the right, matching subject and era."],
  L14: ["Corner picture-in-picture", "AAB", "Place a thin white circular inset in a free corner clear of faces and text."],
  L15: ["Press archive photo", "A", "Preserve original framing and credit verified source and date in the caption."],
  L16: ["Text over photo", "A", "One full-bleed photo with a soft black fade at the bottom. Keep faces above the text."],
  L17: ["Six-portrait name grid", "ABC/DEF", "Six real head-and-shoulders portraits in 2 rows × 3 columns with thin dark seams, eyes at a similar height. Each cell carries the person's name, their role or position and a verified year range or age over a soft dark fade. A dark headline band (1–2 lines) fills the bottom fifth."],
  L18: ["Group then and now", "ABCD/EFGH", "Top row: four archival photos from the same work, team or era; bottom row: four recent photos of the same people in the same order. A year tag on each row, the name and age (or year) under every face, and a dark headline band between the rows, e.g. <TITLE> · <N> YEARS LATER."],
  L19: ["Star and four roles", "BAD/CAE", "Large portrait in the centre column, two role stills on each side. Each still is labelled with its verified film or show title and year."],
  L20: ["Nine-role grid", "ABC/DEF/GHI", "Nine role stills in a 3×3 grid in year order, each labelled with title, year and character name."],
  L21: ["Age timeline", "AB/CD", "Four portraits of the same person at four stages, each labelled with the verified age and the year it was taken."],
  L22: ["Cast then and now in pairs", "ABCDEF/GHIJKL", "A title band with the film and year; six then-and-now pairs, each labelled with the name, the age then and the age now or year of death."],
  L23: ["One life in four photos", "AAA/BCD", "For a birthday or a remembrance. A large portrait on top, the name with the years of the life (or the birthday wish) under it, then three genuine photos of the same person from three periods, oldest first, each labelled with its year."],
};
export const layoutIds = Object.keys(layouts) as LayoutId[];
export const isLayout = (id: unknown): id is LayoutId => typeof id === "string" && Object.hasOwn(layouts, id);
export const treatments = {
  CLEAN: ["Không chữ", "Clean photo", "L05", "Let related photos tell the story. No labels or decorative bars."],
  QUOTE: ["Trích dẫn", "Quote", "L11", "Verified quote in Archivo Black uppercase (white with optional gold highlight on the key phrase), centered between 60px safe margins over a soft, shadow-like dark fade with no visible top edge that stays low behind the text, about 88% dark just above the first line and about 96% at the bottom, so every line sits on clean dark with ~7.5% bottom margin. Use Page accents."],
  NEWS: ["Tin tức", "News", "L12", "On a soft, shadow-like dark fade with no visible top edge that stays low behind the text, about 88% dark just above the first line and about 96% at the bottom, so every line sits on clean dark, place a slanted red ribbon at left at 75% height with two red slashes and a short white underline. Center a two-line Archivo Black white uppercase headline at 85–91% height with a 7.5% bottom safe margin. Use BREAKING NEWS only for genuine breaking news."],
  QUESTION: ["Câu hỏi nền giấy", "Paper question", "QUESTION", "Photo above (70%), compact warm ivory paper panel in the bottom 30%. Center Archivo Black uppercase black text with the final key phrase in red and safe 6.5% bottom margin."],
  SIGN: ["Cầm bảng", "Holding a sign", "SIGN", "A smiling fan facing the camera, both hands gripping the side edges of a warm ivory paper sign across the lower torso. Keep the face clear. Archivo Black uppercase lettering in black ink like L16, final key phrase in red, centred on the sign. Never fabricate an endorsement."],
  MATCHUP: ["Đối đầu", "Matchup", "MATCHUP", "Two portraits of the same kind, crop and era, eyes level and facing inward; each side named in gold over its own photo, a compact Archivo Black centre word (VS for sports, OR otherwise) and one short line grouped low under the names, over the same smooth dark fade used for text over photos. No event text, logos or posters behind the subjects."],
  INFO: ["Đồ họa dữ liệu", "Infographic", "INFO", "Use verified figures and short labels in Archivo Black over the same smooth dark fade. On L09 use A–I only, no statistics. On L17 and L18 label every face with name plus verified role, years or age, and keep the headline band short."],
  HEADLINE: ["Tiêu đề lớn", "Headline", "HEADLINE", "One sentence that tells the whole story in 3–4 lines of Archivo Black uppercase, centred low over the same soft dark fade; the names and key words in gold, the rest white. No ribbon, badge or BREAKING NEWS."],
  OVERLAY: ["Chữ trên ảnh", "Text over photo", "L16", "Center 2–4 short lines of Archivo Black uppercase text (white with optional gold highlight on the key phrase) directly over a soft, shadow-like dark fade with no visible top edge that stays low behind the text, about 88% dark just above the first line and about 96% at the bottom, so every line sits on clean dark with a 7.5% bottom safe margin. Use a question or hook, no ribbon, badge or BREAKING NEWS."],
  BIRTHDAY: ["Sinh nhật", "Birthday", "BIRTHDAY", "For a living person only. A warm, clear portrait with the wish low on the photo: HAPPY, the age very large in gold, BIRTHDAY and the name in gold. The name fits one line. Nothing else on the image."],
  HEAVENLY: ["Sinh nhật người đã mất", "Heavenly birthday", "HEAVENLY", "For the birthday of someone who has died. A gentle portrait with HAPPY HEAVENLY BIRTHDAY in soft gold, the name in cream, the years of the life and the age they would have turned today."],
  MEMORIAL: ["Tưởng nhớ", "In memory", "MEMORIAL", "For a death or its anniversary. A calm portrait in quiet colours with REMEMBERING, the name and the years of the life in white. No bright colours, no emoji, no RIP."],
  WEDDING: ["Kỷ niệm ngày cưới", "Wedding anniversary", "WEDDING", "For a couple still married: a warm photo of both of them together, HAPPY, the years large in soft rose, ANNIVERSARY and both names on one line joined by AND. When one of them has died it becomes a quiet card: MARRIED ON THIS DAY, the names, the years of the marriage and how long they were together. Never for a divorced couple."],
  ANNIVERSARY: ["Ngày ra phim, ra nhạc và mốc lớn", "Release or milestone", "ANNIVERSARY", "For the date a film, show, album or song came out, or a famous game or opening. A real picture from that very work or day, with <N> YEARS AGO TODAY in gold, the title large in white on one line and the year in gold."],
} as const;
export type Treatment = keyof typeof treatments;
export const isTreatment = (value: unknown): value is Treatment => typeof value === "string" && Object.hasOwn(treatments, value);
// Each row lists valid treatments in preference order for the copied plan.
const styleOptions: Record<LayoutId, readonly Treatment[]> = {
  L01: ["CLEAN", "HEADLINE", "QUESTION", "BIRTHDAY", "HEAVENLY", "MEMORIAL", "WEDDING", "ANNIVERSARY"], L02: ["CLEAN", "HEADLINE", "QUESTION", "SIGN", "INFO", "BIRTHDAY", "HEAVENLY", "MEMORIAL", "WEDDING", "ANNIVERSARY"],
  L03: ["CLEAN", "HEADLINE"], L04: ["CLEAN", "MATCHUP", "HEADLINE"], L05: ["CLEAN"], L06: ["CLEAN"],
  L07: ["CLEAN"], L08: ["CLEAN"], L09: ["INFO"], L10: ["CLEAN"],
  L11: ["QUOTE"], L12: ["NEWS"], L13: ["CLEAN", "HEADLINE", "BIRTHDAY", "WEDDING", "ANNIVERSARY"], L14: ["CLEAN", "INFO", "HEADLINE"],
  L15: ["CLEAN"], L16: ["OVERLAY"], L17: ["INFO"], L18: ["INFO"],
  L19: ["INFO"], L20: ["INFO"], L21: ["INFO"], L22: ["INFO"], L23: ["INFO"],
};
export function layoutStyles(id: LayoutId, documentary: boolean) {
  return styleOptions[id].filter(style => !documentary || !["SIGN", "MATCHUP", "BIRTHDAY", "HEAVENLY", "WEDDING", "ANNIVERSARY"].includes(style));
}
// Birthdays and remembrances have their own designs; the event of the slot picks the design, never a rotation.
export const eventStyles: readonly Treatment[] = ["BIRTHDAY", "HEAVENLY", "MEMORIAL", "WEDDING", "ANNIVERSARY"];
export type EventLook = { kind: "birthday" | "death" | "wedding" | "release" | "milestone"; gone: boolean; years: number; belated?: boolean };
export function eventPairs(e: EventLook, documentary: boolean) {
  const fits = (pairs: string[]) => pairs.filter(pair => layoutStyles(pair.slice(0, 3) as LayoutId, documentary).includes(pair.slice(4) as Treatment)) as `${LayoutId}:${Treatment}`[];
  // Two people, or then and now, need width; a work is shown by one real still first.
  if (e.kind === "wedding") return fits(["L01:WEDDING", "L13:WEDDING", "L02:WEDDING"]);
  if (e.kind === "release" || e.kind === "milestone") return fits(["L02:ANNIVERSARY", "L01:ANNIVERSARY", "L13:ANNIVERSARY"]);
  const style: Treatment = e.kind === "death" ? "MEMORIAL" : e.gone ? "HEAVENLY" : "BIRTHDAY";
  const single = [`L01:${style}`, `L02:${style}`, ...(style === "BIRTHDAY" ? ["L13:BIRTHDAY"] : [])];
  // A round number deserves the whole life; a late wish stays a simple card because L23 has no belated line.
  const pairs = e.belated ? single : e.years % 10 === 0 ? ["L23:INFO", ...single] : [...single, "L23:INFO"];
  return fits(pairs);
}
export const variants = { L05: "RIGHT", L06: "BOTTOM" } as const;
export function variantFor(id: LayoutId, variant: unknown) {
  return (id === "L05" || id === "L06") && variant === variants[id] ? variants[id] : undefined;
}
export const layoutPreviewPath = (id: LayoutId | Treatment | "RIGHT" | "BOTTOM") => `/facebook/layout-previews/${id}.png`;
export const layoutGuidePath = "/facebook/layout-previews/layout-guide.png";
// One renderer draws every layout (fonts, fades, seams, spacing), so production images match the previews exactly.
export const layoutRendererBrief = "Shared renderer: build every layout with the app's own renderer so fonts, dark fades, seams and line spacing match the previews exactly. In the Dựng Phim AI project folder (the folder that serves the layout previews) run: powershell -NoProfile -ExecutionPolicy Bypass -Command \"& 'scripts/render-facebook-post-layout.ps1' -LayoutId <ID> -ImageStyle <STYLE> -Photos '<photo 1>','<photo 2>' -SubjectBoxes '<box 1>;<box 2>' -OutputPath '<post folder>/media.png'\" (use -Command, because -File joins a list into one value; put every text in single quotes and double an apostrophe: 'O''Hara'). Add -Lines (one on-image line per item) and -HighlightLines (gold lines) for text treatments; -LayoutVariant RIGHT or BOTTOM for L05/L06; -Title, -StatValues and -StatLabels for INFO on L02/L14; -Title (the short centre word, normally VS), -LeftLabel, -RightLabel and a required short -Subtitle (question or hook) for MATCHUP; -CellNames, -CellRoles and -CellNotes for L17; -CellNames, -CellNotes and -RowLabels for L18; -SignBox x,y,width,height (the blank sign on the final canvas) for SIGN; -SubjectBoxes is required on every layout: open each photo, then give one box per photo in panel order as 'x,y,w,h;x,y,w,h' (fractions 0–1 of that photo) around the head and shoulders of everyone who matters, including the hands or instrument when the story needs them. The renderer keeps the whole box inside its cell and refuses, saving nothing, when a person would be cut, a face would sit under the text or a photo is too small to be sharp; then use another photo of the same person and moment, never a loose or false box. BIRTHDAY needs -PersonName and -Age (add -Belated for a late wish); HEAVENLY needs -PersonName, -Age (the age they would have turned) and -LifeYears '1936 - 2017'; MEMORIAL needs -PersonName and -LifeYears; WEDDING needs -PersonName 'Rose & Carl Miller' and -Age (years married), plus -LifeYears '1958 - 2008' when one of them has died (then -Age is the years they had together); ANNIVERSARY needs -Title (the film, album or moment), -Age (how many years ago) and -Subtitle (the year); L23 needs -PersonName, -LifeYears (or -Age for a living person) and -CellNotes with the three years. For L10 pass the post folder as -OutputPath (it writes media_01.png onward). Restore each source photo before rendering, never the finished image. Only if PowerShell or the project folder is unavailable, reproduce the preview and inline geometry by hand.";
export function layoutBrief(id: LayoutId, count = 3, lang: "vi" | "en" = "vi") {
  const dict = lang === "en" ? layoutsEn : layouts;
  const [name, grid, instruction] = dict[id];
  const album = id === "L10";
  const sources = album ? ([3, 4, 5].includes(count) ? count : 3) : new Set(grid.replaceAll("/", "")).size;
  const text =
    lang === "en"
      ? `${id} · ${name} · ${sources} source photo${sources > 1 ? "s" : ""} · ${album ? `${sources} separate files` : "1 post file"} · 4:5 (1080×1350). ${instruction}`
      : id + " · " + name + " · " + (sources + " ảnh nguồn · " + (album ? sources + " tệp rời" : "1 tệp đăng") + " · 4:5 (1080×1350)" ) + ". " + instruction;
  return { name, sources, files: album ? sources : 1, instruction, text };
}
// A planning menu leaves the album size open. Concrete production slots keep exact counts.
export function layoutMenuEntry(id:LayoutId) {
  const brief = layoutBrief(id, 3, "en");
  return id === "L10"
    ? "L10 · 3–5 source photos · 3–5 separate files. Lead with the subject, then details. Never export a stack graphic."
    : id + " · " + brief.name + " (" + brief.sources + "). " + brief.instruction;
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
  if (p.layoutId === "L16" && String(p.imageStyle) === "NATIVE") return;
  if (isLayout(p.layoutId)) return p.layoutId;
  if (p.layoutId !== null && p.metrics.insights?.fbAttachmentType === "multi_photo" && [3, 4, 5].includes(p.assets.filter((a) => a.mediaType === "image").length)) return "L10";
}
export function layoutHistory(posts: readonly FacebookPost[], now = Date.now()) {
  const eligible = posts.flatMap(p=>{
    if(p.publishedWithoutImage || p.status!=="posted" || published(p)<now-90*day) return [];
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
export const linkLayouts: LayoutId[] = ["L03", "L05", "L06", "L13", "L14", "L18", "L19", "L22"];
// Group layouts need 6–8 matched photos of named people: planned only where a slot allows them, never by blind rotation.
export const groupLayouts: readonly LayoutId[] = ["L17", "L18", "L19", "L20", "L21", "L22", "L23"];
export function recommendLayouts(history: LayoutHistory, link: boolean, offset: number, used: Set<LayoutId>) {
  const pool = (link ? linkLayouts : layoutIds).filter((id) => !groupLayouts.includes(id));
  const rotating = [...pool.slice(offset % pool.length), ...pool.slice(0, offset % pool.length)].filter((id) => !used.has(id));
  const ranked = history.filter((h) => !used.has(h.id) && (link ? layoutBrief(h.id).sources > 1 && h.id !== "L10" && h.ctrN >= 5 : h.rateN >= 5)).sort((a, b) => (link ? b.ctr! - a.ctr! : b.rate! - a.rate!));
  const best = ranked[0];
  const choices = best ? [best.id] : rotating;
  const reason = best ? (link ? "CTR " + best.ctr!.toFixed(2) + "% trên " + best.ctrN + " bài có link" : "Trung vị tương tác/tiếp cận " + best.rate!.toFixed(2) + "% trên " + best.rateN + " bài không link") : "Thử nghiệm luân phiên vì chưa đủ 5 bài có số đo phù hợp cho mỗi bố cục khả dụng.";
  return { choices, reason };
}
