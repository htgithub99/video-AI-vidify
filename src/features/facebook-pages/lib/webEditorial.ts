import { FB_DEFAULT_WEB_WRITING_RULES } from "../../../constants/facebookVia.js";
import type { FacebookAiMarketingSlotPlan, FacebookPost } from "../../../types/facebookVia";

export const formats = [
  ["sport_news", "Thể thao · Tin nóng", "Kết quả đã xác nhận → bước ngoặt → trận kế tiếp.", /touchdown|scoreboard|final score|tỷ số|nfl|ncaa|football|bóng đá/i],
  ["tactics", "Thể thao · Chiến thuật", "Tình huống → cách bố trí → điều chỉnh → tác động có số liệu.", /tactic|formation|playbook|chiến thuật|defensive scheme/i],
  ["roster", "Thể thao · Nhân sự", "Trạng thái chính thức → vị trí thay thế → ảnh hưởng tới đội hình. Phân biệt đồn đoán và hợp đồng đã ký.", /roster|transfer|injur|quarterback|traded|chấn thương|chuyển nhượng/i],
  ["schedule", "Thể thao · Lịch thi đấu", "Ngày, giờ, múi giờ và kênh theo khu vực → nguồn lịch → điểm đáng xem.", /kickoff|how to watch|game time|lịch thi đấu|where to watch/i],
  ["portrait", "Giải trí · Chân dung", "Cảnh công khai → dấu mốc đời thường → trở lại chi tiết mở đầu. Tôn trọng đời tư.", /celebrity|actress|actor|nghệ sĩ|diễn viên|red carpet/i],
  ["family", "Giải trí · Gia đình", "Hành động quan sát được → bối cảnh gia đình → ý nghĩa. Không suy diễn tâm trạng hoặc bệnh tình.", /motherhood|daughter|wedding|gia đình|đám cưới|fatherhood/i],
  ["memory", "Giải trí · Hồi ức", "Khoảnh khắc hiện tại → mốc sự nghiệp có nguồn → chi tiết gợi nhớ lúc kết.", /singer|concert|musician|album|ca sĩ|hồi ức|songwriter|backstage/i],
  ["golden", "Giải trí · Golden Hits Rewind", "Giải đáp ngay → hồi tưởng bối cảnh thu âm hoặc biểu diễn → trở lại cảnh mở. Chỉ nhúng clip gốc đã đối chiếu, thiếu clip bỏ phần video. Video không thay ảnh.", /golden hits rewind|music video|live performance|youtube|video biểu diễn/i],
  ["current", "Thời sự · Tin tức", "Ai công bố, việc gì, ngày nào → tài liệu gốc → phản hồi → diễn biến tiếp.", /senator|president|politic|congress|thời sự|chính trị|election/i],
  ["policy", "Chính trị · Chính sách", "Văn bản → giai đoạn đề xuất, biểu quyết, ban hành hay có hiệu lực → tác động → mốc kế tiếp.", /legislation|budget|bill\b|policy|dự luật|ngân sách|chính sách/i],
  ["oversight", "Thời sự · Giám sát", "Tài liệu công khai → cáo buộc → phản hồi → kết luận nếu có. Không suy đoán trách nhiệm.", /investigat|ethics|oversight|điều tra|giám sát|allegation/i],
  ["public", "Thời sự · Chân dung", "Vai trò công khai → hành động có nguồn → bối cảnh và các góc nhìn. Tách bình luận khỏi bản tin.", /public figure|press secretary|political portrait|chân dung chính khách|news anchor/i],
] as const;

export function formatPromptFor(allowed?: readonly string[]) {
  if (allowed && !allowed.length) return "Dùng webFormat general. Xác định độc giả và cách triển khai riêng cho từng chủ đề, dựa vào bằng chứng trong bài.";
  return [
  "Chọn webFormat theo từng câu chuyện và điều caption hứa, ưu tiên nội dung hơn tên Page. Dùng mã sau hoặc general nếu ngoài nhóm.",
  ...formats.filter(([id]) => !allowed || allowed.includes(id)).map(([id,label,guide]) => id + " = " + label + ". " + guide),
  "Dùng góc này cho caption và dàn ý. Với tin mới, dùng một nguồn, trả lời trong 3 câu đầu, gợi ý ảnh và bài đọc tiếp. Không sao chép số ảnh hay độ dài của Page mẫu.",
].join("\n");
}

export const formatsEn: Record<(typeof formats)[number][0], readonly [string, string]> = {
  sport_news: ["Sports · Breaking News", "Confirmed score/result → turning point → next matchup."],
  tactics: ["Sports · Tactics", "Game situation → scheme/alignment → adjustment → stat-backed impact."],
  roster: ["Sports · Roster", "Official status → replacement depth → lineup impact. Separate rumors from signed deals."],
  schedule: ["Sports · Schedule", "Date, kickoff time, time zone & regional broadcast → official source → key storyline."],
  portrait: ["Entertainment · Profile", "Public moment → grounded life milestone → callback to opening scene. Respect privacy."],
  family: ["Entertainment · Family", "Observable moment → family context → meaning. Never speculate on health or private feelings."],
  memory: ["Entertainment · Throwback", "Present moment → sourced career milestone → nostalgic closing detail."],
  golden: ["Entertainment · Golden Hits Rewind", "Immediate answer → recording/live performance backstory → return to opening scene. Embed verified official clips only."],
  current: ["Current Affairs · News", "Who announced what and when → primary document → official responses → next milestone."],
  policy: ["Policy · Legislation", "Document → proposal/vote/enactment stage → practical impact → next procedural date."],
  oversight: ["Current Affairs · Oversight", "Public filing → allegation → response → documented outcome. Never speculate on liability."],
  public: ["Current Affairs · Public Figure", "Official role → sourced action → broader context and viewpoints. Separate commentary from news."],
};

