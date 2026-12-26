import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Link2,
  MessageCircle,
  MessageSquareReply,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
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
import { useGenerateCommentReplies } from "../hooks/useGenerateCommentReplies.js";
import {
  MAX_BATCH_FAN_COMMENTS,
  buildCommentReplyPrompt,
  splitPastedFanComments,
} from "../lib/commentReplyBrief.js";
import { isLink } from "../lib/marketingAnalytics.js";

export interface FacebookCommentReplyModalProps {
  post: FacebookPost | null;
  pageName: string;
  pageNiche?: string;
  pageBio?: string;
  topic?: string;
  currentLang: Lang;
  t: FbViaTextSet;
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

export function FacebookCommentReplyModal({
  post,
  pageName,
  pageNiche,
  pageBio,
  topic,
  currentLang,
  t,
  onClose,
}: FacebookCommentReplyModalProps) {
  const [commentsInput, setCommentsInput] = useState("");
  const [tone, setTone] = useState<FacebookCommentReplyTone>(
    FB_COMMENT_REPLY_CONSTANTS.DEFAULT_TONE,
  );
  const [items, setItems] = useState<FacebookCommentReplyItem[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [postContextExpanded, setPostContextExpanded] = useState(false);
  const [composerExpanded, setComposerExpanded] = useState(true);
  const [collapsedCardIndices, setCollapsedCardIndices] = useState<ReadonlySet<number>>(
    () => new Set(),
  );
  const [copiedCardIndices, setCopiedCardIndices] = useState<ReadonlySet<number>>(
    () => new Set(),
  );

  const { copiedKey, copyText } = useClipboardFeedback({
    duration: CLIPBOARD_FEEDBACK.SHORT_DURATION_MS,
    language: currentLang,
  });
  const replyMutation = useGenerateCommentReplies();
  const resetMutation = replyMutation.reset;
  const isGenerating = replyMutation.isPending;

  const hasWebLink = useMemo(
    () => (post ? isLink(post) || Boolean(post.blogUrl.trim()) : false),
    [post],
  );

  useEffect(() => {
    setCommentsInput("");
    setItems([]);
    setErrorMessage("");
    setPostContextExpanded(false);
    setComposerExpanded(true);
    setCollapsedCardIndices(new Set());
    setCopiedCardIndices(new Set());
    setTone(FB_COMMENT_REPLY_CONSTANTS.DEFAULT_TONE);
    resetMutation();
  }, [post?.id, resetMutation]);

  useEffect(() => {
    if (!hasWebLink && tone === "link") {
      setTone(FB_COMMENT_REPLY_CONSTANTS.DEFAULT_TONE);
    }
  }, [hasWebLink, tone]);

  const detectedComments = useMemo(
    () => splitPastedFanComments(commentsInput),
    [commentsInput],
  );

  const postCode = useMemo(() => {
    if (!post) return "";
    return post.order > 0 && post.order < 100000
      ? String(post.order).padStart(FB_VIA_SCAN.REORDER_PAD_DIGITS, "0")
      : post.folderName;
  }, [post]);

  const postPreviewText = useMemo(() => {
    if (!post) return "";
    return (post.caption.trim() || post.blogTitle.trim() || FB_VIA_UI.DASH).replace(/\s+\n/g, "\n");
  }, [post]);

  const fallbackPromptText = useMemo(() => {
    if (!post || detectedComments.length === 0) return "";
    return buildCommentReplyPrompt({
      pageName,
      pageNiche,
      pageBio,
      topic,
      postOrder: post.order,
      caption: post.caption,
      firstComment: post.comment,
      notes: post.notes,
      blogTitle: post.blogTitle,
      hasWebLink,
      fanComments: detectedComments,
      tone,
    });
  }, [post, detectedComments, pageName, pageNiche, pageBio, topic, hasWebLink, tone]);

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

  const handleGenerate = async () => {
    if (!post || isGenerating) return;
    if (detectedComments.length === 0) {
      setComposerExpanded(true);
      toast.error(t.commentReplyEmptyInputError);
      return;
    }
    setErrorMessage("");
    try {
      const response = await replyMutation.mutateAsync({
        viaId: post.viaId,
        postId: post.id,
        input: {
          commentsText: commentsInput,
          tone: !hasWebLink && tone === "link" ? FB_COMMENT_REPLY_CONSTANTS.DEFAULT_TONE : tone,
        },
      });
      setItems(response.items);
      setCollapsedCardIndices(new Set());
      setCopiedCardIndices(new Set());
    } catch (error) {
      const message = getErrorMessage(error, t.loadError);
      setErrorMessage(message);
      toast.error(message);
    }
  };

  if (!post) return null;

  const promptCopyKey = `comment-reply-prompt-${post.id}`;

  return (
    <Modal
      isOpen={Boolean(post)}
      onClose={() => !isGenerating && onClose()}
      maxWidth={FB_VIA_UI.MODAL_4XL}
      bodyClassName="!p-0 flex flex-col !overflow-hidden min-h-0"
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
        <div className="flex w-full items-center justify-between gap-2">
          <div className="flex items-center gap-2">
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
                  "!h-10 !w-10 !min-h-[40px] !min-w-[40px]",
                  copiedKey === promptCopyKey && S.BTN_ACTIVE,
                )}>
                {copiedKey === promptCopyKey ? (
                  <CheckCircle2 className={PS.ICON_3_5_COPIED} />
                ) : (
                  <Copy className={PS.ICON_3_5} />
                )}
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2 ml-auto">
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
              disabled={isGenerating || detectedComments.length === 0}
              onClick={() => void handleGenerate()}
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
      {/* Pinned Top Section: Collapsible Post Context + Collapsible Composer (Never scrolls away) */}
      <div className="shrink-0 border-b border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-4 sm:px-5 py-3 space-y-2.5">
        {/* Collapsible Post Context Bar */}
        <div className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] overflow-hidden">
          <div
            onClick={() => setPostContextExpanded((prev) => !prev)}
            className="flex items-center justify-between gap-2 px-3 py-1.5 cursor-pointer select-none min-w-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className={SS.SYNC_POST_CODE}>{`#${postCode}`}</span>
              {!postContextExpanded ? (
                <span
                  className="text-xs text-[var(--studio-text-secondary)] truncate min-w-0 flex-1"
                  title={postPreviewText}>
                  {postPreviewText}
                </span>
              ) : (
                <span className="text-xs font-extrabold text-[var(--studio-text)] truncate">
                  {t.commentReplyPostContextLabel}
                </span>
              )}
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
                className="box-border inline-flex !h-7 !w-7 !min-h-[28px] !max-h-[28px] !min-w-[28px] items-center justify-center rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] text-[var(--studio-text-secondary)] cursor-pointer shrink-0">
                {postContextExpanded ? (
                  <ChevronUp className={PS.ICON_3_5} />
                ) : (
                  <ChevronDown className={PS.ICON_3_5} />
                )}
              </Button>
            </div>
          </div>
          {postContextExpanded && (
            <div className="border-t border-[var(--studio-border)] bg-[var(--studio-page)] px-3.5 py-2.5 max-h-[112px] overflow-y-auto custom-scrollbar">
              <p className="text-xs text-[var(--studio-text-secondary)] leading-relaxed whitespace-pre-wrap break-words">
                {postPreviewText}
              </p>
            </div>
          )}
        </div>

