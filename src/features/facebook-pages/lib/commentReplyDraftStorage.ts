import { splitPastedFanComments } from "./commentReplyBrief.js";
import { FB_COMMENT_REPLY_CONSTANTS } from "../../../constants/facebookVia.js";
import { parseJson, stringifyJson } from "../../../lib/jsonStringify.js";
import { storageUtils } from "../../../lib/storage.js";
import type {
  FacebookCommentReplyItem,
  FacebookCommentReplyOption,
  FacebookCommentReplyTone,
  FacebookPost,
} from "../../../types/facebookVia.js";

export interface PersistedCommentReplyDraft {
  commentsInput: string;
  tone: FacebookCommentReplyTone;
  appliedTone: FacebookCommentReplyTone;
  items: FacebookCommentReplyItem[];
  copiedIndices: number[];
  collapsedIndices: number[];
  postContextExpanded: boolean;
  updatedAt: number;
}

interface StoredOpenModalEntry {
  postId: string;
  postSnapshot: FacebookPost;
  updatedAt: number;
}

type StoredDraftMap = Record<string, PersistedCommentReplyDraft>;
type StoredOpenModalMap = Record<string, StoredOpenModalEntry>;

const ALLOWED_TONE_SET = new Set<string>(FB_COMMENT_REPLY_CONSTANTS.ALLOWED_TONES);

const sanitizeTone = (raw: unknown, hasWebLink: boolean): FacebookCommentReplyTone => {
  const candidate = typeof raw === "string" && ALLOWED_TONE_SET.has(raw)
    ? (raw as FacebookCommentReplyTone)
    : FB_COMMENT_REPLY_CONSTANTS.DEFAULT_TONE;
  return candidate === "link" && !hasWebLink ? FB_COMMENT_REPLY_CONSTANTS.DEFAULT_TONE : candidate;
};

const sanitizeIndexArray = (raw: unknown, maxLen: number): number[] => {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw.filter(
        (idx): idx is number =>
          typeof idx === "number" && Number.isInteger(idx) && idx >= 0 && idx < maxLen,
      ),
    ),
  );
};

const sanitizeReplyItems = (raw: unknown): FacebookCommentReplyItem[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry): FacebookCommentReplyItem | null => {
      if (!entry || typeof entry !== "object") return null;
      const rec = entry as Record<string, unknown>;
      const fanComment = typeof rec.fanComment === "string" ? rec.fanComment.trim() : "";
      if (!fanComment || !Array.isArray(rec.replies)) return null;
      const replies: FacebookCommentReplyOption[] = rec.replies
        .map((opt): FacebookCommentReplyOption | null => {
          if (!opt || typeof opt !== "object") return null;
          const o = opt as Record<string, unknown>;
          const replyEn = typeof o.replyEn === "string" ? o.replyEn.trim() : "";
          const meaningVi = typeof o.meaningVi === "string" ? o.meaningVi.trim() : "";
          return replyEn ? { replyEn, meaningVi } : null;
        })
        .filter((opt): opt is FacebookCommentReplyOption => Boolean(opt));
      return replies.length > 0 ? { fanComment, replies } : null;
    })
    .filter((item): item is FacebookCommentReplyItem => Boolean(item));
};

const buildDraftKey = (viaId: string, postId: string): string => `${viaId}::${postId}`;
const buildOpenPageKey = (viaId: string, pageFolder: string): string =>
  `${viaId}::${pageFolder}`;

const readDraftMap = (): StoredDraftMap => {
  const raw = storageUtils.get(FB_COMMENT_REPLY_CONSTANTS.DRAFT_STORAGE_KEY);
  if (!raw) return {};
  const parsed = parseJson<unknown>(raw);
  return parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? (parsed as StoredDraftMap)
    : {};
};

const writeDraftMap = (nextMap: StoredDraftMap): void => {
  const entries = Object.entries(nextMap)
    .filter(([, val]) => Boolean(val && typeof val === "object"))
    .sort(([, a], [, b]) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0))
    .slice(0, FB_COMMENT_REPLY_CONSTANTS.MAX_STORED_DRAFTS);
  storageUtils.set(
    FB_COMMENT_REPLY_CONSTANTS.DRAFT_STORAGE_KEY,
    stringifyJson(Object.fromEntries(entries)),
  );
};

export function createEmptyCommentReplyDraft(hasWebLink: boolean): PersistedCommentReplyDraft {
  const defaultTone = sanitizeTone(FB_COMMENT_REPLY_CONSTANTS.DEFAULT_TONE, hasWebLink);
  return {
    commentsInput: "",
    tone: defaultTone,
    appliedTone: defaultTone,
    items: [],
    copiedIndices: [],
    collapsedIndices: [],
    postContextExpanded: false,
    updatedAt: 0,
  };
}

function matchingReplies(input: string, raw: unknown, tone: unknown, hasLink: boolean) {
  if (tone === "link" && !hasLink) return [];
  const items = sanitizeReplyItems(raw);
  const comments = splitPastedFanComments(input);
  return items.length === comments.length && items.every((item, i) => item.fanComment === comments[i]) ? items : [];
}

