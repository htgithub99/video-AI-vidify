import type {
  FacebookCommentReplyItem,
  FacebookCommentReplyOption,
  FacebookCommentReplyTone,
} from "../../../types/facebookVia.js";
import { bond, cliches } from "./postCraft.js";
import { topicGroup, type TopicGroup } from "./topicProfiles.js";

export const MAX_BATCH_FAN_COMMENTS = 8;

const FB_CHROME_NOISE_LINE =
  /^(?:like|reply|share|hide|report|see translation|edited|top fan|author|most relevant|all comments|view more replies|thích|phản hồi|chia sẻ|ẩn|báo cáo|xem bản dịch|đã chỉnh sửa|fan cứng|tác giả|phù hợp nhất|tất cả bình luận|\d+\s*(?:s|m|h|d|w|y|giây|phút|giờ|ngày|tuần|năm)(?:\s+ago)?|\d+)$/i;

const BULLET_PREFIX = /^\s*(?:\d+[.)]|[-•*])\s+/;

const AUTHOR_NAME_ONLY_LINE = /^[A-ZÀ-Ỹ][\p{L}.'’-]+(?:\s+[A-ZÀ-Ỹ][\p{L}.'’-]+){0,3}$/u;

const normalizeSingleBlock = (blockLines: readonly string[]): string => {
  const cleaned = blockLines
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length > 0 && !FB_CHROME_NOISE_LINE.test(line));
  if (cleaned.length === 0) return "";
  if (
    cleaned.length >= 2 &&
    cleaned[0].length <= 42 &&
    !/[.!?]/.test(cleaned[0]) &&
    AUTHOR_NAME_ONLY_LINE.test(cleaned[0])
  ) {
    return `${cleaned[0]}: ${cleaned.slice(1).join(" ")}`.slice(0, 600);
  }
  return cleaned.join(" ").slice(0, 600);
};

// Parses 1 or multiple pasted Facebook comments while stripping copied Facebook UI chrome lines.
export function splitPastedFanComments(rawText: string): string[] {
  const normalized = String(rawText || "")
    .replace(/\r\n/g, "\n")
    .trim();
  if (!normalized) return [];

  const blankSeparatedBlocks = normalized
    .split(/\n\s*\n+/)
    .map((chunk) => chunk.trim())
    .filter(Boolean);

  if (blankSeparatedBlocks.length > 1) {
    return blankSeparatedBlocks
      .map((chunk) => normalizeSingleBlock(chunk.split("\n")))
      .filter(Boolean)
      .slice(0, MAX_BATCH_FAN_COMMENTS);
  }

  const rawLines = normalized
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length > 0 && !FB_CHROME_NOISE_LINE.test(line));

  if (rawLines.length <= 1) {
    return rawLines.length === 1 ? [rawLines[0].replace(BULLET_PREFIX, "").slice(0, 600)] : [];
  }

  const hasExplicitBullets = rawLines.some((line) => BULLET_PREFIX.test(line));
  if (hasExplicitBullets) {
    return rawLines
      .map((line) => line.replace(BULLET_PREFIX, "").trim().slice(0, 600))
      .filter(Boolean)
      .slice(0, MAX_BATCH_FAN_COMMENTS);
  }

  // If line 1 is just a copied commenter name and line 2 is their single comment, keep them together.
  if (
    rawLines.length === 2 &&
    rawLines[0].length <= 42 &&
    !/[.!?]/.test(rawLines[0]) &&
    AUTHOR_NAME_ONLY_LINE.test(rawLines[0])
  ) {
    return [`${rawLines[0]}: ${rawLines[1]}`.slice(0, 600)];
  }

  return rawLines.map((line) => line.slice(0, 600)).slice(0, MAX_BATCH_FAN_COMMENTS);
}

const REPLY_VOICE_BY_GROUP: Record<TopicGroup, string> = {
  sports: "a knowledgeable, energetic fellow fan in the stands — warm team pride, punchy sentences, respectful of rivals",
  music: "a warm music-loving host who treasures classic songs, stage moments, and radio memories — genuine, never syrupy",
  entertainment: "a warm, slightly witty film/TV insider friend sharing real appreciation and backstage details",
  news: "a calm, respectful local editor — plain, factual, courteous, strictly neutral on politics",
  general: "a friendly, practical neighbor — warm, specific, and grounded",
};

