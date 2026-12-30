import { GoogleGenAI } from "@google/genai";
import { FB_COMMENT_REPLY_CONSTANTS, FB_VIA_ERRORS } from "../../../../constants/facebookVia.js";
import { SOURCE_TEXT_AISTUDIO_BUILD } from "../../../../constants/sourceText.js";
import { parseAiJson } from "../../../../lib/aiJson.js";
import { normalizeJsonWhitespace } from "../../../../lib/jsonStringify.js";
import { resolveApiKeys } from "../../../../server/services/apiKeyResolver.js";
import { generateWithFreeProviders } from "../../../../server/services/freeAiProviderService.js";
import { generateContentWithRetry } from "../../../../server/services/geminiService.js";
import { AiTaskCapability } from "../../../../server/services/taskRouterService.js";
import type {
  FacebookCommentReplyTone,
  FacebookGenerateCommentReplyInput,
  FacebookGenerateCommentReplyResult,
  FacebookPost,
} from "../../../../types/facebookVia.js";
import {
  buildCommentReplyPrompt,
  normalizeCommentReplyItems,
  splitPastedFanComments,
  replyInputError,
  hasReplyLink,
} from "../../lib/commentReplyBrief.js";

const ALLOWED_TONE_SET = new Set<string>(FB_COMMENT_REPLY_CONSTANTS.ALLOWED_TONES);

interface ValidatedCommentReplyRequest {
  fanComments: string[];
  tone: FacebookCommentReplyTone;
}

const validateCommentReplyRequest = (
  rawInput?: FacebookGenerateCommentReplyInput,
): ValidatedCommentReplyRequest => {
  const fanComments = splitPastedFanComments(String(rawInput?.commentsText || ""));
  if (fanComments.length === 0) {
    throw new Error(FB_VIA_ERRORS.COMMENT_REPLY_EMPTY_INPUT);
  }
  const error = replyInputError(fanComments);
  if (error) throw new Error(error);
  const candidateTone = String(rawInput?.tone || FB_COMMENT_REPLY_CONSTANTS.DEFAULT_TONE).trim();
  const tone: FacebookCommentReplyTone = ALLOWED_TONE_SET.has(candidateTone)
    ? (candidateTone as FacebookCommentReplyTone)
    : FB_COMMENT_REPLY_CONSTANTS.DEFAULT_TONE;
  return { fanComments, tone };
};

const tryParseJsonCandidate = (rawCandidate: string): unknown => {
  const cleaned = normalizeJsonWhitespace(rawCandidate.trim());
  if (!cleaned) return null;
  try {
    return parseAiJson<unknown>(cleaned);
  } catch {
    return null;
  }
};

const extractReplyJsonPayload = (rawText: string): unknown => {
  const trimmed = String(rawText || "").trim();
  if (!trimmed) return null;

  const direct = tryParseJsonCandidate(trimmed);
  if (direct) return direct;

  const fencedMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fencedMatch?.[1]) {
    const fencedParsed = tryParseJsonCandidate(fencedMatch[1]);
    if (fencedParsed) return fencedParsed;
  }

  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    const objectParsed = tryParseJsonCandidate(trimmed.slice(firstBrace, lastBrace + 1));
    if (objectParsed) return objectParsed;
  }

  const firstBracket = trimmed.indexOf("[");
  const lastBracket = trimmed.lastIndexOf("]");
  if (firstBracket >= 0 && lastBracket > firstBracket) {
    return tryParseJsonCandidate(trimmed.slice(firstBracket, lastBracket + 1));
  }

  return null;
};

export interface ExecutePostCommentReplyParams {
  pageName: string;
  pageNiche?: string;
  pageBio?: string;
  topic?: string;
  targetPost: FacebookPost;
  hasWebLink: boolean;
  rawInput?: FacebookGenerateCommentReplyInput;
}

