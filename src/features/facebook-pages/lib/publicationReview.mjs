import { engagementBait, forcedChoice, normalizeCaption } from "./engagementRules.mjs";
import { readerConcerns, storyMatch, storySignals } from "./captionReview.mjs";

const filled = value => typeof value === "string" && !!value.trim() &&
  !/^(?:unknown|pending|none|n\/a|tbd|chưa rõ|\.\.\.|…)$/i.test(value.trim());
const instructions = /\b(?:you won't believe|what happened next (?:will|left)|the shocking truth|will leave you speechless)\b/i;
const hold = new Set(["engagement-bait","missing-rights","link-mismatch","unexpected-link","unresolved-link","empty","bare-link","no-photo-list","photo-count"]);
export const requiresReview = code => hold.has(code);

function destination(value) {
  try {
    const url = new URL(value);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return;
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) if (/^(?:utm_|fbclid$)/i.test(key)) url.searchParams.delete(key);
    url.searchParams.sort();
    return url.href.replace(/\/$/,"");
  } catch { return; }
}

export function publicationReview(caption, post) {
  const findings = [];
  const add = (code, message) => findings.push([code,message]);
  const comment = post.comment || "";
  for (const [field, text] of [["caption",caption],["ảnh",post.imageText],["bình luận",comment]]) {
    if (!text) continue;
    const clean = normalizeCaption(text);
    if (engagementBait(clean)) add("engagement-bait","Kiểm tra lời ép tương tác trong " + field + ". Hỏi về lựa chọn thật.");
    else if (forcedChoice.test(clean)) add("forced-choice","Bỏ yêu cầu gõ ký tự hoặc hứa đăng lại trong " + field + ".");
    if (instructions.test(clean)) add("clickbait","Nêu thông tin chính thay cho lời hứa giật gân trong " + field + ".");
  }
  const urls = comment.match(/https?:\/\/[^\s<>"]+/gi) ?? [];
  const linked = ["I","J"].includes(post.role);
  if (/https?:\/\/|\[LINK_BLOG\]/i.test(caption) ||
      ((urls.length || /\[LINK_BLOG\]/i.test(comment)) && (post.metrics?.web?.placement === "0-Link" || (post.role && !linked)))) {
    add("unexpected-link","Đối chiếu vị trí URL và quyền dùng link của bài.");
  }
  if (linked && (!urls.length || /\[LINK_BLOG\]/i.test(comment))) add("unresolved-link","Chưa có URL hoàn chỉnh trong bình luận đầu.");
  const expected = post.blog?.url || post.blogUrl;
  if (urls.length > 1 || urls.some(raw => {
    const actual = destination(raw.replace(/[.,!]+$/,""));
    return !actual || (expected && actual !== destination(expected));
  })) add("link-mismatch","Kiểm tra URL bình luận với URL bài web và xác nhận đích sau chuyển hướng.");
  if (linked && !post.article) add("article-unverified","Thiếu nội dung web tại chỗ. Đối chiếu lời hứa đọc thêm với bài đích.");
  if (!post.publishedWithoutImage && (post.contentKind === "photo" || (!post.contentKind && post.imageSourceMode)) && post.imageSourceMode !== "AI_GENERATED") {
    const count = Math.max(1, (String(post.notes || "").match(/(?:Photos:\s*|;\s*)\d+\)/gi) ?? []).length);
    if (!Array.isArray(post.photoRights) || post.photoRights.length !== count ||
        post.photoRights.some(r => !filled(r?.source) || !filled(r?.evidence) ||
          !["owned","licensed","permission","public-domain"].includes(r.basis) ||
          (["licensed","permission"].includes(r.basis) && (!filled(r.editTerms) || !filled(r.creditTerms))))) {
      add("missing-rights","Chưa đủ hồ sơ quyền ảnh cho " + count + " ô. Kiểm tra nguồn, căn cứ, điều kiện chỉnh sửa và ghi công.");
    }
  }
  const paragraphs = caption.split(/\n\s*\n/).map(normalizeCaption).filter(Boolean);
  if (new Set(paragraphs.map(p=>p.toLowerCase())).size < paragraphs.length)
    add("repeat-paragraph","Có đoạn lặp nguyên văn. Giữ mỗi ý một lần.");
  if (post.role === "Q" && comment.split(/\s+/).length > 2 * caption.split(/\s+/).length)
    add("buried-detail","Đọc riêng caption để kiểm tra xem chi tiết chính có bị dồn xuống bình luận.");
  const echoesImage = readerConcerns(caption,post.imageText || "").includes("echo");
  if (echoesImage && !post.imageText?.includes("?"))
    add("echo-image","Caption lặp chữ trên ảnh. Thử thêm một chi tiết giúp người đọc hiểu điều đang xảy ra.");
  if (post.imageText?.includes("?") && caption.includes("?")) {
    const question = s => normalizeCaption(s).toLowerCase().replace(/[^a-z0-9 ]/g,"").trim();
    if (question(caption.split("?")[0]) === question(post.imageText))
      add("echo-question","Ảnh đã đặt câu hỏi. Dùng caption để thêm hoàn cảnh.");
    else if (post.role === "Q") {
      const focus = text => text.match(/\b(who|where|when|what|which|why|how|did|does|is|was|can|would|do)\b[^?]*\?/i)?.[1].toLowerCase();
      const shown = focus(post.imageText), asked = focus(caption);
      if (shown && asked && shown !== asked) add("question-alignment","Kiểm tra câu hỏi trên ảnh và caption có cùng trọng tâm không.");
    }
  }
  return findings;
}

// Caller supplies drafts together. No scanning other accounts or reading unrelated directories.
export function comparePages(items) {
  const results = [];
  const seen = [];
  for (const {page,caption,post,digest} of items) {
    const at = Date.parse(post.scheduledAt || post.postedAt);
    if (!Number.isFinite(at)) continue;
    const day = new Date(at+7*3600000).toISOString().slice(0,10);
    const signals = storySignals(caption);
    const opening = normalizeCaption(caption).toLowerCase().split(" ").slice(0,4).join(" ");
    for (const other of seen) {
      if (page === other.page || day !== other.day) continue;
      const reasons = [];
      if (digest && digest === other.digest) reasons.push("ảnh giống hệt");
      if (opening && opening === other.opening) reasons.push("cùng mở bài");
      if (storyMatch(signals,other.signals)) reasons.push("nhiều chi tiết trùng");
      if (reasons.length) results.push(["cross-page",other.page+" #"+other.order+" / "+page+" #"+post.order+" · "+reasons.join(", ")+". Kiểm tra giá trị riêng của từng page."]);
    }
    seen.push({page,day,digest,opening,signals,order:post.order});
  }
  return results;
}