const BOND_REPLY_VOICE =
  "a warm, tender, slightly playful friend who loves real love, family, and lifelong friendship stories — genuine and never syrupy";

const TONE_DIRECTIVES: Record<FacebookCommentReplyTone, string> = {
  auto:
    "Match each comment's energy naturally in 1–2 short sentences (12–32 words): acknowledge the specific detail/memory/choice the fan mentioned, add one relevant true touch or warm observation from the post context, and ask a natural follow-up only when it feels effortless.",
  engage:
    "Write 1–2 short sentences (14–34 words) that validate the fan's specific point and end with one easy, personal 4–10 word follow-up question they can answer in a few words to keep the conversation going.",
  concise:
    "Keep it crisp and human in 1 short sentence (7–18 words) directly responding to what the fan wrote — zero fluff.",
  link:
    "Answer warmly in 1–2 short sentences (14–32 words), connect to their comment, and naturally mention that the full story/details are in the pinned/first comment on this post. NEVER paste raw URLs in the reply.",
};

const sanitizePostNotesContext = (rawNotes: string): string =>
  String(rawNotes || "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/[A-Za-z]:\\[^\s|]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 420);

export interface CommentReplyPromptContext {
  pageName: string;
  pageNiche?: string;
  pageBio?: string;
  topic?: string;
  postOrder?: number;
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
  const cleanFirstComment = String(ctx.firstComment || "")
    .replace(/https?:\/\/\S+/gi, "[Article Link]")
    .trim()
    .slice(0, 360);

  return [
    "You are writing authentic Facebook Page admin replies in natural US English for the Page below.",
    `PAGE: ${ctx.pageName}`,
    ctx.pageNiche?.trim() ? `NICHE: ${ctx.pageNiche.trim().slice(0, 260)}` : "",
    ctx.pageBio?.trim() ? `BIO: ${ctx.pageBio.trim().slice(0, 220)}` : "",
    `VOICE: ${voice}.`,
    "",
    "POST CONTEXT (stick strictly to these verified facts; never invent dates, quotes, movies, songs, scores, or personal memories):",
    ctx.postOrder ? `POST #${String(ctx.postOrder).padStart(3, "0")}` : "",
    `CAPTION:\n${String(ctx.caption || "").trim().slice(0, 1200) || "(No caption)"}`,
    cleanFirstComment ? `PAGE'S FIRST COMMENT:\n${cleanFirstComment}` : "",
    ctx.blogTitle?.trim() ? `LINKED ARTICLE TITLE: ${ctx.blogTitle.trim().slice(0, 200)}` : "",
    cleanNotes ? `VERIFIED BACKGROUND NOTES: ${cleanNotes}` : "",
    "",
    `REPLY STYLE (${effectiveTone.toUpperCase()}): ${TONE_DIRECTIVES[effectiveTone]}`,
    "",
    "STRICT RULES:",
    `- Generate exactly ${optionsPerComment} distinct reply options for EACH fan comment listed below (vary angle: e.g. Option 1 warm/specific connection, Option 2 conversational/follow-up${optionsPerComment === 3 ? ", Option 3 punchy & concise" : ""}).`,
    "- If a fan comment starts with \"Name: comment\", you may optionally use their first name naturally in at most one option, never stiffly.",
    "- Never sound like a corporate bot. Banned generic phrases: \"Thanks for sharing\", \"Thank you for your comment\", \"We appreciate your support\", \"Great comment\", " +
      cliches.map((item) => `"${item}"`).join(", ") +
      ".",
    "- Never include raw URLs, hashtags, or @tags. At most 1 natural emoji only if the fan used emojis or the tone truly calls for it (default 0 emojis).",
    "- If a fan corrects a fact or disagrees, respond graciously without arguing or fabricating excuses.",
    "- For each reply option, provide `replyEn` (the US English reply to paste on Facebook) and `meaningVi` (accurate, natural Vietnamese translation so the Vietnamese operator can verify meaning at a glance).",
    "",
    "FAN COMMENTS TO REPLY TO (0-indexed):",
    JSON.stringify(ctx.fanComments.map((comment, index) => ({ index, fanComment: comment }))),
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

export function normalizeCommentReplyItems(
  parsedPayload: unknown,
  fanComments: readonly string[],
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
        const replyEn = cleanReplyString(o.replyEn ?? o.reply ?? o.en);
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