export function webStyle(code: unknown, text: string, page = "", lang: "vi" | "en" = "vi", allowed?: readonly string[]) {
  const available = allowed ? formats.filter(([id]) => allowed.includes(id)) : formats;
  const match = (s: string) => [...available].reverse().find((f) => f[3].test(s));
  const selected = available.find((f) => f[0] === code) ?? (code === "general" ? undefined : match(text) ?? match(page) ?? available.find(([id]) => id === allowed?.[0]));
  if (lang === "en") {
    if (!selected) return "General Feature — Answer the core hook → verified context → supporting evidence → what comes next.";
    const enPair = formatsEn[selected[0]];
    return `${enPair[0]} — ${enPair[1]}`;
  }
  return selected ? selected[1] + " — " + selected[2] : "Tổng hợp — Trả lời câu hỏi chính → bối cảnh → bằng chứng → diễn biến tiếp.";
}

// A Page's saved rules are often a copy of an older default: keep only the lines the default does not already say.
const legacyLines = [/giải đáp ngay tình tiết bỏ lửng/i];
const norm = (l: string) => l.replace(/^[\s–\-•*]+/, "").replace(/\s+/g, " ").trim().toLowerCase();
function savedExtra(saved?: string) {
  const known = new Set(FB_DEFAULT_WEB_WRITING_RULES.RULES_TEXT.split("\n").map(norm).filter(Boolean));
  return (saved || "").split("\n").filter(l => norm(l) && !known.has(norm(l)) && !legacyLines.some(r => r.test(l))).join("\n").trim();
}

export function webRules(saved?: string) {
  return [
    "Quy cách web bắt buộc, ưu tiên hơn mẫu tham khảo và gợi ý dàn ý.",
    FB_DEFAULT_WEB_WRITING_RULES.RULES_TEXT,
    savedExtra(saved) ? "Quy cách đã lưu trên Page (bổ sung)\n" + savedExtra(saved) : "",
    "Chọn cấu trúc theo ý chính của caption. Nếu caption có câu hỏi, trả lời ngay ở phần mở. Nêu rõ thông tin chính và đưa đúng phần caption cùng bình luận link đã hứa (chi tiết, mốc thời gian, ảnh hoặc clip) lên trong màn hình đầu, bổ sung chi tiết có nguồn thay vì lặp caption. Thể thao tách diễn biến khỏi nhận định. Chân dung trở lại chi tiết mở đầu. Chính sách ghi rõ giai đoạn và ngày hiệu lực. Chỉ dùng video biểu diễn đúng bản gốc đã đối chiếu.",
    "Viết tiếng Anh Mỹ. Mỗi đoạn một câu, cách một dòng trống. Không tự chèn mã quảng cáo. Ảnh bìa và ít nhất 3 ảnh trong bài đều là ảnh thật kèm chú thích ngắn, tìm trên Wikimedia Commons hoặc Google Images như ảnh Facebook. Áp dụng REAL_HD cho từng ảnh bìa và ảnh trong bài. Phục dựng HD bằng AI một lượt trên từng ảnh đã dàn xong, giữ nguyên khuôn mặt, biểu cảm và chi tiết gốc, xuất 1280×720. Không vẽ lại hay tạo ảnh thay thế.",
    "Tìm tin bằng Google và xác minh bằng một kết quả đáng tin cậy, ưu tiên thông báo chính thức hoặc báo lớn; tin qua đời, bệnh nặng, ly hôn hoặc bị bắt cần hai báo lớn khớp nhau. Dùng lại nguồn đã đọc cho Facebook và blog, ghi URL trực tiếp và ngày. Bỏ chi tiết nguồn không đề cập. Nếu không có nguồn phù hợp, chọn nội dung không phụ thuộc tin mới. Phân biệt tin, bình luận và giả định. Không bịa lời thoại, URL hoặc thêm chi tiết để đủ từ.",
  ].filter(Boolean).join("\n");
}

export function slotWebBrief(slot: FacebookAiMarketingSlotPlan) {
  if (!slot.isLinkSlot) return "";
  return [slot.webStyle, slot.blogTopicAndAngle, "Read Next · " + (slot.blogReadNextSuggestion || "Chọn bài cùng chủ đề đã xác minh URL."), webRules(slot.webRulesText)].filter(Boolean).join("\n\n");
}

export function eligibleBlog(post: FacebookPost, item: FacebookPost) {
  if (post.pageFolder !== item.pageFolder || post.viaId !== item.viaId || item.blogStatus !== "uploaded") return false;
  const years = (s: string): string[] => s.match(/\b(?:19|20)\d{2}\b/g) ?? [];
  const title = item.blogTitle || item.blogSlug || "";
  const target = years(post.caption);
  if (target.length && years(title).length && !years(title).some(y => target.includes(y))) return false;
  const body = item.blogBody || "";
  if (/hypothetical|fictionali[sz]ed|imagined story|unverified claim|hư cấu|chưa xác minh/i.test(title + " " + body)) return false;
  if (/watch (?:the |this )?(?:full )?(?:clip|video)|xem (?:clip|video)/i.test(post.caption) &&
      !item.blogAssets?.some(asset => asset.mediaType === "video") && !/youtu\.be\/|youtube(?:-nocookie)?\.com\/|<video\b|\.mp4\b/i.test(body)) return false;
  return true;
}
