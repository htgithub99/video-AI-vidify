import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Link2,
  MessageCircle,
  MessageSquareReply,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { ImagePreviewModal } from "../../../components/common/ImagePreviewModal.js";
import { LoadingIcon } from "../../../components/common/LoadingIcon.js";
import { Button } from "../../../components/ui/Button.js";
import { Modal } from "../../../components/ui/Modal.js";
import { StudioTextarea } from "../../../components/ui/Studio.js";
import { CLIPBOARD_FEEDBACK } from "../../../constants/clipboardFeedback.js";
import {
  FB_COMMENT_REPLY_CONSTANTS,
  FB_POST_STYLES as PS,
  FB_STRATEGY_STYLES as SS,
  FB_VIA_SCAN,
  FB_VIA_STYLES as S,
  FB_VIA_UI,
  type FbViaTextSet,
} from "../../../constants/facebookVia.js";
import { useClipboardFeedback } from "../../../hooks/useClipboardFeedback.js";
import type { Lang } from "../../../lib/lang.js";
import { cn } from "../../../lib/utils.js";
import type {
  FacebookCommentReplyItem,
  FacebookCommentReplyTone,
  FacebookPost,
} from "../../../types/facebookVia.js";
import { getErrorMessage } from "../../../utils/errorUtils.js";
import {
  useClearCommentReplySession,
  useGenerateCommentReplies,
} from "../hooks/useGenerateCommentReplies.js";
import {
  FAN_COMMENT_DELIMITER,
  MAX_BATCH_FAN_COMMENTS,
  buildCommentReplyPrompt,
  splitPastedFanComments,
  hasReplyLink,
  replyInputError,
} from "../lib/commentReplyBrief.js";
import {
  hydrateCommentReplyDraft,
  removeCommentReplyDraft,
  writeCommentReplyDraft,
} from "../lib/commentReplyDraftStorage.js";
import { facebookPostAssetUrl } from "../services/facebookViaApi.js";

export interface FacebookCommentReplyModalProps {
  post: FacebookPost | null;
  pageName: string;
  pageNiche?: string;
  pageBio?: string;
  topic?: string;
  currentLang: Lang;
  t: FbViaTextSet;
  onPostUpdated?: (updated: FacebookPost) => void;
  onClose: () => void;
}

interface ReplyStyleDescriptor {
  key: FacebookCommentReplyTone;
  labelKey:
    | "commentReplyToneAuto"
    | "commentReplyToneEngage"
    | "commentReplyToneConcise"
    | "commentReplyToneLink";
  hintKey:
    | "commentReplyToneAutoHint"
    | "commentReplyToneEngageHint"
    | "commentReplyToneConciseHint"
    | "commentReplyToneLinkHint";
  icon: LucideIcon;
  requiresLink?: boolean;
}

const REPLY_STYLE_OPTIONS: readonly ReplyStyleDescriptor[] = [
  {
    key: "auto",
    labelKey: "commentReplyToneAuto",
    hintKey: "commentReplyToneAutoHint",
    icon: Sparkles,
  },
  {
    key: "engage",
    labelKey: "commentReplyToneEngage",
    hintKey: "commentReplyToneEngageHint",
    icon: MessageCircle,
  },
  {
    key: "concise",
    labelKey: "commentReplyToneConcise",
    hintKey: "commentReplyToneConciseHint",
    icon: Zap,
  },
  {
    key: "link",
    labelKey: "commentReplyToneLink",
    hintKey: "commentReplyToneLinkHint",
    icon: Link2,
    requiresLink: true,
  },
];

const TRAILING_DELIMITER_PATTERN = /(?:^|\n)\s*(?:-{3,}|={3,}|\/{3,})\s*$/;

