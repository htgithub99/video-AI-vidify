// Shared by the planner and the standalone draft checker. No network or model calls.
const skip = new Set(("the and for with from that this those these were was have has had their they his her she him our your you its into after before when where how why what which who did does would could should about again still just back once while than then there here one first last over under out through also only more some all both two time years year day remember story favorite").split(" "));
const concepts = [
  ["return","returns","returning","returned","comeback","rejoined"],
  ["give","gives","gave","given","donated","donates","gifted"],
  ["win","wins","won","winning","earned","clinched"],
  ["record","recording","records","recorded"],
  ["perform","performance","performed","performs","performing"],
  ["choose","chose","chosen","picked","selected"],
  ["marry","married","wedding","wed"],
  ["help","helped","helping","assisted"],
  ["save","saved","rescued","rescue"],
  ["buy","bought","purchased"],
  ["reject","rejected","declined","refused"],
  ["pay","paid","paying","covered"],
  ["keep","kept","keeping","retained"],
  ["train","railroad","railway"],
  ["sound","noise","sounds"],
  ["film","movie"],
  ["pass","passed","passing"],
  ["vote","voted","voting"],
  ["announce","announced","announcement"],
];
const aliases = new Map(concepts.flatMap(group => group.map(word => [word,group[0]])));
const normalize = s => s.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/['’]s\b/g,"");
const tokens = text => normalize(text).match(/[\p{L}\d]+/gu) ?? [];
const common = (a,b) => [...a].filter(w=>b.has(w));
export function storySignals(caption) {
  const clean = caption.replace(/https?:\/\/\S+|[#@]\S+/gi,"");
  const names = new Set([...clean.matchAll(/\b\p{Lu}[\p{L}'’-]+(?:\s+(?:\p{Lu}\.\s+)?\p{Lu}[\p{L}'’-]+)+/gu)]
    .flatMap(m=>tokens(m[0])).filter(t=>t.length>2 && !skip.has(t)));
  const terms = new Set(tokens(clean).filter(t=>t.length>2 && !skip.has(t) && !names.has(t)).map(t=>aliases.get(t) ?? t));
  const numbers = new Set(clean.match(/\b\d+(?:[.:/-]\d+)*\b/g) ?? []);
  const negated = /\b(?:never|no|not|without|denied|false|correction)\b|n[’']t\b/i.test(clean);
  return {names,terms,numbers,negated};
}

// Shared subject alone is never enough. Only strong matches can displace a draft.
export function storyMatch(a,b) {
  if (a.numbers.size && b.numbers.size && !common(a.numbers,b.numbers).length) return "";
  const names = common(a.names,b.names).length;
  if (a.names.size && b.names.size && names < 2) return "";
  const overlap = common(a.terms,b.terms);
  const size = Math.max(a.terms.size,b.terms.size);
  if (overlap.length < 5 || !size) return "";
  const ratio = overlap.length/size;
  if (a.negated !== b.negated) return "review";
  const action = overlap.some(t=>aliases.has(t));
  if ((names >= 2 && action && ratio >= .72 && overlap.length >= 6) ||
      (overlap.length >= 10 && ratio >= .88)) return "strong";
  return (names >= 2 && ratio >= .45) || (overlap.length >= 8 && ratio >= .65) ? "review" : "";
}

// Conservative comparison signals. A complete observation may be a single sentence.
const genericLead = /^(?:did you know\b|let(?:'|’)s take a moment\b|in (?:a world|the world) of\b|there(?:'|’)s something (?:special|magical) about\b|(?:who|does anyone) (?:else )?(?:still )?remembers?\b|what(?:'|’)s your favou?rite\b)/i;
const emptyPrompt = /^(?:thoughts|agree|what do you think|who remembers|anyone else|yes or no)\s*\?$/i;
const genericClaim = /^(?:some (?:stories|moments|memories) (?:stay with us forever|never fade)|(?:a|an|the) (?:true|real|timeless) (?:legend|icon|classic))\s*[.!]*$/i;
export function readerConcerns(caption, imageText = "", linked = false) {
  const text = caption.trim();
  const flags = [];
  if (genericLead.test(text)) flags.push("generic-lead");
  if (emptyPrompt.test(text) || genericClaim.test(text)) flags.push("empty-observation");
  if (/^(?:what|which|who|when|where|how|do you|did you|would you|can you)\b[^.!?]*\?$/i.test(text))
    flags.push("question-only");
  const visual = tokens(imageText).join(" ");
  if (visual && (tokens(text).join(" ") === visual ||
      (imageText.includes("?") && tokens(text.split("?")[0]).join(" ") === visual))) flags.push("echo");
  if (linked && /\b(?:find out what happened|read more below|link (?:in the comments|below)|click (?:here|to find out))\b/i.test(text))
    flags.push("bare-pointer");
  return flags;
}

// These are review prompts, not evidence that a statement is false or a caption is bad.
export function reviewFit(caption, lens, role, comment="", article="") {
  const flags = [];
  const concerns = readerConcerns(caption, "", role === "I" || role === "J");
  if (concerns.includes("generic-lead") || concerns.includes("empty-observation"))
    flags.push(["reader-detail","Thử mở bằng chi tiết riêng của câu chuyện thay cho lời dẫn chung."]);
  if (concerns.includes("bare-pointer"))
    flags.push(["reader-benefit","Nêu điều bài web giúp người đọc hiểu thêm."]);
  const pair = /\b[A-Z][a-z]+(?: [A-Z][a-z]+)? (?:and|&) [A-Z][a-z]+\b/.test(caption);
  if (lens==="relationships" && !pair && !/\b(wife|husband|family|friends?|friendship|partners?|marriage|married|wedding|couple|parents?|kids?|children|daughter|son|sister|brother|mother|father|mom|dad|met|together|each other|their|they|both)\b/i.test(caption))
    flags.push(["page-focus","Kiểm tra chi tiết thể hiện mối quan hệ giữa hai người trong bài."]);
  if (["news","politics"].includes(lens) && !/\b(according to|said|reported|announced|statement|confirmed|published|released|records?|voted|wrote|data|report)\b/i.test(caption))
    flags.push(["attribution","Kiểm tra người hoặc tài liệu xác nhận thông tin chính."]);
  const checks = {
    film: /\b(?:screen|movies?|films?|filmed|scenes?|roles?|played|cast|actor|actress|director|cinema|television|cameras?|hero|set|performance|series|episode|show|character)\b/i,
    music: /\b(?:song|record|recording|stage|concert|voice|music|album|band|guitar|singer|show|sound|tour|track|performance)\b/i,
    gardening: /\b(?:plant|seed|soil|leaf|leaves|garden|root|water|grow|light|flower|harvest|pot|compost)\w*\b/i,
  };
  const group = ["country","metal","blues"].includes(lens) ? "music" : lens;
  if (Object.hasOwn(checks,group) && !checks[group].test(caption))
    flags.push(["topic-context","Đối chiếu nhân vật hoặc chi tiết chính với chủ đề page. Có thể giữ nếu ngữ cảnh đã rõ qua ảnh hoặc tên riêng."]);
  if (["nfl","college","soccer","baseball","basketball","sports"].includes(lens) &&
      /\b(?:will certainly win|guaranteed victory|guaranteed to win|cannot lose|sure to win)\b/i.test(caption))
    flags.push(["prediction","Kiểm tra cách phân biệt dự đoán với kết quả đã xác nhận."]);
  if (["relationships","celebrity","entertainment","film"].includes(lens) &&
      /\b(?:secretly felt|secretly hated|secretly loved|knew deep down|must have felt)\b/i.test(caption))
    flags.push(["private-claim","Đối chiếu lời kể của người trong cuộc trước khi mô tả suy nghĩ hoặc cảm xúc riêng tư."]);
  if (["general","cooking","gardening","wildlife","cars","history"].includes(lens) &&
      /\b(?:works every time|guaranteed results?|always works|never fails|works for everyone)\b/i.test(caption))
    flags.push(["scope","Nêu điều kiện áp dụng và giới hạn của kết luận."]);
  if (["I","J"].includes(role)) {
    const benefit = comment.replace(/https?:\/\/\S+|\[LINK_BLOG\]|full story|read more|click here/gi,"");
    const extra = storySignals(benefit).terms;
    if (extra.size < 2) flags.push(["link-extra","Bình luận chưa nêu rõ người đọc sẽ biết thêm gì."]);
    else if (article && !common(extra,storySignals(article).terms).length)
      flags.push(["article-match","Đối chiếu lời hứa trong bình luận với đoạn cụ thể của bài web."]);
  }
  if (["Q","V"].includes(role) && (caption.match(/\?/g)??[]).length>1)
    flags.push(["question-focus","Chọn một câu hỏi chính để người đọc dễ trả lời."]);
  return flags;
}
