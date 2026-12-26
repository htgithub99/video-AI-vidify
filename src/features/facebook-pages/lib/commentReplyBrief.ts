import { stringifyJson } from "../../../lib/jsonStringify.js";
import type {
  FacebookCommentReplyItem,
  FacebookCommentReplyOption,
  FacebookCommentReplyTone,
} from "../../../types/facebookVia.js";
import { bond, cliches } from "./postCraft.js";
import { topicGroup, type TopicGroup } from "./topicProfiles.js";

export const MAX_BATCH_FAN_COMMENTS = 8;
export const FAN_COMMENT_DELIMITER = "---";

const EXPLICIT_COMMENT_SEPARATOR_LINE = /^\s*(?:-{3,}|={3,}|\/{3,})\s*$/m;

const FB_CHROME_NOISE_LINE =
  /^(?:like|reply|share|hide|report|see translation|edited|top fan|author|most relevant|all comments|view more replies|thích|phản hồi|chia sẻ|ẩn|báo cáo|xem bản dịch|đã chỉnh sửa|fan cứng|tác giả|phù hợp nhất|tất cả bình luận|\d+\s*(?:s|m|h|d|w|y|giây|phút|giờ|ngày|tuần|năm)(?:\s+ago)?|\d+)$/i;

const stripOuterMatchingQuotes = (value: string): string => {
  const trimmed = value.trim();
  if (trimmed.length < 2) return trimmed;
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && !trimmed.slice(1, -1).includes('"')) ||
    (trimmed.startsWith("“") && trimmed.endsWith("”") && !trimmed.slice(1, -1).includes("”"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
};

const normalizeSingleCommentBlock = (rawChunk: string): string => {
  const cleanedLines = rawChunk
    .split("\n")
    .map((line) => stripOuterMatchingQuotes(line.replace(/\s+/g, " ").trim()))
    .filter((line) => line.length > 0 && !FB_CHROME_NOISE_LINE.test(line));

  if (cleanedLines.length === 0) return "";
  return stripOuterMatchingQuotes(cleanedLines.join("\n")).slice(0, 700);
};

// Parses 1 or multiple pasted Facebook comments separated explicitly by `---` (preserving multi-line comments).
export function splitPastedFanComments(rawText: string): string[] {
  const normalized = String(rawText || "")
    .replace(/\r\n/g, "\n")
    .trim();
  if (!normalized) return [];

  return normalized
    .split(EXPLICIT_COMMENT_SEPARATOR_LINE)
    .map((chunk) => normalizeSingleCommentBlock(chunk))
    .filter(Boolean)
    .slice(0, MAX_BATCH_FAN_COMMENTS);
}

const REPLY_VOICE_BY_GROUP: Record<TopicGroup, string> = {
  sports: "a knowledgeable, grounded fellow fan in the stands — warm team pride, plain spoken, respectful of rivals",
  music: "a warm, down-to-earth music host who knows classic songs, stage moments, and radio memories — genuine, never cheesy",
  entertainment: "a warm, plain-spoken classic film/TV fan sharing real appreciation and specific movie/scene details — zero flowery clichés",
  news: "a calm, respectful local editor — plain, factual, courteous, strictly neutral on politics",
  general: "a friendly, down-to-earth neighbor — warm, specific, and grounded",
};

const BOND_REPLY_VOICE =
  "a warm, grounded friend who appreciates real love, family, and lifelong friendship stories — genuine and never syrupy";

const TONE_DIRECTIVES: Record<FacebookCommentReplyTone, string> = {
  auto: [
    "MODE = NATURAL STATEMENT (`Tự nhiên`):",
    "- Write 1–2 natural, grounded US English sentences (10–24 words total) directly validating the fan's specific answer, pick, or memory.",
    "- Add ONE real, specific touch about the movie/character/song/player/moment they named (e.g., a memorable scene, role detail, or true fact).",
    "- DO NOT end options with follow-up interview questions (`?`) unless the fan explicitly asked the Page a direct question! Keep all options as warm, natural statements.",
    "- Vary the angle across options (e.g., Option 1 highlights an iconic scene/detail from their pick; Option 2 shares warm agreement on why that role/moment holds up).",
  ].join("\n"),
  engage: [
    "MODE = FOLLOW-UP CONVERSATION (`Gợi hỏi tiếp`):",
    "- Write 1–2 natural sentences (12–26 words total).",
    "- EVERY SINGLE OPTION MUST validate the fan's specific pick/memory first AND end with ONE specific, easy-to-answer follow-up question (`?`) directly about what they named (e.g., asking between two memorable scenes, lines, or songs from their pick).",
    "- Never ask lazy generic questions like \"What do you think?\" or \"Why do you like it?\".",
  ].join("\n"),
  concise: [
    "MODE = ULTRA-CONCISE 1-LINER (`Ngắn gọn`):",
    "- EVERY SINGLE OPTION MUST BE STRICTLY 1 SHORT SENTENCE OF 5 TO 12 WORDS MAXIMUM!",
    "- STRICTLY FORBIDDEN in `concise` mode: NO question marks (`?`), NO second sentence, NO semicolons, and NO multi-clause em-dash (`—`) essays.",
    "- Sound like a quick, warm, human admin nod directly naming or affirming what the fan picked (e.g., \"Hard to top Robin Williams in Mrs. Doubtfire.\" or \"That dinner scene in Mrs. Doubtfire still gets us every time.\").",
  ].join("\n"),
  link: [
    "MODE = NATURAL POINTER TO FIRST COMMENT LINK (`Dẫn đọc Link`):",
    "- Write 1–2 warm, natural sentences (13–26 words total).",
    "- EVERY SINGLE OPTION MUST first connect specifically to what the fan commented, then casually mention that the full story/details are down in the first (or pinned) comment on this post.",
    "- NEVER paste raw URLs, and do NOT tack on unrelated questions.",
  ].join("\n"),
};

const BANNED_AI_SLOP_PHRASES = [
  "Thanks for sharing",
  "Thank you for your comment",
  "We appreciate your support",
  "Great comment",
  "warm, fuzzy blanket",
  "fuzzy blanket",
  "holiday hug",
  "pure classic magic",
  "living legend",
  "echoes in cinema history",
  "tapestry",
  "testament to",
  ...cliches,
];

const sanitizePostNotesContext = (rawNotes: string): string =>
  String(rawNotes || "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/[A-Za-z]:\\[^\s|]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 650);

export interface CommentReplyPromptContext {
  pageName: string;
  pageNiche?: string;
  pageBio?: string;
  topic?: string;
  postOrder?: number;
  layoutId?: string;
  imageStyle?: string;
  imageText?: string;
  caption: string;
  firstComment?: string;
  notes?: string;
  blogTitle?: string;
  hasWebLink?: boolean;
  fanComments: readonly string[];
  tone?: FacebookCommentReplyTone;
}

export function buildCommentReplyPrompt(ctx: CommentReplyPromptContext): string {
  const group = topicGroup(ctx.topic?.trim().toLowerCase());
  const combinedIdentity = `${ctx.pageBio || ""} ${ctx.pageNiche || ""}`;
  const isRelationshipPage = group !== "news" && group !== "sports" && bond.test(combinedIdentity);
  const voice = isRelationshipPage ? BOND_REPLY_VOICE : REPLY_VOICE_BY_GROUP[group];
  const effectiveTone: FacebookCommentReplyTone =
    ctx.tone === "link" && !ctx.hasWebLink ? "auto" : ctx.tone ?? "auto";
  const optionsPerComment = ctx.fanComments.length === 1 ? 3 : 2;
  const cleanNotes = sanitizePostNotesContext(ctx.notes || "");
  const cleanImageText = String(ctx.imageText || "").trim().slice(0, 500);
  const cleanFirstComment = String(ctx.firstComment || "")
    .replace(/https?:\/\/\S+/gi, "[Article Link]")
    .trim()
    .slice(0, 360);

  return [
    "You are writing authentic Facebook Page admin replies in natural, everyday American English.",
    `PAGE: ${ctx.pageName}`,
    ctx.pageNiche?.trim() ? `NICHE: ${ctx.pageNiche.trim().slice(0, 260)}` : "",
    ctx.pageBio?.trim() ? `BIO: ${ctx.pageBio.trim().slice(0, 220)}` : "",
    `VOICE: ${voice}.`,
    "",
    "POST CONTEXT (stick strictly to real, verified facts; never invent dates, quotes, scores, or fake behind-the-scenes stories):",
    ctx.postOrder ? `POST #${String(ctx.postOrder).padStart(3, "0")}${ctx.layoutId ? ` (Layout ${ctx.layoutId}${ctx.imageStyle ? ` · ${ctx.imageStyle}` : ""})` : ""}` : "",
    cleanImageText ? `QUESTION / TEXT IN POST IMAGE (PRIMARY PROMPT FANS ARE ANSWERING):\n${cleanImageText}` : "",
    `CAPTION:\n${String(ctx.caption || "").trim().slice(0, 1200) || "(No text caption)"}`,
    cleanFirstComment ? `PAGE'S FIRST COMMENT:\n${cleanFirstComment}` : "",
    ctx.blogTitle?.trim() ? `LINKED ARTICLE TITLE: ${ctx.blogTitle.trim().slice(0, 200)}` : "",
    cleanNotes ? `VERIFIED BACKGROUND NOTES: ${cleanNotes}` : "",
    "",
    "COMMENT INTERPRETATION RULE:",
    cleanImageText
      ? "- Notice `QUESTION / TEXT IN POST IMAGE` above: fans are directly answering that exact on-image question, poll (e.g. 1/2/3/4), quote, or matchup! Even if a fan replies with just a movie title, song, player name, number, or typo (e.g. \"Mrs Doughtfire\"), treat it as their direct answer to `QUESTION / TEXT IN POST IMAGE`, spell it properly in your reply without correcting them, and respond specifically to their pick."
      : "- Interpret every fan comment in context of the post's CAPTION and VERIFIED BACKGROUND NOTES. If a fan replies with a short title/name (even with typos), use the proper spelling naturally without correcting them.",
    "",
    "SELECTED REPLY MODE (FOLLOW EVERY CONSTRAINT OF THIS MODE STRICTLY):",
    TONE_DIRECTIVES[effectiveTone],
    "",
    "QUALITY & TRANSLATION RULES:",
    `- Generate exactly ${optionsPerComment} distinct reply options for EACH fan comment below, and ALL ${optionsPerComment} options MUST obey the SELECTED REPLY MODE above.`,
    "- Sound like a real person, never a flowery AI or corporate brand. Banned phrases: " +
      BANNED_AI_SLOP_PHRASES.map((item) => `"${item}"`).join(", ") +
      ".",
    "- Never include raw URLs, hashtags, or @tags. Default to 0 emojis (at most 1 emoji only if the fan used emojis).",
    "- For each option, provide `replyEn` (the US English reply to paste on Facebook) and `meaningVi` (100% fluent, natural Vietnamese translation — keep proper movie/song/person titles intact, but translate all ordinary English words naturally into Vietnamese).",
    "",
    "FAN COMMENTS TO REPLY TO (0-indexed):",
    stringifyJson(ctx.fanComments.map((comment, index) => ({ index, fanComment: comment }))),
    "",
    "Return ONLY valid JSON matching this exact structure (no markdown commentary):",
    '{"items":[{"index":0,"replies":[{"replyEn":"...","meaningVi":"..."}]}]}',
  ]
    .filter(Boolean)
    .join("\n");
}

const cleanReplyString = (value: unknown): string =>
  typeof value === "string"
    ? value
        .replace(/https?:\/\/\S+/gi, "")
        .replace(/\s+/g, " ")
        .trim()
    : "";

const SENTENCE_SPLIT_GUARD =
  /(?<!\b(?:Mr|Mrs|Ms|Dr|St|Jr|Sr|Prof|Gen|Col|Lt|vs|[A-Z])\.)(?<=[.!?])\s+/;

const enforceConciseOneLiner = (text: string): string => {
  if (!text) return "";
  // Split into sentences without breaking common English titles/initials like "Mrs." or "P.I.".
  const sentences = text
    .split(SENTENCE_SPLIT_GUARD)
    .map((part) => part.trim())
    .filter(Boolean);
  if (sentences.length === 0) return text;
  const firstNonQuestion = sentences.find((part) => !part.endsWith("?"));
  const chosen = (firstNonQuestion || sentences[0]).replace(/\?+$/, ".").trim();
  // Also trim overly long em-dash second clauses if exceeding 15 words.
  const words = chosen.split(/\s+/);
  if (words.length > 15 && /\s[—–-]\s/.test(chosen)) {
    const firstClause = chosen.split(/\s[—–-]\s/)[0]?.trim() || chosen;
    return /[.!]$/.test(firstClause) ? firstClause : `${firstClause}.`;
  }
  return chosen;
};

export function normalizeCommentReplyItems(
  parsedPayload: unknown,
  fanComments: readonly string[],
  tone?: FacebookCommentReplyTone,
): FacebookCommentReplyItem[] {
  const root =
    parsedPayload && typeof parsedPayload === "object" && !Array.isArray(parsedPayload)
      ? (parsedPayload as Record<string, unknown>)
      : null;
  const rawItems = Array.isArray(root?.items)
    ? root!.items
    : Array.isArray(parsedPayload)
      ? parsedPayload
      : [];

  const byIndex = new Map<number, FacebookCommentReplyOption[]>();

  rawItems.forEach((entry, fallbackIdx) => {
    if (!entry || typeof entry !== "object") return;
    const rec = entry as Record<string, unknown>;
    const rawIdx = typeof rec.index === "number" && Number.isInteger(rec.index) ? rec.index : fallbackIdx;
    if (rawIdx < 0 || rawIdx >= fanComments.length) return;
    const rawReplies = Array.isArray(rec.replies) ? rec.replies : [];
    const seenEn = new Set<string>();
    const options: FacebookCommentReplyOption[] = rawReplies
      .map((opt): FacebookCommentReplyOption | null => {
        if (!opt || typeof opt !== "object") return null;
        const o = opt as Record<string, unknown>;
        const rawEn = cleanReplyString(o.replyEn ?? o.reply ?? o.en);
        const replyEn = tone === "concise" ? enforceConciseOneLiner(rawEn) : rawEn;
        const meaningVi = cleanReplyString(o.meaningVi ?? o.vi ?? o.translationVi);
        if (!replyEn || seenEn.has(replyEn.toLowerCase())) return null;
        seenEn.add(replyEn.toLowerCase());
        return { replyEn, meaningVi };
      })
      .filter((item): item is FacebookCommentReplyOption => Boolean(item))
      .slice(0, 4);

    if (options.length > 0) {
      byIndex.set(rawIdx, options);
    }
  });

  return fanComments
    .map((fanComment, idx) => ({
      fanComment,
      replies: byIndex.get(idx) ?? [],
    }))
    .filter((item) => item.replies.length > 0);
}
