// Advisory check for finished Facebook drafts: does the reader learn the point at once, does the image
// show the same person, does it sound like a person? It reports only; it never edits a post.
// Usage: node scripts/check-facebook-post.mjs "<post folder>" ["<post folder>" …]
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const cliches = ["still shine", "quiet loyalty", "grace under pressure", "radiate", "stood the test of time", "never wavered",
  "one of the most enduring", "a true legend", "forever in our hearts", "what inspires you most", "favorite moment",
  "still resonates", "still warms", "to this day", "a reminder that", "proof that", "it proves", "behind the scenes of", "little did", "changed everything"];
const eventWords = {
  birthday: /birthday|\bturns\b|would have (been|turned)|\bturned (\d|\w+(ty|teen)\b)/i,
  tribute: /\b(died|dies|death|passed away|lost|goodbye|gone|years? (ago|without))\b/i,
  anniversary: /anniversary|years? (ago|later|old|together)|on this day/i,
};
const months = "January|February|March|April|May|June|July|August|September|October|November|December";
const fullDate = new RegExp("\\b(?:" + months + ")\\s+\\d{1,2}\\b", "g");
const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const sentences = (s) => s.replace(/\s+/g, " ").match(/[^.!?]+[.!?]*["”']?/g)?.map((x) => x.trim()).filter(Boolean) ?? [];
const names = (s) => [...s.matchAll(/\b\p{Lu}[\p{L}'’-]+(?:\s+(?:\p{Lu}\.\s+)?\p{Lu}[\p{L}'’-]+)+/gu)].map((m) => m[0]);
const usDate = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
const note = (notes, label) => new RegExp(label + ":\\s*([^·\\n]+)", "i").exec(notes || "")?.[1].trim() ?? "";

/** Findings for one post: [code, Vietnamese advice]. */
export function checkPost(caption, post = {}) {
  const out = [];
  const add = (code, text) => out.push([code, text]);
  const body = caption.replace(/\r/g, "").trim();
  const all = sentences(body), lead = all.slice(0, 2).join(" "), format = post.contentFormat || "";
  const link = post.role === "I" || post.role === "J";
  if (!body) { add("empty", "Chưa có caption."); return out; }
  if (eventWords[format] && !eventWords[format].test(lead)) add("buried-event", "Hai câu đầu chưa nói rõ sự kiện (" + format + "). Đưa tên và sự kiện lên câu 1.");
  if (eventWords[format] && !String(post.imageText || "").trim()) add("event-not-on-image", "Bài sự kiện nhưng ảnh không có chữ. Chọn kiểu có chữ nếu slot cho phép.");
  if (names(body).length && !names(lead).length && !/\b(we|you|your)\b/i.test(lead)) add("late-name", "Hai câu đầu chưa có tên nhân vật.");
  const eventDate = note(post.notes, "Event date");
  if (/^\d{4}-\d\d-\d\d$/.test(eventDate) && post.scheduledAt) {
    const seen = usDate(post.scheduledAt);
    if (seen < eventDate) add("too-early", "Người đọc Mỹ thấy bài ngày " + seen + ", trước sự kiện " + eventDate + ".");
    if (seen > eventDate && /\btoday\b/i.test(body)) add("too-late", "Bài lên ngày " + seen + " ở Mỹ nên không viết \"today\" cho ngày " + eventDate + ".");
  }
  const shown = note(post.notes, "Photo subjects"), first = names(lead)[0];
  if (shown && first && !plain(first).split(/\s+/).some((w) => w.length > 2 && plain(shown).split(/[^a-z0-9]+/).includes(w)))
    add("wrong-face", "Caption mở bằng " + first + " nhưng ảnh chỉ có: " + shown + ".");
  if (/—|\s–\s/.test(body)) add("dash", "Có gạch ngang dài. Tách câu hoặc dùng dấu phẩy.");
  const found = cliches.filter((c) => plain(body).includes(c));
  if (found.length) add("cliche", "Cụm sáo: " + found.join(", ") + ".");
  if (/\b(?:nearly|almost|more than|over)\s+(?:\w+\s+){1,2}(?:decades|years)\b/i.test(body)) add("stock-time", "\"Nearly/more than … decades\" nghe như tiểu sử. Nói số năm cụ thể hoặc bỏ.");
  if (/\b(?:didn['’]t|did not|wasn['’]t|was not|not|never)\b[^.!?]{2,60}[,;]?\s+(?:but|instead)\b/i.test(body)) add("not-but", "Cấu trúc \"not X, but Y\". Nói thẳng ý sau.");
  if (/,\s+(?:proving|turning|reminding|making|showing|leaving|leading|cementing|marking|becoming)\b/i.test(body)) add("ing-tail", "Đuôi \", …ing\" giải thích hộ người đọc. Cắt hoặc tách câu.");
  if ((body.match(fullDate) || []).length > 1) add("dates", "Hơn một ngày tháng đầy đủ.");
  if (new Set(body.match(/\b(?:19|20)\d\d\b/g)).size > 3) add("years", "Quá nhiều năm, đọc như tiểu sử.");
  const counts = all.map((s) => s.split(" ").length);
  if (counts.length >= 3 && counts.reduce((a, b) => a + b, 0) / counts.length > 20) add("long-sentences", "Câu trung bình trên 20 từ.");
  if (!link && ["Q", "C", "V"].includes(post.role) && !body.split("\n").filter((l) => l.trim()).slice(0, eventWords[format] ? 2 : 1).join(" ").includes("?")) add("no-question", "Vai " + post.role + " cần câu hỏi ngay dòng đầu" + (eventWords[format] ? " hoặc dòng 2 sau sự kiện." : "."));
  const top = body.split("\n").filter((l) => l.trim()).slice(0, 2).join(" ");
  if (/would have (been|turned)|has died|heavenly|remembered/i.test(String(post.notes || "")) && /happy\b[^.!?\n]{0,30}birthday/i.test(top)
    && (/happy\s+\d+(st|nd|rd|th)\s+birthday/i.test(top) || !/heaven|\blate\b|\bmiss(ed|ing)?\b|remember|would have|without (him|her|you)|\blost\b|\bgone\b/i.test(top)))
    add("wish-to-deceased", "Người này đã mất: chúc được, nhưng dòng 1 hoặc 2 phải cho biết điều đó (heavenly, we miss you, would have turned) và không ghi tuổi như còn sống.");
  const style = String(post.imageStyle || ""), layout = String(post.layoutId || "");
  const eventLook = { birthday: ["BIRTHDAY", "HEAVENLY"], tribute: ["MEMORIAL"], anniversary: ["WEDDING", "ANNIVERSARY", "MEMORIAL"] }[format];
  if (eventLook && style && layout !== "L23" && !eventLook.includes(style)) add("event-style", "Bài " + ({ birthday: "sinh nhật", tribute: "tưởng nhớ", anniversary: "kỷ niệm" }[format]) + " nên dùng mẫu riêng (" + eventLook.join("/") + (format === "anniversary" ? "" : " hoặc L23") + "), đang dùng " + layout + ":" + style + ".");
  if (style === "BIRTHDAY" && /heavenly|would have (been|turned)|has died|we (still )?miss you/i.test(body)) add("living-card", "Caption nói người này đã mất nhưng ảnh dùng mẫu BIRTHDAY của người còn sống. Đổi sang HEAVENLY.");
  // Every photo is written down with its work and year, so a wrong film or decade is visible at a glance.
  if (post.contentKind !== "video" && post.imageSourceMode && post.imageSourceMode !== "AI_GENERATED") {
    const photos = /Photos:\s*(1\)[\s\S]*?)(?:\n|$|·\s*[A-Z][a-z]+(?: [a-z]+)?:)/.exec(String(post.notes || ""))?.[1] ?? "";
    const cells = photos.split(/\s*;?\s*\d+\)\s*/).filter(Boolean);
    if (!cells.length) add("no-photo-list", "Notes chưa ghi từng ảnh là ai, phim hay sự kiện nào, năm nào (Photos: 1) …).");
    const undatedCells = cells.map((c, i) => /\b(18|19|20)\d\d/.test(c) ? 0 : i + 1).filter(Boolean);
    if (undatedCells.length) add("photo-undated", "Ảnh " + undatedCells.join(", ") + " chưa ghi năm chụp hoặc năm phim.");
    const need = { L03: 2, L04: 2, L05: 3, L06: 3, L07: 4, L08: 5, L09: 9, L13: 2, L14: 2, L17: 6, L18: 8, L19: 5, L20: 9, L21: 4, L22: 12, L23: 4 }[layout] ?? 1;
    if (cells.length && cells.length < need) add("photo-count", layout + " cần " + need + " ảnh, notes mới ghi " + cells.length + ".");
    const years = (s) => (s.match(/\b(?:19|20)\d\d\b/g) || []).map(Number);
    const said = years(body), had = years(cells.join(" "));
    if (!eventWords[format] && said.length && had.length && !said.some((y) => had.some((h) => Math.abs(h - y) <= 3))) add("photo-era", "Caption nói năm " + [...new Set(said)].join(", ") + " nhưng ảnh là năm " + [...new Set(had)].join(", ") + ". Tìm ảnh đúng thời điểm.");
  }
  if (/\b(Rose Miller|Carl Miller|Ray Dolan)\b/.test(body)) add("sample-copy", "Đây là nhân vật ví dụ trong bản kế hoạch, không có thật. Viết lại bằng chuyện thật.");
  if (/\b(remarkable|testament to|enduring|iconic|beloved|legendary|heartwarming|unforgettable)\b/i.test(body)) add("told-feeling", "Có từ khen hoặc gọi tên cảm xúc hộ người đọc. Thay bằng một chi tiết nhìn thấy được.");
  return out;
}