// Pure text-only comment reply generator using stored post metadata (`caption`, `imageText`, `comment`, `notes`).
export async function executePostCommentReplyGeneration(
  params: ExecutePostCommentReplyParams,
): Promise<FacebookGenerateCommentReplyResult> {
  const { fanComments, tone } = validateCommentReplyRequest(params.rawInput);
  const effectiveTone: FacebookCommentReplyTone =
    tone === "link" && !(params.hasWebLink && hasReplyLink(params.targetPost)) ? FB_COMMENT_REPLY_CONSTANTS.DEFAULT_TONE : tone;
  const effectiveImageText = String(params.targetPost.imageText || "").trim();

  const prompt = buildCommentReplyPrompt({
    pageName: params.pageName,
    pageNiche: params.pageNiche,
    pageBio: params.pageBio,
    topic: params.topic,
    postOrder: params.targetPost.order,
    layoutId: params.targetPost.layoutId,
    imageStyle: params.targetPost.imageStyle,
    imageText: effectiveImageText,
    caption: params.targetPost.caption,
    firstComment: params.targetPost.comment,
    notes: params.targetPost.notes,
    blogTitle: params.targetPost.blogTitle,
    hasWebLink: params.hasWebLink,
    fanComments,
    tone: effectiveTone,
  });

  const keys = await resolveApiKeys().catch(() => null);

  // Fast pure-text lane (~1s): Gemini Flash-Lite text-only (no image upload, strict mode obedience & fluent Vietnamese).
  if (keys?.geminiKey) {
    const clientAi = new GoogleGenAI({
      apiKey: keys.geminiKey,
      httpOptions: { headers: { "User-Agent": SOURCE_TEXT_AISTUDIO_BUILD } },
    });

    for (const model of FB_COMMENT_REPLY_CONSTANTS.FAST_TEXT_MODELS) {
      try {
        const res = await clientAi.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: FB_COMMENT_REPLY_CONSTANTS.RESPONSE_MIME_JSON,
            maxOutputTokens: FB_COMMENT_REPLY_CONSTANTS.MAX_OUTPUT_TOKENS,
            temperature: FB_COMMENT_REPLY_CONSTANTS.TEMPERATURE,
          },
        });
        const items = normalizeCommentReplyItems(
          extractReplyJsonPayload(String(res?.text || "")),
          fanComments,
          effectiveTone,
        );
        if (items.length === fanComments.length) {
          return {
            items,
            provider: "google",
            model,
          };
        }
      } catch {
        // Rotate immediately to the next fast text model.
      }
    }
  }

  // Secondary fast text fallback: Groq / Cerebras when Gemini key is absent or rate-limited.
  if (keys && (keys.groqKey || keys.cerebrasKey)) {
    const fastResult = await generateWithFreeProviders(
      {
        contents: prompt,
        config: {
          responseMimeType: FB_COMMENT_REPLY_CONSTANTS.RESPONSE_MIME_JSON,
          maxOutputTokens: FB_COMMENT_REPLY_CONSTANTS.FAST_PROVIDER_MAX_TOKENS,
          temperature: FB_COMMENT_REPLY_CONSTANTS.TEMPERATURE,
        },
        task: {
          capability: AiTaskCapability.TextPlanning,
        },
      },
      { cerebrasKey: keys.cerebrasKey, groqKey: keys.groqKey },
    ).catch(() => null);

    if (fastResult?.response?.text) {
      const fastItems = normalizeCommentReplyItems(
        extractReplyJsonPayload(String(fastResult.response.text)),
        fanComments,
        effectiveTone,
      );
      if (fastItems.length === fanComments.length) {
        return {
          items: fastItems,
          provider: String(
            fastResult.response?.aiMetadata?.provider ||
              FB_COMMENT_REPLY_CONSTANTS.PROVIDER_FALLBACK,
          ),
          model: String(fastResult.response?.aiMetadata?.model || ""),
        };
      }
    }
  }

  // Final fallback lane: standard router rotation.
  let response: { text?: string; aiMetadata?: { provider?: string; model?: string } };
  try {
    response = await generateContentWithRetry({
      contents: prompt,
      config: {
        responseMimeType: FB_COMMENT_REPLY_CONSTANTS.RESPONSE_MIME_JSON,
        maxOutputTokens: FB_COMMENT_REPLY_CONSTANTS.MAX_OUTPUT_TOKENS,
        temperature: FB_COMMENT_REPLY_CONSTANTS.TEMPERATURE,
      },
      task: {
        capability: AiTaskCapability.TextPlanning,
      },
    });
  } catch {
    throw new Error(FB_VIA_ERRORS.COMMENT_REPLY_AI_FAILED);
  }

  const parsedPayload = extractReplyJsonPayload(String(response?.text || ""));
  const items = normalizeCommentReplyItems(parsedPayload, fanComments, effectiveTone);
  if (items.length !== fanComments.length) {
    throw new Error(FB_VIA_ERRORS.COMMENT_REPLY_AI_FAILED);
  }

  return {
    items,
    provider: String(response?.aiMetadata?.provider || FB_COMMENT_REPLY_CONSTANTS.PROVIDER_FALLBACK),
    model: String(response?.aiMetadata?.model || ""),
  };
}