        {/* Collapsible Input & Reply Style Composer */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 min-h-[30px]">
            <div className="flex items-center gap-2 min-w-0">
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
              <span className="hidden sm:inline text-[11px] font-medium text-[var(--studio-text-muted)]">
                {`· ${FB_VIA_UI.withCountToken(t.commentReplyMaxBatchNote, MAX_BATCH_FAN_COMMENTS)}`}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {composerExpanded && commentsInput.trim().length > 0 && (
                <Button
                  variant={FB_VIA_UI.UNSTYLED}
                  type={FB_VIA_UI.TYPE_BUTTON}
                  title={t.commentReplyClearInputBtn}
                  disabled={isGenerating}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    setCommentsInput("");
                    setErrorMessage("");
                  }}
                  className="box-border inline-flex items-center gap-1 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] px-2.5 !h-7 !min-h-[28px] !max-h-[28px] text-[11px] font-bold text-[var(--studio-text-secondary)] cursor-pointer disabled:opacity-45">
                  <Trash2 className="w-3 h-3 shrink-0" />
                  <span>{t.commentReplyClearInputBtn}</span>
                </Button>
              )}
              {(items.length > 0 || !composerExpanded) && (
                <Button
                  variant={FB_VIA_UI.UNSTYLED}
                  type={FB_VIA_UI.TYPE_BUTTON}
                  aria-expanded={composerExpanded}
                  title={
                    composerExpanded
                      ? t.commentReplyCollapseComposerBtn
                      : t.commentReplyExpandComposerBtn
                  }
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setComposerExpanded((prev) => !prev)}
                  className="box-border inline-flex items-center gap-1 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] px-2.5 !h-7 !min-h-[28px] !max-h-[28px] text-[11px] font-bold text-[var(--studio-text-secondary)] cursor-pointer">
                  {composerExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {composerExpanded
                      ? t.commentReplyCollapseComposerBtn
                      : t.commentReplyExpandComposerBtn}
                  </span>
                </Button>
              )}
            </div>
          </div>

          {composerExpanded && (
            <div className="space-y-2">
              <StudioTextarea
                rows={2}
                value={commentsInput}
                disabled={isGenerating}
                onChange={(event) => setCommentsInput(event.target.value)}
                onKeyDown={(event) => {
                  if ((event.ctrlKey || event.metaKey) && event.key === FB_VIA_UI.KEY_ENTER) {
                    event.preventDefault();
                    void handleGenerate();
                  }
                }}
                placeholder={t.commentReplyInputPlaceholder}
                className="w-full min-h-[68px] max-h-[96px] rounded-xl border border-[var(--studio-border)] bg-[var(--studio-input)] px-3.5 py-2 text-xs sm:text-[13px] text-[var(--studio-text)] placeholder:text-[var(--studio-text-muted)] leading-relaxed outline-none resize-none overflow-y-auto custom-scrollbar"
              />

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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
                        if (!disabledOpt) setTone(opt.key);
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
          )}
        </div>

        {errorMessage && (
          <div
            role={FB_VIA_UI.ROLE_ALERT}
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-400 break-words">
            {errorMessage}
          </div>
        )}
      </div>

      {/* Bottom Results Zone: ONLY the Suggested Replies list scrolls */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden px-4 sm:px-5 py-3.5">
        {isGenerating && items.length === 0 ? (
          <div className="min-h-[210px] flex-1 rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-6 flex flex-col items-center justify-center text-center gap-2.5">
            <LoadingIcon className="w-6 h-6 animate-spin text-[var(--studio-accent)]" />
            <p className="text-xs font-bold text-[var(--studio-text-secondary)]">
              {t.commentReplyGeneratingState}
            </p>
          </div>
        ) : items.length === 0 ? (
          <div className="min-h-[184px] flex-1 rounded-2xl border border-dashed border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-5 py-6 flex flex-col items-center justify-center text-center gap-2">
            <div className="w-10 h-10 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] text-[var(--studio-accent)] flex items-center justify-center shrink-0">
              <MessageSquareReply className="w-4 h-4" />
            </div>
            <p className="text-xs sm:text-[13px] font-extrabold text-[var(--studio-text)]">
              {t.commentReplyEmptyStateTitle}
            </p>
            <p className="text-xs text-[var(--studio-text-muted)] max-w-lg leading-relaxed">
              {t.commentReplyEmptyStateDesc}
            </p>
          </div>
        ) : (
          <div
            className={cn(
              "flex flex-col min-h-0 overflow-hidden",
              composerExpanded
                ? "h-[360px] sm:h-[396px] max-h-[46vh]"
                : "h-[490px] sm:h-[530px] max-h-[64vh]",
            )}>
            {/* Pinned Results Subheader with Progress & Collapse/Expand All */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 pb-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-extrabold text-[var(--studio-text)]">
                  {FB_VIA_UI.withCountToken(t.commentReplyResultsHeader, items.length)}
                </span>
                {copiedCardIndices.size > 0 && (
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
                  className="box-border inline-flex items-center gap-1 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-2.5 !h-7 !min-h-[28px] !max-h-[28px] text-[11px] font-bold text-[var(--studio-text-secondary)] cursor-pointer shrink-0">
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

            {/* Dedicated Scrollable Replies Container — ONLY this area scrolls */}
            <div
              data-testid="comment-reply-results-scroll"
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar pr-1 space-y-2.5">
              {items.map((item, commentIdx) => {
                const isCardCollapsed = collapsedCardIndices.has(commentIdx);
                const isCardAnswered = copiedCardIndices.has(commentIdx);
                return (
                  <div
                    key={`${commentIdx}-${item.fanComment.slice(0, 32)}`}
                    className={cn(
                      "rounded-2xl border bg-[var(--studio-surface-raised)] overflow-hidden",
                      isCardAnswered
                        ? "border-emerald-500/40"
                        : "border-[var(--studio-border)]",
                    )}>
                    {/* Collapsible Original Fan Comment Header */}
                    <div
                      onClick={() => toggleCardCollapse(commentIdx)}
                      className={cn(
                        "bg-[var(--studio-surface)] px-3.5 py-2.5 flex items-start justify-between gap-2.5 cursor-pointer select-none",
                        !isCardCollapsed && "border-b border-[var(--studio-border)]",
                      )}>
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <span className="mt-0.5 inline-flex h-5 min-w-[26px] items-center justify-center rounded-md border border-[var(--studio-border)] bg-[var(--studio-accent-soft)] px-1.5 font-mono text-[10.5px] font-black text-[var(--studio-accent)] shrink-0">
                          {`#${commentIdx + 1}`}
                        </span>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 text-[10.5px] font-extrabold uppercase tracking-wide text-[var(--studio-text-muted)]">
                              <MessageCircle className="w-3 h-3 text-[var(--studio-accent)] shrink-0" />
                              <span>{t.commentReplyFanCommentLabel}</span>
                            </span>
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] text-[10px] font-bold text-[var(--studio-text-secondary)]">
                              {FB_VIA_UI.withCountToken(
                                t.commentReplyOptionsCountBadge,
                                item.replies.length,
                              )}
                            </span>
                            {isCardAnswered && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-emerald-500/35 bg-emerald-500/12 text-[10px] font-extrabold text-emerald-500">
                                <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                                <span>{t.commentReplyAnsweredBadge}</span>
                              </span>
                            )}
                          </div>
                          <p
                            className={cn(
                              "text-xs sm:text-[13px] font-bold text-[var(--studio-text)] leading-snug break-words",
                              isCardCollapsed && "truncate",
                            )}
                            title={item.fanComment}>
                            {`“${item.fanComment}”`}
                          </p>
                        </div>
                      </div>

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
                        className="mt-0.5 box-border inline-flex !h-7 !w-7 !min-h-[28px] !max-h-[28px] !min-w-[28px] items-center justify-center rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] text-[var(--studio-text-secondary)] cursor-pointer shrink-0">
                        {isCardCollapsed ? (
                          <ChevronDown className={PS.ICON_3_5} />
                        ) : (
                          <ChevronUp className={PS.ICON_3_5} />
                        )}
                      </Button>
                    </div>

                    {/* Collapsible Suggested Replies Body with strictly Icon-Only Copy Buttons */}
                    {!isCardCollapsed && (
                      <div className="p-2.5 space-y-2">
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
          </div>
        )}
      </div>
    </Modal>
  );
}