/** Findings that only appear when the day's posts are read together. */
export function checkDay(items) {
  const out = [];
  if (items.length < 2) return out;
  const shapes = items.map((p) => plain(note(p.post.notes, "Shape")));
  if (shapes.some((s, i) => s && shapes.indexOf(s) !== i)) out.push(["same-shape", "Hai bài trong ngày cùng một dáng (Shape)."]);
  const free = items.filter((p) => !["Q", "C", "V"].includes(p.post.role));
  if (free.length >= 2 && free.every((p) => p.caption.trim().endsWith("?"))) out.push(["all-questions", "Mọi bài kể chuyện đều kết bằng câu hỏi."]);
  const openers = items.map((p) => plain(p.caption).split(/\s+/).slice(0, 3).join(" "));
  if (new Set(openers).size < openers.length) out.push(["same-opening", "Các bài mở đầu giống nhau."]);
  return out;
}

export function readPost(folder) {
  const read = (f) => fs.readFileSync(path.join(folder, f), "utf8").replace(/^\uFEFF/, "");
  const content = read("content.txt").replace(/\r/g, "");
  const caption = (/\[CAPTION\]\n([\s\S]*?)(?:\n\[COMMENT\]|$)/.exec(content)?.[1] ?? content).trim();
  return { folder, caption, post: JSON.parse(read("post.json")) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const items = [];
  for (const folder of process.argv.slice(2)) {
    try { items.push(readPost(folder)); } catch (error) { console.log(folder + "\n  ! Không đọc được: " + error.message); }
  }
  for (const item of items) {
    const found = checkPost(item.caption, item.post);
    console.log(path.basename(item.folder) + (found.length ? "" : ": đạt") + found.map(([code, text]) => "\n  - [" + code + "] " + text).join(""));
  }
  for (const [code, text] of checkDay(items)) console.log("Cả ngày: [" + code + "] " + text);
}
