import { referenceFor } from "./pageReferences.js";
import type { FacebookPage, FacebookPost } from "../../../types/facebookVia.js";
import { captionTags } from "./pageHashtags.js";
import { measured, period, segment } from "./marketingAnalytics.js";

type Guide = {
  label: string;
  audience: string;
  angle: string;
  visual: string;
  sources: string;
  questions: string[];
  formats: string[];
  hours: number;
};
const sports = ["sport_news", "tactics", "roster", "schedule"];
const music = ["memory", "portrait"];
const guides = {
  nfl: {
    label:"Bóng bầu dục Mỹ", audience:"Fan đội bóng theo dõi từng lượt tấn công và cuộc đua play-off",
    angle:"Mở bằng tình huống đổi cục diện, nêu down, khoảng cách hoặc hiệu quả red zone nếu có sẵn số liệu.",
    visual:"Pha bóng hoặc đội hình trước snap đúng trận.", sources:"NFL, báo cáo chấn thương của đội, biên bản trận đấu",
    questions:["Quyết định ở lượt thứ tư", "Điều chỉnh bảo vệ quarterback", "Cách phòng thủ ở red zone", "Cặp đấu đáng xem giữa hai tuyến"], formats:sports, hours:24,
  },
  soccer: {
    label:"Bóng đá", audience:"Cổ động viên theo dõi CLB, đội hình và thị trường chuyển nhượng",
    angle:"Bắt đầu từ phút bước ngoặt hoặc quyết định thay người. Tách tin đồn chuyển nhượng khỏi hợp đồng.",
    visual:"Tình huống trên sân, vị trí cầu thủ hoặc sơ đồ chiến thuật đúng trận.", sources:"CLB, liên đoàn, ban tổ chức giải và danh sách đăng ký",
    questions:["Thay người ở vị trí nào", "Cách thoát pressing", "Lựa chọn đội hình xuất phát", "Vai trò của tuyến giữa"], formats:sports, hours:24,
  },
  basketball: {
    label:"Bóng rổ", audience:"Fan đội bóng và cầu thủ quan tâm hiệu suất, vai trò và các pha cuối trận",
    angle:"Đặt thống kê cá nhân cạnh số phút chơi, diễn biến từng hiệp và kết quả toàn đội.",
    visual:"Pha dứt điểm hoặc phòng ngự đúng hiệp đấu.", sources:"Ban tổ chức giải, box score, play-by-play và báo cáo của đội",
    questions:["Ai nên cầm bóng ở lượt cuối", "Cách phòng ngự pick-and-roll", "Vai trò của ghế dự bị", "Đội hình kết thúc trận"], formats:sports, hours:24,
  },
  baseball: {
    label:"Bóng chày", audience:"Fan theo dõi từng hiệp, lượt đánh và phong độ pitcher",
    angle:"Dẫn bằng lượt đánh bước ngoặt, số out và tình thế trên các chốt.",
    visual:"Pitcher, batter hoặc pha chạy chốt đúng trận.", sources:"MLB, biên bản từng hiệp và thông báo đội",
    questions:["Thời điểm thay pitcher", "Thứ tự đánh bóng", "Quyết định chạy chốt", "Cách sử dụng bullpen"], formats:sports, hours:24,
  },
  sports: {
    label:"Thể thao", audience:"Người xem theo dõi vận động viên, giải và kết quả thi đấu",
    angle:"Xác định môn, thể thức và đối thủ trước khi phân tích thành tích. Không suy diễn lịch hoặc kết quả.",
    visual:"Khoảnh khắc thi đấu xác định được giải và thời điểm.", sources:"Liên đoàn, ban tổ chức và vận động viên",
    questions:["Bước ngoặt cuộc đấu", "Yếu tố quyết định phong độ", "Thành tích đáng nhớ", "Điểm cần cải thiện"], formats:sports, hours:24,
  },
  country: {
    label:"Nhạc Country", audience:"Người nghe gắn bó với giọng hát, câu chuyện sáng tác và ký ức nghe nhạc",
    angle:"Mở từ một bản thu, nhạc cụ hoặc sân khấu cụ thể. Kết nối với kỷ niệm người nghe, không bịa giai thoại.",
    visual:"Ảnh phòng thu hoặc sân khấu đúng thời kỳ của nghệ sĩ.", sources:"Nghệ sĩ, hãng đĩa, hồ sơ bản thu và địa điểm biểu diễn",
    questions:["Bản thu gắn với chuyến đi", "Giọng hát song ca", "Kỷ niệm nghe radio", "Nhạc cụ tạo nét riêng"], formats:music, hours:72,
  },
  music: {
    label:"Âm nhạc", audience:"Người nghe quan tâm tác phẩm, phiên bản biểu diễn và hành trình nghệ sĩ",
    angle:"Mở bằng chi tiết nghe thấy trong bản thu hoặc buổi diễn, phân biệt ngày thu âm với ngày phát hành.",
    visual:"Ảnh nghệ sĩ đúng buổi diễn hoặc bìa bản phát hành có quyền sử dụng.", sources:"Kênh nghệ sĩ, hãng đĩa và đơn vị tổ chức",
    questions:["Bản live hay phòng thu", "Ca khúc mở đầu buổi diễn", "Album đánh dấu thay đổi phong cách", "Kỷ niệm nghe lần đầu"], formats:music, hours:72,
  },
  film: {
    label:"Phim ảnh và truyền hình", audience:"Khán giả theo dõi nhân vật, diễn xuất và quá trình sản xuất",
    angle:"Dẫn từ lựa chọn diễn xuất hoặc chi tiết hậu trường được xác nhận. Tránh tiết lộ kết phim.",
    visual:"Ảnh đoàn phim hoặc quảng bá đúng tác phẩm, phân biệt vai diễn với diễn viên.", sources:"Hãng phim, nhà phát hành và phỏng vấn đoàn phim",
    questions:["Vai diễn đột phá", "Chi tiết dàn dựng", "Cặp diễn viên ăn ý", "Nhân vật thay đổi nhiều nhất"], formats:["portrait","memory"], hours:48,
  },
  celebrity: {
    label:"Người nổi tiếng", audience:"Người hâm mộ quan tâm dấu mốc cuộc đời và sự nghiệp của nhân vật",
    angle:"Dẫn bằng hành động công khai. Tôn trọng đời tư, không suy đoán quan hệ, cảm xúc hoặc sức khỏe.",
    visual:"Chân dung hoặc khoảnh khắc công khai có ngày và bối cảnh.", sources:"Phát ngôn trực tiếp, đại diện chính thức và phỏng vấn gốc",
    questions:["Dấu mốc đáng nhớ", "Điều học được từ nhân vật", "Hoạt động cộng đồng", "Lần đầu biết đến nhân vật"], formats:["portrait","family","memory"], hours:72,
  },
  entertainment: {
    label:"Giải trí", audience:"Khán giả theo dõi tác phẩm, chương trình và sự kiện văn hóa",
    angle:"Nêu điều mới trong chương trình và lý do khán giả quan tâm. Tách thông báo chính thức khỏi tin đồn.",
    visual:"Hình tư liệu đúng sự kiện và khách mời.", sources:"Nhà sản xuất, đơn vị tổ chức và kênh phát sóng",
    questions:["Tiết mục nổi bật", "Khách mời phù hợp", "Khoảnh khắc hậu trường", "Chương trình đáng xem lại"], formats:["portrait","memory"], hours:48,
  },
  politics: {
    label:"Chính trị và chính sách", audience:"Độc giả muốn hiểu quyết định công, quy trình và ảnh hưởng thực tế",
    angle:"Nêu chủ thể, giai đoạn pháp lý và nhóm chịu ảnh hưởng. Phân biệt đề xuất với hiệu lực, ý kiến với sự kiện. Giữ trung lập.",
    visual:"Văn bản gốc hoặc ảnh phiên họp đúng thời điểm, không dựng cảnh.", sources:"Văn bản pháp lý, biên bản biểu quyết, cơ quan có thẩm quyền và phản hồi các bên",
    questions:["Điều khoản cần làm rõ", "Tác động thực tế", "Mốc thực thi", "Tiêu chí đánh giá chính sách"], formats:["policy","oversight","public","current"], hours:12,
  },
  news: {
    label:"Thời sự", audience:"Độc giả cần biết điều gì đã xác nhận và thông tin hữu ích cho cộng đồng",
    angle:"Mở bằng việc gì, ở đâu, khi nào. Nêu rõ điều chưa biết, tránh suy đoán nguyên nhân và trách nhiệm.",
    visual:"Tư liệu đúng địa điểm, thời gian và nguồn, không dựng cảnh.", sources:"Cơ quan địa phương, thông báo gốc và báo chí độc lập",
    questions:["Thông tin còn cần xác minh", "Ảnh hưởng tại địa phương", "Nguồn cập nhật hữu ích", "Mốc cần theo dõi"], formats:["current","oversight","public"], hours:12,
  },
  general: {
    label:"Chưa xác định rõ hoặc đa chủ đề", audience:"Cần xác định nhóm độc giả riêng cho từng bài từ dữ liệu Page",
    angle:"Chọn một chủ đề có bằng chứng cho mỗi bài. Khi dữ liệu ít, ghi rõ giả thuyết và đề xuất cách đo.",
    visual:"Tư liệu đúng đối tượng, có nguồn.", sources:"Nguồn trực tiếp của đối tượng hoặc tổ chức liên quan",
    questions:["Trải nghiệm thực tế", "So sánh lựa chọn", "Chi tiết đáng chú ý", "Góc nhìn cộng đồng"], formats:[], hours:24,
  },
} satisfies Record<string, Guide>;
type Topic = keyof typeof guides;
// Ordered like RIGHT.png: hero, upper portrait, lower context.
export const triptychShots: Record<Topic, string> = {
  nfl: "full-body game action / helmet-off portrait / sideline moment",
  soccer: "on-ball play / player portrait / touchline or training moment",
  basketball: "drive or jump shot / player portrait / bench or huddle",
  baseball: "pitch or swing / player portrait / dugout moment",
  sports: "athlete competing / portrait / training or competition detail",
  country: "full-length stage performance / artist portrait / studio or songwriting session",
  music: "live performance / musician portrait / rehearsal or recording session",
  film: "film scene / cast portrait / verified behind-the-scenes moment; distinguish actor and role",
  celebrity: "public appearance / portrait / candid public activity",
  entertainment: "show highlight / performer portrait / backstage activity",
  politics: "official address / speaker portrait / documented meeting; preserve chronology",
  news: "wide view of the event / relevant person or subject / verified on-site detail",
  general: "subject in context / close-up / relevant activity or detail",
};
export const articleAngles: Record<Topic,string> = {
  nfl: "injury implications, matchup adjustments or playoff scenarios",
  soccer: "lineup changes, tactical consequences or qualification paths",
  basketball: "rotation changes, matchup data or late-game decisions",
  baseball: "pitching matchups, lineup impact or standings scenarios",
  sports: "competition format, tactical breakdown or qualification stakes",
  country: "a documented recording story, songwriting credits or contrasting performances",
  music: "recording history, version comparisons or a concert timeline",
  film: "production decisions, character context or a spoiler-safe viewing guide",
  celebrity: "a verified career timeline or the context of a public statement",
  entertainment: "event highlights, viewing details or confirmed backstage context",
  politics: "policy text, implementation timeline and affected groups",
  news: "verified timeline, local impact and practical next steps",
  general: "documented comparisons, timelines or a practical guide",
};
const patterns: [Topic, RegExp][] = [
  ["nfl", /\b(nfl|chiefs|mahomes|quarterback|touchdown|super bowl|american football|green bay packers|dallas cowboys|buffalo bills|steelers|49ers|new england patriots|bengals|kansas city football|philadelphia eagles|denver broncos|chicago bears|detroit lions|miami dolphins|ravens|seahawks|packers|chiefskingdom)\b|bóng bầu dục/i],
  ["soccer", /\b(soccer|premier league|manchester united|man utd|manchester city|tottenham|chelsea fc|bundesliga|champions league|arsenal|liverpool|real madrid|barcelona|uefa|fifa|la liga|messi|ronaldo)\b|bóng đá/i],
  ["basketball", /\b(nba|wnba|basketball|lakers|celtics|lebron|miami heat|chicago bulls|los angeles clippers|stephen curry|golden state warriors)\b|bóng rổ/i],
  ["baseball", /\b(mlb|baseball|yankees|dodgers|pitcher|ohtani)\b|bóng chày/i],
  ["country", /\b(country music|country radio|country songs?|country legends?|country singers?|nashville country|classic country|country hits|dolly parton|george strait|johnny cash)\b|nhạc (country|đồng quê)/i],
  ["music", /\b(metallica|heavy metal|thrash metal|hard rock|music|singer|songwriter|concert|album|hits rewind|rock and roll|rock radio|classic rock|rock music|taylor swift|elvis presley)\b|âm nhạc|ca sĩ|nhạc sĩ/i],
  ["film", /\b(cinema|movies?|films?|hollywood|tv series|netflix|sitcom)\b|phim ảnh|điện ảnh|truyền hình/i],
  ["politics", /\b(politics?|political|policy|us government|elections?|congress|white house|senator|legislation|trump|biden)\b|chính trị|chính sách|quốc hội/i],
  ["celebrity", /\b(celebrit(?:y|ies)|actors?|actress|public figure)\b|người nổi tiếng|diễn viên/i],
  ["sports", /\b(sports?|football|athletics|tennis|golf|hockey|nhl)\b|thể thao/i],
  ["entertainment", /\b(entertainment|showbiz|reality tv)\b|giải trí/i],
  ["news", /\b(news|journalism|current affairs|breaking news)\b|thời sự|tin tức/i],
];
const detect = (text: string) => /^country$/i.test(text.trim()) ? "country" : patterns.find(([, pattern]) => pattern.test(text))?.[0];
const children: Partial<Record<Topic, Topic[]>> = {
  sports:["nfl","soccer","basketball","baseball"], entertainment:["music","country","film","celebrity"],
  music:["country"], news:["politics","nfl","soccer","basketball","baseball","film","music","country","sports","entertainment","celebrity"],
};
export function belongsToPage(page: FacebookPage, post: FacebookPost) {
  return (!page.viaId || !post.viaId || post.viaId === page.viaId) && (!post.pageFolder || post.pageFolder === page.folderName);
}
export function pageAudience(page: FacebookPage, posts: readonly FacebookPost[], now = Date.now()) {
  const own = posts.filter(p => p.status === "posted" && belongsToPage(page, p));
  const recent = period(own, 30, now);
  const history = [...(recent.length ? recent : own)].sort((a,b) => b.order-a.order).slice(0,30);
  const votes = new Map<Topic, number>();
  for (const p of history) {
    const topic = detect([p.metrics.web?.subject, p.blogTitle, p.caption].join(" "));
    if (topic) votes.set(topic, (votes.get(topic) ?? 0) + 1);
  }
  const leader = [...votes].sort((a,b)=>b[1]-a[1])[0];
  const fromHistory = leader && leader[1] >= 3 && leader[1] > history.length / 2 ? leader[0] : undefined;
  const declared = detect(page.niche || "");
  const named = detect(page.name || "");
  const bio = detect(page.bio || "");
  const category = detect(page.category || "");
  let topic = declared ?? named ?? bio ?? fromHistory ?? category ?? "general";
  // A run of unrelated stories must not silently remove news verification rules.
  const historyHint = topic==="news" && fromHistory!=="politics" ? undefined : fromHistory;
  for (const hint of [named, bio, historyHint, category]) {
    if (hint && children[topic]?.includes(hint)) topic = hint;
  }
  const guide: Guide = guides[topic];
  const identity = [page.name,page.niche].join(" ");
  const reference = referenceFor(topic,identity);
  const focus = [...new Set([page.name || page.folderName, page.niche].filter(Boolean))].join(" · ");
  const tracked = recent.filter(p => measured(p.metrics));
  const themes = segment(tracked, p => {
    const subject = p.metrics.web?.subject?.trim();
    return subject ? [subject] : captionTags(p.caption).map(t=>t.toLowerCase()).slice(0,5);
  }).slice(0,8).map(({name,measured,median,comments,shares})=>({name,measured,reactions:median,comments,shares}));
  const golden = topic === "music" || topic === "country";
  return { ...guide, ...reference.overrides, reference:reference.note, trialZone:reference.zone, topic, focus, themes, measuredCount:tracked.length,
    golden, formats: golden ? ["golden", ...guide.formats] : guide.formats };
}
export type PageAudience = ReturnType<typeof pageAudience>;
// Never pass this writing projection to calendar or link-budget decisions.
export function writingAudience(a: PageAudience, p: import("./editorialProfile.js").EditorialProfile): PageAudience {
  if (p.lens === "film") return {
    ...a,
    audience: "Người yêu phim và khán giả quan tâm đến cuộc đời, tác phẩm và sự nghiệp của diễn viên",
    angle: "Chọn câu chuyện đáng kể về phim hoặc con người gắn với màn ảnh. Có thể kể một kỷ niệm, tình bạn, gia đình, hành động tử tế, biến cố hoặc dấu mốc có nguồn. Tránh tiết lộ kết phim.",
    visual: "Ảnh đúng người, thời kỳ và sự kiện. Phân biệt cảnh phim và đời thực.",
    sources: "Hãng phim, phỏng vấn gốc, tư liệu giải thưởng và phát ngôn công khai",
    questions: [...a.questions, "Khoảnh khắc ngoài màn ảnh", "Tình bạn giữa các nghệ sĩ", "Ký ức khán giả"],
    formats: [...new Set([...a.formats, "family"])],
  };
  if (p.lens === a.topic) return a;
  return {
    ...a, ...(p.editorialTopic !== a.topic ? guides[p.editorialTopic] : {}),
    topic: p.editorialTopic, reference: "Gợi ý biên tập · " + p.source, angle: p.angle,
    ...(p.lens === "relationships" ? {
      label: "Quan hệ ngoài đời", audience: "Độc giả quan tâm đến tình bạn, hôn nhân và gia đình",
      questions: ["Một cử chỉ giữa hai người", "Kỷ niệm về người đồng hành", "Cách họ hỗ trợ nhau"],
    } : {}),
  };
}