export function FacebookCommentReplyModal({
  post,
  pageName,
  pageNiche,
  pageBio,
  topic,
  currentLang,
  t,
  onPostUpdated,
  onClose,
}: FacebookCommentReplyModalProps) {
  const [hydratedPostId, setHydratedPostId] = useState<string | null>(null);
  const [commentsInput, setCommentsInput] = useState("");
  const [tone, setTone] = useState<FacebookCommentReplyTone>(
    FB_COMMENT_REPLY_CONSTANTS.DEFAULT_TONE,
  );
  const [appliedTone, setAppliedTone] = useState<FacebookCommentReplyTone>(
    FB_COMMENT_REPLY_CONSTANTS.DEFAULT_TONE,
  );
  const [items, setItems] = useState<FacebookCommentReplyItem[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [postContextExpanded, setPostContextExpanded] = useState(false);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [collapsedCardIndices, setCollapsedCardIndices] = useState<ReadonlySet<number>>(
    () => new Set(),
  );
  const [copiedCardIndices, setCopiedCardIndices] = useState<ReadonlySet<number>>(
    () => new Set(),
  );
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const activePostIdRef = useRef<string | null>(post?.id ?? null);
  const hasPersistedSessionRef = useRef<boolean>(Boolean(post?.commentReplySession));
  activePostIdRef.current = post?.id ?? null;

  const { copiedKey, copyText } = useClipboardFeedback({
    duration: CLIPBOARD_FEEDBACK.SHORT_DURATION_MS,
    language: currentLang,
  });
  const replyMutation = useGenerateCommentReplies();
  const clearSessionMutation = useClearCommentReplySession();
  const resetMutation = replyMutation.reset;
  const isGenerating = replyMutation.isPending || clearSessionMutation.isPending;

  const hasWebLink = useMemo(
    () => (post ? hasReplyLink(post) : false),
    [post],
  );

  const postImageUrls = useMemo(() => {
    if (!post || post.publishedWithoutImage) return [];
    return post.assets
      .filter((asset) => asset.mediaType === FB_VIA_SCAN.MEDIA_IMAGE)
      .map((asset) =>
        facebookPostAssetUrl(
          post.viaId,
          post.pageFolder,
          post.folderName,
          asset.fileName,
          FB_VIA_SCAN.SCOPE_POST,
          String(asset.sizeBytes),
        ),
      );
  }, [post]);

  useEffect(() => {
    if (!post) {
      if (hydratedPostId !== null) {
        setHydratedPostId(null);
      }
      setErrorMessage("");
      setPreviewImageUrl(null);
      resetMutation();
      return;
    }
    if (hydratedPostId === post.id) return;

    const restored = hydrateCommentReplyDraft(post, hasWebLink);
    setCommentsInput(restored.commentsInput);
    setTone(restored.tone);
    setAppliedTone(restored.appliedTone);
    setItems(restored.items);
    setCopiedCardIndices(new Set(restored.copiedIndices));
    setCollapsedCardIndices(new Set(restored.collapsedIndices));
    setPostContextExpanded(restored.postContextExpanded);
    setErrorMessage("");
    setPreviewImageUrl(null);
    resetMutation();
    hasPersistedSessionRef.current = Boolean(post.commentReplySession);
    setHydratedPostId(post.id);
  }, [post, hasWebLink, hydratedPostId, resetMutation]);

  useEffect(() => {
    if (!hasWebLink && appliedTone === "link" && items.length) {
      setItems([]);
      setCopiedCardIndices(new Set());
      setCollapsedCardIndices(new Set());
    }
    if (!hasWebLink && tone === "link") {
      setTone(FB_COMMENT_REPLY_CONSTANTS.DEFAULT_TONE);
    }
  }, [hasWebLink, tone, appliedTone, items.length]);

  useEffect(() => {
    if (!post || hydratedPostId !== post.id) return;
    writeCommentReplyDraft(post.viaId, post.id, {
      commentsInput,
      tone,
      appliedTone,
      items,
      copiedIndices: Array.from(copiedCardIndices),
      collapsedIndices: Array.from(collapsedCardIndices),
      postContextExpanded,
    });
  }, [
    post,
    hydratedPostId,
    commentsInput,
    tone,
    appliedTone,
    items,
    copiedCardIndices,
    collapsedCardIndices,
    postContextExpanded,
  ]);

  const detectedComments = useMemo(
    () => splitPastedFanComments(commentsInput),
    [commentsInput],
  );

  const inputError = replyInputError(detectedComments, currentLang === "en");
  const updateInput = (value: string) => {
    setCommentsInput(value);
    setErrorMessage("");
    if (!items.length) return;
    const comments = splitPastedFanComments(value);
    if (comments.length !== items.length || items.some((item, i) => item.fanComment !== comments[i])) {
      setItems([]);
      setCopiedCardIndices(new Set());
      setCollapsedCardIndices(new Set());
    }
  };

  const postCode = useMemo(() => {
    if (!post) return "";
    return post.order > 0 && post.order < 100000
      ? String(post.order).padStart(FB_VIA_SCAN.REORDER_PAD_DIGITS, "0")
      : post.folderName;
  }, [post]);

  const storedImageText = useMemo(
    () => String(post?.imageText || "").trim(),
    [post?.imageText],
  );

  const postPreviewText = useMemo(() => {
    if (!post) return "";
    return (post.caption.trim() || post.blogTitle.trim() || FB_VIA_UI.DASH).replace(/\s+\n/g, "\n");
  }, [post]);

  const fallbackPromptText = useMemo(() => {
    if (!post || inputError || detectedComments.length === 0) return "";
    return buildCommentReplyPrompt({
      pageName,
      pageNiche,
      pageBio,
      topic,
      postOrder: post.order,
      layoutId: post.layoutId,
      imageStyle: post.imageStyle,
      imageText: storedImageText,
      caption: post.caption,
      firstComment: post.comment,
      notes: post.notes,
      blogTitle: post.blogTitle,
      hasWebLink,
      fanComments: detectedComments,
      tone,
    });
  }, [post, inputError, detectedComments, pageName, pageNiche, pageBio, topic, storedImageText, hasWebLink, tone]);

  const handleInsertSeparator = useCallback(() => {
    const trimmedEnd = commentsInput.replace(/\s+$/, "");
    if (!trimmedEnd) {
      textareaRef.current?.focus();
      return;
    }
    const nextText = TRAILING_DELIMITER_PATTERN.test(trimmedEnd)
      ? `${trimmedEnd}\n`
      : `${trimmedEnd}\n${FAN_COMMENT_DELIMITER}\n`;
    setCommentsInput(nextText);
    requestAnimationFrame(() => {
      const node = textareaRef.current;
      if (!node) return;
      node.focus();
      node.setSelectionRange(nextText.length, nextText.length);
      node.scrollTop = node.scrollHeight;
    });
  }, [commentsInput]);

  const toggleCardCollapse = useCallback((cardIndex: number) => {
    setCollapsedCardIndices((prev) => {
      const next = new Set(prev);
      if (next.has(cardIndex)) {
        next.delete(cardIndex);
      } else {
        next.add(cardIndex);
      }
      return next;
    });
  }, []);

  const allCardsCollapsed = useMemo(
    () => items.length > 0 && items.every((_, idx) => collapsedCardIndices.has(idx)),
    [items, collapsedCardIndices],
  );

  const handleToggleAllCards = useCallback(() => {
    if (allCardsCollapsed) {
      setCollapsedCardIndices(new Set());
      return;
    }
    setCollapsedCardIndices(new Set(items.map((_, idx) => idx)));
  }, [allCardsCollapsed, items]);

  const handleCopyReplyOption = useCallback(
    async (replyEn: string, copyOptionKey: string, commentIdx: number) => {
      const ok = await copyText(replyEn, copyOptionKey, t.commentReplyCopiedToast);
      if (ok) {
        setCopiedCardIndices((prev) => {
          if (prev.has(commentIdx)) return prev;
          const next = new Set(prev);
          next.add(commentIdx);
          return next;
        });
      }
    },
    [copyText, t.commentReplyCopiedToast],
  );

  const handleClearSavedSession = useCallback(() => {
    if (!post || isGenerating) return;
    setCommentsInput("");
    setItems([]);
    setCopiedCardIndices(new Set());
    setCollapsedCardIndices(new Set());
    setErrorMessage("");
    removeCommentReplyDraft(post.viaId, post.id);
    if (post.commentReplySession || hasPersistedSessionRef.current) {
      hasPersistedSessionRef.current = false;
      clearSessionMutation.mutate(
        { viaId: post.viaId, postId: post.id },
        {
          onError: (error) => {
            if (activePostIdRef.current !== post.id) return;
            hasPersistedSessionRef.current = true;
            setErrorMessage(getErrorMessage(error, t.loadError));
          },
          onSuccess: (updatedPost) => {
            onPostUpdated?.(updatedPost);
          },
        },
      );
    }
    textareaRef.current?.focus();
  }, [post, isGenerating, clearSessionMutation, onPostUpdated, t.loadError]);

  const executeGeneration = async (requestedTone: FacebookCommentReplyTone) => {
    if (!post || isGenerating) return;
    if (inputError) { toast.error(inputError); return; }
    if (detectedComments.length === 0) {
      textareaRef.current?.focus();
      toast.error(t.commentReplyEmptyInputError);
      return;
    }
    const effectiveTone: FacebookCommentReplyTone =
      !hasWebLink && requestedTone === "link"
        ? FB_COMMENT_REPLY_CONSTANTS.DEFAULT_TONE
        : requestedTone;

    const targetPostId = post.id;
    const targetViaId = post.viaId;
    const submittedComments = commentsInput;
    setErrorMessage("");
    try {
      const response = await replyMutation.mutateAsync({
        viaId: targetViaId,
        postId: targetPostId,
        input: {
          commentsText: submittedComments,
          tone: effectiveTone,
        },
      });
      writeCommentReplyDraft(targetViaId, targetPostId, {
        commentsInput: submittedComments,
        tone: response.session?.tone ?? effectiveTone,
        appliedTone: response.session?.tone ?? effectiveTone,
        items: response.items,
        copiedIndices: [],
        collapsedIndices: [],
        postContextExpanded,
      });
      if (response.post) {
        onPostUpdated?.(response.post);
      }
      if (activePostIdRef.current !== targetPostId) return;
      hasPersistedSessionRef.current = true;
      setItems(response.items);
      setAppliedTone(response.session?.tone ?? effectiveTone);
      setTone(response.session?.tone ?? effectiveTone);
      setCollapsedCardIndices(new Set());
      setCopiedCardIndices(new Set());
    } catch (error) {
      if (activePostIdRef.current !== targetPostId) return;
      const message = getErrorMessage(error, t.loadError);
      setErrorMessage(message);
      toast.error(message);
    }
  };

  const handleSelectTone = (nextTone: FacebookCommentReplyTone) => {
    if (isGenerating) return;
    setTone(nextTone);
    if (detectedComments.length > 0 && items.length > 0 && nextTone !== appliedTone) {
      void executeGeneration(nextTone);
    }
  };

  if (!post) return null;

  const promptCopyKey = `comment-reply-prompt-${post.id}`;
  const appliedStyleDesc =
    REPLY_STYLE_OPTIONS.find((item) => item.key === appliedTone) || REPLY_STYLE_OPTIONS[0];
  const primaryThumbUrl = postImageUrls[0] || "";

  return (
    <>
      <Modal
        isOpen={Boolean(post)}
        onClose={() => !isGenerating && onClose()}
        maxWidth="max-w-5xl"
        bodyClassName="!p-4 sm:!p-5 !overflow-hidden flex flex-col min-h-0"
        title={
          <div className={S.MODAL_TITLE_WRAP}>
            <div className={S.MODAL_TITLE_ICON}>
              <MessageSquareReply className={S.ICON_4} />
            </div>
            <div className={S.MIN_W_0_LEFT}>
              <div className={S.MODAL_TITLE_TEXT}>
                {FB_VIA_UI.withCodeToken(t.commentReplyModalTitle, postCode)}
              </div>
              <p className={S.MODAL_TITLE_SUB}>
                {FB_VIA_UI.withPageToken(t.commentReplyModalSubtitle, pageName)}
              </p>
            </div>
          </div>
        }
        footer={
          <div className="flex w-full items-center justify-between gap-2.5 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              {fallbackPromptText && (
                <Button
                  variant={FB_VIA_UI.UNSTYLED}
                  type={FB_VIA_UI.TYPE_BUTTON}
                  title={t.commentReplyCopyPromptTitle}
                  aria-label={t.commentReplyCopyPromptTitle}
                  disabled={isGenerating}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() =>
                    void copyText(
                      fallbackPromptText,
                      promptCopyKey,
                      t.commentReplyCopyPromptToast,
                    )
                  }
                  className={cn(
                    PS.INLINE_ROW_ICON_BTN,
                    "!h-10 !w-10 !min-h-[40px] !min-w-[40px] shrink-0",
                    copiedKey === promptCopyKey && S.BTN_ACTIVE,
                  )}>
                  {copiedKey === promptCopyKey ? (
                    <CheckCircle2 className={PS.ICON_3_5_COPIED} />
                  ) : (
                    <Copy className={PS.ICON_3_5} />
                  )}
                </Button>
              )}
              <span className="hidden md:inline text-[11px] font-medium text-[var(--studio-text-muted)] truncate">
                {t.commentReplySeparatorHint}
              </span>
            </div>

            <div className="flex items-center gap-2 ml-auto shrink-0">
              <Button
                variant={FB_VIA_UI.UNSTYLED}
                type={FB_VIA_UI.TYPE_BUTTON}
                title={t.commentReplyCloseBtn}
                disabled={isGenerating}
                onClick={onClose}
                className={S.BTN}>
                <X className={S.ICON_3_5} />
                <span className={S.TRUNCATE}>{t.commentReplyCloseBtn}</span>
              </Button>
              <Button
                variant={FB_VIA_UI.UNSTYLED}
                type={FB_VIA_UI.TYPE_BUTTON}
                title={items.length > 0 ? t.commentReplyRegenerateBtn : t.commentReplyGenerateBtn}
                disabled={isGenerating || !!inputError || detectedComments.length === 0}
                onClick={() => void executeGeneration(tone)}
                className={cn(S.BTN, S.BTN_PRIMARY, S.BTN_PX_4)}>
                {isGenerating ? (
                  <LoadingIcon className={S.ICON_3_5_SPIN} />
                ) : items.length > 0 ? (
                  <RefreshCw className={S.ICON_3_5} />
                ) : (
                  <Sparkles className={S.ICON_3_5} />
                )}
                <span className={S.TRUNCATE}>
                  {isGenerating
                    ? t.commentReplyGeneratingBtn
                    : items.length > 0
                      ? t.commentReplyRegenerateBtn
                      : t.commentReplyGenerateBtn}
                </span>
              </Button>
            </div>
          </div>
        }>
        {/* 2-Column Studio Workbench: Left Composer (Fixed) | Right Answer Box (Independently Scrollable) */}
        <div className="grid grid-cols-1 lg:grid-cols-[364px_minmax(0,1fr)] gap-4 lg:h-[512px] max-h-[72vh] min-h-0 overflow-hidden">
          {/* LEFT COLUMN: Post Context + 2x2 Style Grid + Multi-line Comment Input */}
          <div className="flex flex-col gap-3 min-h-0 overflow-hidden">
            {/* Compact Collapsible Post Context (reads stored post.imageText automatically) */}
            <div className="shrink-0 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] overflow-hidden">
              <div
                onClick={() => setPostContextExpanded((prev) => !prev)}
                className="flex items-center justify-between gap-2 px-3 py-2 cursor-pointer select-none">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className={SS.SYNC_POST_CODE}>{`#${postCode}`}</span>
                  <span className="text-xs font-extrabold text-[var(--studio-text)] truncate">
                    {t.commentReplyPostContextLabel}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={cn(
                      hasWebLink ? PS.BLOG_BADGE_UPLOADED : PS.BLOG_BADGE_UNKNOWN,
                      "shrink-0",
                    )}>
                    <Link2 className={PS.ICON_3} />
                    <span>
                      {hasWebLink ? t.commentReplyBadgeHasLink : t.commentReplyBadgeNoLink}
                    </span>
                  </span>
                  <Button
                    variant={FB_VIA_UI.UNSTYLED}
                    type={FB_VIA_UI.TYPE_BUTTON}
                    aria-expanded={postContextExpanded}
                    title={
                      postContextExpanded
                        ? t.commentReplyCollapsePostTitle
                        : t.commentReplyExpandPostTitle
                    }
                    aria-label={
                      postContextExpanded
                        ? t.commentReplyCollapsePostTitle
                        : t.commentReplyExpandPostTitle
                    }
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={(event) => {
                      event.stopPropagation();
                      setPostContextExpanded((prev) => !prev);
                    }}
                    className="btn-icon-tiny box-border inline-flex !h-7 !w-7 !min-h-[28px] !max-h-[28px] !min-w-[28px] items-center justify-center rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] text-[var(--studio-text-secondary)] cursor-pointer shrink-0">
                    {postContextExpanded ? (
                      <ChevronUp className={PS.ICON_3_5} />
                    ) : (
                      <ChevronDown className={PS.ICON_3_5} />
                    )}
                  </Button>
                </div>
              </div>

              <div
                className={cn(
                  "border-t border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2 flex items-start gap-2.5",
                  postContextExpanded && "max-h-[116px] overflow-y-auto custom-scrollbar",
                )}>
                {primaryThumbUrl && (
                  <img
                    src={primaryThumbUrl}
                    alt=""
                    title={t.zoomImage}
                    loading={FB_VIA_UI.LAZY}
                    onClick={() => setPreviewImageUrl(primaryThumbUrl)}
                    className="w-10 h-10 rounded-lg object-cover border border-[var(--studio-border)] shrink-0 cursor-zoom-in"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  {storedImageText && (
                    <p
                      className={cn(
                        "text-xs font-bold text-[var(--studio-accent)] leading-snug break-words",
                        !postContextExpanded && "line-clamp-1",
                      )}
                      title={storedImageText}>
                      <span className="text-[var(--studio-text-muted)] mr-1">
                        {t.postImageTextPrefix}
                      </span>
                      <span>{storedImageText}</span>
                    </p>
                  )}
                  <p
                    className={cn(
                      "text-xs text-[var(--studio-text-secondary)] leading-relaxed break-words",
                      postContextExpanded ? "whitespace-pre-wrap" : "line-clamp-2",
                    )}
                    title={!postContextExpanded ? postPreviewText : undefined}>
                    {postPreviewText}
                  </p>
                </div>
              </div>
            </div>

            {/* 2x2 Reply Style Selector — Switching styles auto-regenerates when answers are present */}
            <div className="shrink-0 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[var(--studio-text)]">
                  {t.commentReplyStyleLabel}
                </span>
                <span className="text-[11px] font-medium text-[var(--studio-text-muted)]">
                  {FB_VIA_UI.withCountToken(t.commentReplyMaxBatchNote, MAX_BATCH_FAN_COMMENTS)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {REPLY_STYLE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const disabledOpt = Boolean(opt.requiresLink && !hasWebLink);
                  const active = tone === opt.key && !disabledOpt;
                  const hint = disabledOpt
                    ? t.commentReplyToneLinkDisabledHint
                    : t[opt.hintKey];
                  return (
                    <Button
                      key={opt.key}
                      variant={FB_VIA_UI.UNSTYLED}
                      type={FB_VIA_UI.TYPE_BUTTON}
                      role={FB_VIA_UI.ROLE_RADIO}
                      aria-checked={active}
                      disabled={disabledOpt || isGenerating}
                      title={hint}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        if (!disabledOpt) handleSelectTone(opt.key);
                      }}
                      className={cn(
                        S.BTN,
                        "w-full justify-center",
                        active && S.BTN_ACTIVE,
                      )}>
                      <Icon className={PS.ICON_3_5} />
                      <span className={S.TRUNCATE}>{t[opt.labelKey]}</span>
                    </Button>
                  );
                })}
              </div>
            </div>

            {/* Multi-line Comment Input Box with 1-click `---` Separator Insertion */}
            <div className="flex-1 min-h-0 flex flex-col gap-1.5">
              <div className="shrink-0 flex items-center justify-between gap-2 min-h-[28px]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs font-extrabold text-[var(--studio-text)]">
                    {t.commentReplyInputLabel}
                  </span>
                  {detectedComments.length > 0 && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-lg border border-emerald-500/35 bg-emerald-500/12 font-mono text-[11px] font-extrabold text-emerald-500 shrink-0">
                      {FB_VIA_UI.withCountToken(
                        t.commentReplyDetectedCount,
                        detectedComments.length,
                      )}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    variant={FB_VIA_UI.UNSTYLED}
                    type={FB_VIA_UI.TYPE_BUTTON}
                    title={t.commentReplyAddSeparatorTitle}
                    disabled={
                      isGenerating ||
                      !commentsInput.trim() ||
                      detectedComments.length >= MAX_BATCH_FAN_COMMENTS
                    }
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={handleInsertSeparator}
                    className="btn-tag box-border inline-flex items-center justify-center rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-2.5 !h-7 !min-h-[28px] !max-h-[28px] text-[11px] font-extrabold text-[var(--studio-accent)] cursor-pointer disabled:opacity-40">
                    <Plus className="w-3 h-3 shrink-0" />
                    <span className={S.TRUNCATE}>{t.commentReplyAddSeparatorBtn}</span>
                  </Button>

                  {(commentsInput.trim().length > 0 || items.length > 0) && (
                    <Button
                      variant={FB_VIA_UI.UNSTYLED}
                      type={FB_VIA_UI.TYPE_BUTTON}
                      title={t.commentReplyClearInputBtn}
                      aria-label={t.commentReplyClearInputBtn}
                      disabled={isGenerating}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={handleClearSavedSession}
                      className="btn-icon-tiny box-border inline-flex !h-7 !w-7 !min-h-[28px] !max-h-[28px] !min-w-[28px] items-center justify-center rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] text-[var(--studio-text-secondary)] cursor-pointer disabled:opacity-40">
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    </Button>
                  )}
                </div>
              </div>

              <StudioTextarea
                ref={textareaRef}
                value={commentsInput}
                disabled={isGenerating}
                onChange={(event) => updateInput(event.target.value)}
                onKeyDown={(event) => {
                  if ((event.ctrlKey || event.metaKey) && event.key === FB_VIA_UI.KEY_ENTER) {
                    event.preventDefault();
                    void executeGeneration(tone);
                  }
                }}
                placeholder={t.commentReplyInputPlaceholder}
                className="flex-1 min-h-[136px] w-full rounded-xl border border-[var(--studio-border)] bg-[var(--studio-input)] px-3.5 py-2.5 text-xs sm:text-[13px] text-[var(--studio-text)] placeholder:text-[var(--studio-text-muted)] leading-relaxed outline-none resize-none overflow-y-auto custom-scrollbar"
              />
            </div>
          </div>

          {/* RIGHT COLUMN: Dedicated Answer Box — ONLY this Answer Box scrolls */}
          <div className="flex flex-col min-h-[280px] lg:min-h-0 h-full rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] overflow-hidden">
            {/* Pinned Answer Box Header */}
            <div className="shrink-0 flex items-center justify-between gap-2 px-4 h-11 border-b border-[var(--studio-border)] bg-[var(--studio-surface)]">
              <div className="flex items-center gap-2 min-w-0">
                {isGenerating && items.length > 0 ? (
                  <LoadingIcon className="w-3.5 h-3.5 animate-spin text-[var(--studio-accent)] shrink-0" />
                ) : (
                  <MessageSquareReply className="w-3.5 h-3.5 text-[var(--studio-accent)] shrink-0" />
                )}
                <span className="text-xs font-extrabold text-[var(--studio-text)] truncate">
                  {items.length > 0
                    ? FB_VIA_UI.withCountToken(t.commentReplyResultsHeader, items.length)
                    : t.commentReplyResultsBoxTitle}
                </span>
                {items.length > 0 && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-accent-soft)] text-[10.5px] font-extrabold text-[var(--studio-accent)] shrink-0">
                    {t[appliedStyleDesc.labelKey]}
                  </span>
                )}
                {copiedCardIndices.size > 0 && items.length > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-emerald-500/35 bg-emerald-500/12 font-mono text-[11px] font-extrabold text-emerald-500 shrink-0">
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                    <span>
                      {FB_VIA_UI.withProgressTokens(
                        t.commentReplyAnsweredProgress,
                        copiedCardIndices.size,
                        items.length,
                      )}
                    </span>
                  </span>
                )}
              </div>

              {items.length > 1 && (
                <Button
                  variant={FB_VIA_UI.UNSTYLED}
                  type={FB_VIA_UI.TYPE_BUTTON}
                  title={
                    allCardsCollapsed
                      ? t.commentReplyExpandAllBtn
                      : t.commentReplyCollapseAllBtn
                  }
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={handleToggleAllCards}
                  className="btn-tag box-border inline-flex items-center gap-1 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-2.5 !h-7 !min-h-[28px] !max-h-[28px] text-[11px] font-bold text-[var(--studio-text-secondary)] cursor-pointer shrink-0">
                  {allCardsCollapsed ? (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {allCardsCollapsed
                      ? t.commentReplyExpandAllBtn
                      : t.commentReplyCollapseAllBtn}
                  </span>
                </Button>
              )}
            </div>

            {(inputError || errorMessage) && (
              <div
                role={FB_VIA_UI.ROLE_ALERT}
                className="shrink-0 mx-3.5 mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-400 break-words">
                {inputError || errorMessage}
              </div>
            )}

            {/* Dedicated Scrollable Answer Container — ONLY this area scrolls */}
            <div
              data-testid="comment-reply-results-scroll"
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar p-3.5">
              {isGenerating && items.length === 0 ? (
                <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center gap-2.5">
                  <LoadingIcon className="w-6 h-6 animate-spin text-[var(--studio-accent)]" />
                  <p className="text-xs font-bold text-[var(--studio-text-secondary)]">
                    {t.commentReplyGeneratingState}
                  </p>
                </div>
              ) : items.length === 0 ? (
                <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center gap-2 px-6">
                  <div className="w-11 h-11 rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface)] text-[var(--studio-accent)] flex items-center justify-center shrink-0">
                    <MessageSquareReply className="w-4 h-4" />
                  </div>
                  <p className="text-xs sm:text-[13px] font-extrabold text-[var(--studio-text)]">
                    {t.commentReplyEmptyStateTitle}
                  </p>
                  <p className="text-xs text-[var(--studio-text-muted)] max-w-md leading-relaxed">
                    {t.commentReplyEmptyStateDesc}
                  </p>
                </div>
              ) : (
                <div className={cn("space-y-3", isGenerating && "opacity-60 pointer-events-none")}>
                  {items.map((item, commentIdx) => {
                    const isCardCollapsed = collapsedCardIndices.has(commentIdx);
                    const isCardAnswered = copiedCardIndices.has(commentIdx);
                    return (
                      <div
                        key={`${commentIdx}-${item.fanComment.slice(0, 32)}`}
                        className={cn(
                          "rounded-xl border bg-[var(--studio-surface)] overflow-hidden",
                          isCardAnswered
                            ? "border-emerald-500/45"
                            : "border-[var(--studio-border)]",
                        )}>
                        {/* Collapsible Original Fan Comment Header */}
                        <div
                          onClick={() => toggleCardCollapse(commentIdx)}
                          className="px-3.5 py-2.5 flex items-start justify-between gap-2.5 cursor-pointer select-none">
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <span className="mt-0.5 inline-flex h-5 min-w-[26px] items-center justify-center rounded-md border border-[var(--studio-border)] bg-[var(--studio-accent-soft)] px-1.5 font-mono text-[10.5px] font-black text-[var(--studio-accent)] shrink-0">
                              {`#${commentIdx + 1}`}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p
                                className={cn(
                                  "text-xs sm:text-[13px] font-bold text-[var(--studio-text)] leading-snug break-words",
                                  isCardCollapsed ? "truncate" : "whitespace-pre-line",
                                )}
                                title={item.fanComment}>
                                {item.fanComment}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {isCardAnswered && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-emerald-500/35 bg-emerald-500/12 text-[10px] font-extrabold text-emerald-500">
                                <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                                <span>{t.commentReplyAnsweredBadge}</span>
                              </span>
                            )}
                            <Button
                              variant={FB_VIA_UI.UNSTYLED}
                              type={FB_VIA_UI.TYPE_BUTTON}
                              aria-expanded={!isCardCollapsed}
                              title={
                                isCardCollapsed
                                  ? t.commentReplyExpandCardTitle
                                  : t.commentReplyCollapseCardTitle
                              }
                              aria-label={
                                isCardCollapsed
                                  ? t.commentReplyExpandCardTitle
                                  : t.commentReplyCollapseCardTitle
                              }
                              onMouseDown={(event) => event.preventDefault()}
                              onClick={(event) => {
                                event.stopPropagation();
                                toggleCardCollapse(commentIdx);
                              }}
                              className="btn-icon-tiny box-border inline-flex !h-7 !w-7 !min-h-[28px] !max-h-[28px] !min-w-[28px] items-center justify-center rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] text-[var(--studio-text-secondary)] cursor-pointer shrink-0">
                              {isCardCollapsed ? (
                                <ChevronDown className={PS.ICON_3_5} />
                              ) : (
                                <ChevronUp className={PS.ICON_3_5} />
                              )}
                            </Button>
                          </div>
                        </div>

                        {/* Collapsible Reply Options with strictly Icon-Only Copy Buttons */}
                        {!isCardCollapsed && (
                          <div className="border-t border-[var(--studio-border)] bg-[var(--studio-page)]/50 p-2.5 space-y-2">
                            {item.replies.map((option, optIdx) => {
                              const copyOptionKey = `reply-${post.id}-${commentIdx}-${optIdx}`;
                              const isCopied = copiedKey === copyOptionKey;
                              return (
                                <div
                                  key={copyOptionKey}
                                  className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2.5 flex items-start justify-between gap-2.5">
                                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                    <span className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-md border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] font-mono text-[10.5px] font-extrabold text-[var(--studio-text-secondary)] shrink-0">
                                      {optIdx + 1}
                                    </span>
                                    <div className="min-w-0 flex-1 space-y-1">
                                      <p className="text-xs sm:text-[13px] font-semibold text-[var(--studio-text)] leading-relaxed break-words">
                                        {option.replyEn}
                                      </p>
                                      {option.meaningVi && (
                                        <p className="text-[11.5px] text-[var(--studio-text-muted)] leading-snug break-words">
                                          <span className="font-bold text-[var(--studio-text-secondary)] mr-1">
                                            {t.commentReplyViPrefix}
                                          </span>
                                          <span>{option.meaningVi}</span>
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  <Button
                                    variant={FB_VIA_UI.UNSTYLED}
                                    type={FB_VIA_UI.TYPE_BUTTON}
                                    title={t.commentReplyCopyTitle}
                                    aria-label={t.commentReplyCopyTitle}
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={() =>
                                      void handleCopyReplyOption(
                                        option.replyEn,
                                        copyOptionKey,
                                        commentIdx,
                                      )
                                    }
                                    className={cn(
                                      PS.INLINE_ROW_ICON_BTN,
                                      isCopied && S.BTN_ACTIVE,
                                    )}>
                                    {isCopied ? (
                                      <CheckCircle2 className={PS.ICON_3_5_COPIED} />
                                    ) : (
                                      <Copy className={PS.ICON_3_5} />
                                    )}
                                  </Button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </Modal>

      <ImagePreviewModal
        imageUrl={previewImageUrl}
        images={postImageUrls}
        currentLang={currentLang}
        onClose={() => setPreviewImageUrl(null)}
      />
    </>
  );
}