// Hydrates per-post comment reply state by merging instant localStorage draft with persisted post.json session.
export function hydrateCommentReplyDraft(
  post: FacebookPost,
  hasWebLink: boolean,
): PersistedCommentReplyDraft {
  const key = buildDraftKey(post.viaId, post.id);
  const storedRaw = readDraftMap()[key];
  const diskSession = post.commentReplySession;
  const diskUpdatedAt = diskSession?.updatedAt ? Date.parse(diskSession.updatedAt) || 0 : 0;

  if (storedRaw && typeof storedRaw === "object") {
    const localItems = sanitizeReplyItems(storedRaw.items);
    const localComments = typeof storedRaw.commentsInput === "string" ? storedRaw.commentsInput : "";
    const localUpdatedAt = Number(storedRaw.updatedAt) || 0;
    const hasLocalPayload = localComments.trim().length > 0 || localItems.length > 0;

    if (hasLocalPayload && (!diskSession || localUpdatedAt >= diskUpdatedAt)) {
      const items = matchingReplies(localComments, localItems, storedRaw.appliedTone ?? storedRaw.tone, hasWebLink);
      return {
        commentsInput: localComments,
        tone: sanitizeTone(storedRaw.tone, hasWebLink),
        appliedTone: sanitizeTone(storedRaw.appliedTone ?? storedRaw.tone, hasWebLink),
        items,
        copiedIndices: sanitizeIndexArray(storedRaw.copiedIndices, items.length),
        collapsedIndices: sanitizeIndexArray(storedRaw.collapsedIndices, items.length),
        postContextExpanded: storedRaw.postContextExpanded === true,
        updatedAt: Math.max(localUpdatedAt, diskUpdatedAt),
      };
    }
  }

  if (diskSession) {
    const diskItems = matchingReplies(diskSession.commentsText, diskSession.items, diskSession.tone, hasWebLink);
    const diskTone = sanitizeTone(diskSession.tone, hasWebLink);
    if (String(diskSession.commentsText || "").trim().length > 0 || diskItems.length > 0) {
      return {
        commentsInput: String(diskSession.commentsText || ""),
        tone: diskTone,
        appliedTone: diskTone,
        items: diskItems,
        copiedIndices: [],
        collapsedIndices: [],
        postContextExpanded: false,
        updatedAt: diskUpdatedAt || Date.now(),
      };
    }
  }

  return createEmptyCommentReplyDraft(hasWebLink);
}

export function writeCommentReplyDraft(
  viaId: string,
  postId: string,
  draft: Omit<PersistedCommentReplyDraft, "updatedAt"> & { updatedAt?: number },
): void {
  const key = buildDraftKey(viaId, postId);
  const currentMap = readDraftMap();
  const hasPayload = draft.commentsInput.trim().length > 0 || draft.items.length > 0;
  if (!hasPayload) {
    if (Object.hasOwn(currentMap, key)) {
      const nextMap = { ...currentMap };
      delete nextMap[key];
      writeDraftMap(nextMap);
    }
    return;
  }
  writeDraftMap({
    ...currentMap,
    [key]: {
      commentsInput: draft.commentsInput,
      tone: draft.tone,
      appliedTone: draft.appliedTone,
      items: draft.items,
      copiedIndices: sanitizeIndexArray(draft.copiedIndices, draft.items.length),
      collapsedIndices: sanitizeIndexArray(draft.collapsedIndices, draft.items.length),
      postContextExpanded: draft.postContextExpanded,
      updatedAt: draft.updatedAt ?? Date.now(),
    },
  });
}

export function removeCommentReplyDraft(viaId: string, postId: string): void {
  const key = buildDraftKey(viaId, postId);
  const currentMap = readDraftMap();
  if (!Object.hasOwn(currentMap, key)) return;
  const nextMap = { ...currentMap };
  delete nextMap[key];
  writeDraftMap(nextMap);
}

const readOpenModalMap = (): StoredOpenModalMap => {
  const raw = storageUtils.get(FB_COMMENT_REPLY_CONSTANTS.OPEN_MODAL_STORAGE_KEY);
  if (!raw) return {};
  const parsed = parseJson<unknown>(raw);
  return parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? (parsed as StoredOpenModalMap)
    : {};
};

// Remembers which post's Comment Reply modal is currently open on a Page so browser reload (F5) restores it seamlessly.
export function writeOpenCommentReplyModal(
  viaId: string,
  pageFolder: string,
  post: FacebookPost | null,
): void {
  if (!viaId || !pageFolder) return;
  const key = buildOpenPageKey(viaId, pageFolder);
  const current = readOpenModalMap();
  if (!post) {
    if (!Object.hasOwn(current, key)) return;
    const next = { ...current };
    delete next[key];
    storageUtils.set(FB_COMMENT_REPLY_CONSTANTS.OPEN_MODAL_STORAGE_KEY, stringifyJson(next));
    return;
  }
  storageUtils.set(
    FB_COMMENT_REPLY_CONSTANTS.OPEN_MODAL_STORAGE_KEY,
    stringifyJson({
      ...current,
      [key]: {
        postId: post.id,
        postSnapshot: post,
        updatedAt: Date.now(),
      },
    }),
  );
}

export function readOpenCommentReplyModal(
  viaId: string,
  pageFolder: string,
): { postId: string; postSnapshot: FacebookPost } | null {
  if (!viaId || !pageFolder) return null;
  const entry = readOpenModalMap()[buildOpenPageKey(viaId, pageFolder)];
  if (!entry || typeof entry !== "object" || typeof entry.postId !== "string" || !entry.postSnapshot) {
    return null;
  }
  return {
    postId: entry.postId,
    postSnapshot: entry.postSnapshot,
  };
}