export function audienceBrief(a: PageAudience) {
  const evidence = a.themes.map(t => t.name + " (" + t.measured + " bài) · " + [t.reactions, t.comments, t.shares].join(" / "));
  return [
    a.focus + " · " + a.label, a.reference,
    // Skipped when the caller already shows the readers (PAGE PROFILE).
    ...(a.audience ? ["Độc giả dự kiến · " + a.audience] : []),
    a.angle, "Hình ảnh · " + a.visual, "Nguồn gợi ý · " + a.sources,
    "Dữ liệu 30 ngày · " + a.measuredCount + " bài đã đo.",
    ...(evidence.length ? ["Trung vị cảm xúc / bình luận / chia sẻ theo chủ đề hoặc hashtag", ...evidence] : []),
    "Ưu tiên thảo luận theo nhóm có trung vị bình luận tốt, nội dung hữu ích theo lượt chia sẻ và góc cảm xúc theo phản ứng. So sánh với độ phủ và tuổi bài trước khi kết luận.",
    "Chỉ dùng dữ liệu của Page này. Phân biệt giả thuyết với kết quả quan sát. Không suy đoán nhân khẩu học. Nếu dưới 5 bài đã đo trong một nhóm, chỉ đề xuất thử nghiệm.",
  ].join("\n");
}
