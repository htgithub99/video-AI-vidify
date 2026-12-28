import { readyPageCaption } from "../lib/pageCaption.js";
import { pageAudience } from "../lib/pageAudience.js";
import {
  readOpenCommentReplyModal,
  removeCommentReplyDraft,
  writeOpenCommentReplyModal,
} from "../lib/commentReplyDraftStorage.js";
import { actualLayout, layouts, layoutsEn, isTreatment, treatments, variantFor } from "../lib/photoLayouts.js";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeftRight, ArrowUpRight, BookOpen, Calendar, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clock, Copy, Eye, FileText, Film, Globe, Heart, Image as ImageIcon, LayoutGrid, Link2, MessageCircle, MessageSquareReply, RefreshCw, Share2, SlidersHorizontal, Sparkles, Trash2, Users, X } from "lucide-react";
import { ImagePreviewModal, type ImagePreviewState } from "../../../components/common/ImagePreviewModal.js";
import { LoadingIcon } from "../../../components/common/LoadingIcon.js";
import { StudioVideoPlayer } from "../../../components/common/StudioPlayer.js";
import { Button } from "../../../components/ui/Button.js";
import { Modal } from "../../../components/ui/Modal.js";
import { StudioInput, StudioTextarea } from "../../../components/ui/Studio.js";
import { CLIPBOARD_FEEDBACK } from "../../../constants/clipboardFeedback.js";
import { FB_POST_STYLES as PS, FB_VIA_PAGINATION, FB_VIA_ROUTES, FB_VIA_SCAN, FB_VIA_STYLES as S, FB_VIA_TEXTS, FB_VIA_UI, type FbViaTextSet } from "../../../constants/facebookVia.js";
import { useClipboardFeedback } from "../../../hooks/useClipboardFeedback.js";
import type { Lang } from "../../../lib/lang.js";
import { cn } from "../../../lib/utils.js";
import type { FacebookDeletePostsResult, FacebookFetchPostMetricsResult, FacebookPage, FacebookPageScheduleConfig, FacebookPaginatedPostsResult, FacebookPost, FacebookPostAsset, FacebookPostMetrics, FacebookPostPatch, FacebookPostStatus, FacebookPostSummaryOption, FacebookReorderPostResult, FacebookSyncOverdueResult } from "../../../types/facebookVia";
import { getErrorMessage } from "../../../utils/errorUtils.js";
import { facebookPostAssetUrl, requestFacebookViaApi } from "../services/facebookViaApi";
import {
  buildInitialPostsRoute,
  getCachedPaginatedPosts,
  invalidatePagePosts,
  resolveInstantPaginatedPosts,
  setCachedPaginatedPosts,
  updateCachedPagePostItem,
} from "../services/facebookPagePrefetch.js";
import { FacebookCollapsibleChips } from "./FacebookCollapsibleChips.js";
import { FacebookDatePopover } from "./FacebookDatePopover";
import { FacebookPaginationBar } from "./FacebookPaginationBar.js";
import { FacebookOldItemsCleanupModal, FacebookSelectedPostsDeleteModal, filterOldPostCandidates } from "./FacebookPostDeleteModals.js";
import { FacebookCommentReplyModal } from "./FacebookCommentReplyModal.js";
import { FacebookPostReorderModal } from "./FacebookPostReorderModal.js";
const hasPostWebArticle = (post: FacebookPost): boolean => Boolean(post.blogBody.trim() || post.blogAssets.length > 0 || post.blogTitle.trim() || post.blogSlug.trim() || post.blogUrl.trim());
const hasScannedPostMetrics = (metrics: FacebookPostMetrics): boolean =>
  Boolean(metrics.fetchedAt || metrics.reactions > 0 || metrics.comments > 0 || metrics.shares > 0);
const parseViewsDigits = (raw: string): number => {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return 0;
  const parsed = Number(digits.slice(0, 10));
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
};
const formatViewsInput = (raw: string | number | undefined): string => {
  const numeric =
    typeof raw === "number"
      ? Number.isFinite(raw) && raw > 0
        ? Math.round(raw)
        : 0
      : parseViewsDigits(String(raw || ""));
  return numeric > 0 ? numeric.toLocaleString(FB_VIA_UI.LOCALE_EN) : "";
};
const getLocalDateKey = (date = new Date()): string => FB_VIA_UI.dateKey(date.getFullYear(), date.getMonth() + 1, date.getDate());
const formatDateKeyLabel = (dateKey: string): string => {
  const parts = dateKey.split(FB_VIA_UI.HYPHEN).map(Number);
  if (parts.length !== 3 || !parts.every(Number.isFinite)) return dateKey;
  return FB_VIA_UI.displayOnlyDate(FB_VIA_UI.pad2(parts[2]), FB_VIA_UI.pad2(parts[1]), parts[0]);
};
const shiftDateKey = (baseKey: string, deltaDays: number): string => {
  const parts = baseKey.split(FB_VIA_UI.HYPHEN).map(Number);
  const base = parts.length === 3 && parts.every(Number.isFinite) ? new Date(parts[0], parts[1] - 1, parts[2]) : new Date();
  base.setDate(base.getDate() + deltaDays);
  return getLocalDateKey(base);
};
const parseDateSafe = (value: string | null): Date | null => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};
const toInputDateTime = (value: string | null): string => {
  const date = parseDateSafe(value);
  if (!date) return "";
  return FB_VIA_UI.dateTimeInput(date.getFullYear(), FB_VIA_UI.pad2(date.getMonth() + 1), FB_VIA_UI.pad2(date.getDate()), FB_VIA_UI.pad2(date.getHours()), FB_VIA_UI.pad2(date.getMinutes()));
};
const formatDisplayDate = (value: string | null): string => {
  const date = parseDateSafe(value);
  if (!date) return "";
  return FB_VIA_UI.displayDateTime(FB_VIA_UI.pad2(date.getHours()), FB_VIA_UI.pad2(date.getMinutes()), FB_VIA_UI.pad2(date.getDate()), FB_VIA_UI.pad2(date.getMonth() + 1), date.getFullYear());
};
const formatShortDate = (value: string | null): string => {
  const date = parseDateSafe(value);
  if (!date) return "";
  return FB_VIA_UI.shortDateTime(FB_VIA_UI.pad2(date.getHours()), FB_VIA_UI.pad2(date.getMinutes()), FB_VIA_UI.pad2(date.getDate()), FB_VIA_UI.pad2(date.getMonth() + 1));
};
export const formatFacebookCommentForCopy = (raw: string): string => {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  return trimmed
    .replace(/(read\s+(?:more|the\s+full\s+story)\s*:?)[ \t]+(\S+)/gi, (_, prefix: string, url: string) => FB_VIA_UI.twoLineComment(prefix.trim(), url.trim()))
    .replace(/(https?:\/\/\S+)[ \t]+(read\s+(?:more|the\s+full\s+story)\s*:?)/gi, (_, url: string, suffix: string) => FB_VIA_UI.twoLineComment(url.trim(), suffix.trim()));
};
const resolveFirstHttpUrl = (rawUrl: string): string => {
  const firstToken = rawUrl
    .split(/[|\s]+/)
    .map((part) => part.trim())
    .find(Boolean);
  if (!firstToken) return "";
  const candidate = /^https?:\/\//i.test(firstToken) ? firstToken : /^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(firstToken) ? `https://${firstToken}` : "";
  if (!candidate) return "";
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : "";
  } catch {
    return "";
  }
};
const isLinkPlaceholderToken = (token: string): boolean => /^(\{\{?BLOG_URL\}?\}|\[LINK_BLOG[^\]]*\]|<LINK_BLOG[^>]*>)$/i.test(token.trim());
export interface SplitPostCommentAndLink {
  seedComment: string;
  linkPrefix: string;
  linkUrl: string;
  openableLinkUrl: string;
  copyableLinkBlock: string;
  copyableFullComment: string;
  isLinkPending: boolean;
}
export const splitFacebookPostCommentAndLink = (rawComment: string, rawBlogUrl: string, hasWebArticle: boolean): SplitPostCommentAndLink => {
  const formatted = formatFacebookCommentForCopy(rawComment);
  const rawLines = formatted
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const seedLines: string[] = [];
  let commentUrl = "";
  let sawPlaceholder = false;
  for (const line of rawLines) {
    if (/^read\s+(?:more|the\s+full\s+story)\s*:?$/i.test(line)) {
      continue;
    }
    if (isLinkPlaceholderToken(line)) {
      sawPlaceholder = true;
      continue;
    }
    if (/^https?:\/\/\S+$/i.test(line)) {
      if (!commentUrl) commentUrl = line;
      continue;
    }
    const inlineReadMore = /^(read\s+(?:more|the\s+full\s+story)\s*:?)\s*(\S+)$/i.exec(line);
    if (inlineReadMore) {
      const targetToken = inlineReadMore[2].trim();
      if (isLinkPlaceholderToken(targetToken)) sawPlaceholder = true;
      else if (/^https?:\/\/\S+$/i.test(targetToken) && !commentUrl) commentUrl = targetToken;
      continue;
    }
    seedLines.push(line);
  }
  const explicitUrl = resolveFirstHttpUrl(rawBlogUrl);
  const parsedCommentHttpUrl = commentUrl ? resolveFirstHttpUrl(commentUrl) : "";
  const effectiveUrl = explicitUrl || parsedCommentHttpUrl;
  const linkPrefix = "";
  const seedComment = seedLines.join("\n").trim();
  const copyableLinkBlock = effectiveUrl;
  const copyableFullComment = [seedComment, copyableLinkBlock].filter(Boolean).join("\n\n");
  const isLinkPending = !effectiveUrl && (hasWebArticle || sawPlaceholder);
  return {
    seedComment,
    linkPrefix,
    linkUrl: effectiveUrl,
    openableLinkUrl: effectiveUrl,
    copyableLinkBlock,
    copyableFullComment,
    isLinkPending,
  };
};
const resolvePrimaryAsset = (post: FacebookPost): FacebookPostAsset | null => post.assets.find((asset) => asset.kind === FB_VIA_SCAN.KIND_VIDEO) || post.assets.find((asset) => asset.kind === FB_VIA_SCAN.KIND_POST) || post.assets.find((asset) => asset.kind === FB_VIA_SCAN.KIND_COVER) || post.assets[0] || null;
const resolveImageAsset = (post: FacebookPost, activeAsset: FacebookPostAsset | null): FacebookPostAsset | null => {
  if (activeAsset && activeAsset.mediaType === FB_VIA_SCAN.MEDIA_IMAGE) return activeAsset;
  return post.assets.find((asset) => asset.mediaType === FB_VIA_SCAN.MEDIA_IMAGE && asset.kind === FB_VIA_SCAN.KIND_POST) || post.assets.find((asset) => asset.mediaType === FB_VIA_SCAN.MEDIA_IMAGE) || null;
};
const convertBlobToPng = async (blob: Blob): Promise<Blob> => {
  if (blob.type === FB_VIA_UI.MIME_PNG) return blob;
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement(FB_VIA_UI.CANVAS_TAG);
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext(FB_VIA_UI.CTX_2D);
    if (!context) throw new Error();
    context.drawImage(bitmap, 0, 0);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((output) => (output ? resolve(output) : reject(new Error())), FB_VIA_UI.MIME_PNG);
    });
  } finally {
    bitmap.close();
  }
};
const PostCard = ({
  post,
  t,
  currentLang,
  pageName,
  avatarUrl,
  isChecked,
  deleting,
  reordering,
  onToggleCheck,
  onOpenReorder,
  onOpenReplyModal,
  onOpenInWebTab,
  onDeleteSingle,
  onUpdated,
  onPreviewImage,
}: {
  post: FacebookPost;
  t: FbViaTextSet;
  currentLang: Lang;
  pageName: string;
  avatarUrl: string;
  isChecked: boolean;
  deleting: boolean;
  reordering: boolean;
  onToggleCheck: (folderName: string) => void;
  onOpenReorder: (post: FacebookPost) => void;
  onOpenReplyModal: (post: FacebookPost) => void;
  onOpenInWebTab?: (post: FacebookPost) => void;
  onDeleteSingle: (post: FacebookPost) => void;
  onUpdated: (updated: FacebookPost) => void;
  onPreviewImage: (url: string, galleryUrls?: readonly string[]) => void;
}) => {
  const [status, setStatus] = useState<FacebookPostStatus>(post.status);
  const [scheduledAt, setScheduledAt] = useState(() => toInputDateTime(post.scheduledAt));
  const [postedAt, setPostedAt] = useState(() => toInputDateTime(post.postedAt));
  const [postUrl, setPostUrl] = useState(post.postUrl);
  const [views, setViews] = useState(() => formatViewsInput(post.metrics.views));
  const [notes, setNotes] = useState(post.notes);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [fetchingMetrics, setFetchingMetrics] = useState(false);
  const [imageCopied, setImageCopied] = useState(false);
  const [manage, setManage] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const [selectedFile, setSelectedFile] = useState<string>(() => resolvePrimaryAsset(post)?.fileName || "");
  const captionRef = useRef<HTMLParagraphElement | null>(null);
  const copyingImageRef = useRef(false);
  const { copiedKey, copyText } = useClipboardFeedback({ duration: CLIPBOARD_FEEDBACK.SHORT_DURATION_MS });
  const imageTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    setStatus(post.status);
    setScheduledAt(toInputDateTime(post.scheduledAt));
    setPostedAt(toInputDateTime(post.postedAt));
    setPostUrl(post.postUrl);
    setNotes(post.notes);
    setViews(formatViewsInput(post.metrics.views));
  }, [post.status, post.scheduledAt, post.postedAt, post.postUrl, post.notes, post.metrics.views]);
  useEffect(() => {
    setSelectedFile((current) => (current && post.assets.some((asset) => asset.fileName === current) ? current : resolvePrimaryAsset(post)?.fileName || ""));
  }, [post]);
  useEffect(() => () => clearTimeout(imageTimer.current), []);
  const isPosted = status === FB_VIA_UI.STATUS_POSTED;
  const captionForPage = readyPageCaption(post.caption);
  const previewCaption = isPosted ? post.caption : captionForPage;
  useLayoutEffect(() => {
    const node = captionRef.current;
    if (!node || expanded) return;
    const measure = () => {
      if (captionRef.current && !expanded) {
        setIsOverflowing(captionRef.current.scrollHeight > captionRef.current.clientHeight + 2);
      }
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [previewCaption, expanded]);
  const copy = (text: string, key: string) => {
    if (!text.trim()) return;
    void copyText(text, key, t.copied);
  };
  const activeAsset = post.assets.find((asset) => asset.fileName === selectedFile) || resolvePrimaryAsset(post);
  const copyableImage = resolveImageAsset(post, activeAsset);
  const isVideoPost = post.contentKind === FB_VIA_SCAN.CONTENT_VIDEO || activeAsset?.mediaType === FB_VIA_SCAN.MEDIA_VIDEO;
  const hasWebArticle = useMemo(() => hasPostWebArticle(post), [post]);
  const parsedCommentAndLink = useMemo(() => splitFacebookPostCommentAndLink(post.comment, post.blogUrl, hasWebArticle), [post.comment, post.blogUrl, hasWebArticle]);
  const scheduledIso = scheduledAt ? new Date(scheduledAt).toISOString() : post.scheduledAt;
  const postedIso = postedAt ? new Date(postedAt).toISOString() : post.postedAt;
  const scheduledText = formatDisplayDate(scheduledIso);
  const postedText = formatDisplayDate(postedIso);
  const hasDualDates = Boolean(isPosted && scheduledText && postedText);
  const scheduledDisplay = hasDualDates ? formatShortDate(scheduledIso) : scheduledText;
  const postedDisplay = hasDualDates ? formatShortDate(postedIso) : postedText;
  const canExpand = expanded || isOverflowing;
  const persistPatch = async (patch: FacebookPostPatch, showSavingState = true, customToastMessage?: string) => {
    if (savingRef.current) return;
    savingRef.current = true;
    if (showSavingState) setSaving(true);
    try {
      const updated = await requestFacebookViaApi<FacebookPost>(FB_VIA_ROUTES.postItem(post.viaId, post.id), FB_VIA_ROUTES.METHOD_PUT, patch);
      updateCachedPagePostItem(updated);
      setStatus(updated.status);
      setScheduledAt(toInputDateTime(updated.scheduledAt));
      setPostedAt(toInputDateTime(updated.postedAt));
      setPostUrl(updated.postUrl);
      setNotes(updated.notes);
      setViews(formatViewsInput(updated.metrics.views));
      onUpdated(updated);
      toast.success(customToastMessage || t.statusSaved);
    } catch (error) {
      setStatus(post.status);
      setScheduledAt(toInputDateTime(post.scheduledAt));
      setPostedAt(toInputDateTime(post.postedAt));
      setPostUrl(post.postUrl);
      setNotes(post.notes);
      setViews(formatViewsInput(post.metrics.views));
      toast.error(getErrorMessage(error, t.loadError));
    } finally {
      savingRef.current = false;
      if (showSavingState) setSaving(false);
    }
  };
  const handleToggleStatus = (targetStatus: "draft" | "posted") => {
    if (savingRef.current || saving || status === targetStatus) return;
    const enteredPostedIso = postedAt.trim() ? parseDateSafe(postedAt)?.toISOString() ?? null : null;
    const currentScheduledIso = scheduledAt ? parseDateSafe(scheduledAt)?.toISOString() ?? post.scheduledAt : null;
    const resolvedPostedIso = targetStatus === FB_VIA_UI.STATUS_POSTED ? enteredPostedIso || currentScheduledIso || new Date().toISOString() : null;
    const patchPayload: FacebookPostPatch =
      targetStatus === FB_VIA_UI.STATUS_POSTED && manage
        ? { status: targetStatus, scheduledAt: currentScheduledIso, postedAt: resolvedPostedIso, postUrl, notes }
        : { status: targetStatus, postedAt: resolvedPostedIso };
    if (targetStatus === FB_VIA_UI.STATUS_POSTED) {
      setImageCopied(false);
    }
    setStatus(targetStatus);
    setPostedAt(toInputDateTime(resolvedPostedIso));
    void persistPatch(patchPayload, false);
  };
  const savedViews = post.metrics.views && post.metrics.views > 0 ? post.metrics.views : 0;
  const enteredViews = parseViewsDigits(views);
  const viewsChanged = enteredViews !== savedViews;
  const urlChanged = postUrl.trim() !== post.postUrl.trim();
  const handleSaveViewsOnly = () => {
    if (!isPosted || !viewsChanged) return;
    void persistPatch({ metrics: { views: enteredViews } }, true, t.postViewsSavedToast);
  };
  const handleSaveDetails = () => {
    if (isPosted) {
      const toastMsg = viewsChanged && !urlChanged ? t.postViewsSavedToast : t.statusSaved;
      void persistPatch(
        {
          postUrl: postUrl.trim(),
          ...(viewsChanged ? { metrics: { views: enteredViews } } : {}),
        },
        true,
        toastMsg,
      );
      return;
    }
    void persistPatch({
      status,
      scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
      postedAt: postedAt ? new Date(postedAt).toISOString() : null,
      postUrl: postUrl.trim(),
      notes,
    });
  };
  const handleFetchMetrics = async () => {
    if (fetchingMetrics || saving) return;
    if (!postUrl.trim()) {
      toast.error(t.strategyPostUrlPlaceholder);
      return;
    }
    setFetchingMetrics(true);
    try {
      const result = await requestFacebookViaApi<FacebookFetchPostMetricsResult>(FB_VIA_ROUTES.postFetchMetrics(post.viaId, post.id), FB_VIA_ROUTES.METHOD_POST, { postUrl: postUrl.trim() });
      setPostUrl(result.post.postUrl);
      onUpdated(result.post);
      toast.success(
        result.source === FB_VIA_UI.METRICS_SOURCE_GRAPH_API
          ? t.fetchMetricsSuccessGraph
          : result.source === FB_VIA_UI.METRICS_SOURCE_SCANNER_CHROME
            ? t.fetchMetricsSuccessCdp
            : t.fetchMetricsSuccessPublic,
      );
      if (result.warning) toast.message(result.warning);
    } catch (error) {
      toast.error(getErrorMessage(error, t.loadError));
    } finally {
      setFetchingMetrics(false);
    }
  };
  const handleCopyImage = async () => {
    if (!copyableImage || copyingImageRef.current) return;
    copyingImageRef.current = true;
    try {
      const url = facebookPostAssetUrl(post.viaId, post.pageFolder, post.folderName, copyableImage.fileName, FB_VIA_SCAN.SCOPE_POST, String(copyableImage.sizeBytes));
      const response = await fetch(url);
      if (!response.ok) throw new Error(t.imageCopyError);
      const blob = await response.blob();
      const pngBlob = await convertBlobToPng(blob);
      await navigator.clipboard.write([new ClipboardItem({ [FB_VIA_UI.MIME_PNG]: pngBlob })]);
      setImageCopied(true);
      clearTimeout(imageTimer.current);
      imageTimer.current = setTimeout(() => setImageCopied(false), CLIPBOARD_FEEDBACK.SHORT_DURATION_MS);
      toast.success(t.imageCopied);
    } catch (error) {
      toast.error(getErrorMessage(error, t.imageCopyError));
    } finally {
      copyingImageRef.current = false;
    }
  };
  const layout = actualLayout(post) ?? post.aiLayoutSuggestion;
  const layoutDict = currentLang === FB_VIA_UI.LANG_EN ? layoutsEn : layouts;
  const variant = layout && variantFor(layout, post.layoutVariant);
  const english = currentLang === FB_VIA_UI.LANG_EN;
  const extra = [variant === "RIGHT" ? (english ? "Right" : "Phải") : variant === "BOTTOM" ? (english ? "Bottom" : "Dưới") : "", isTreatment(post.imageStyle) && !["L11","L12","L16"].includes(layout ?? "") ? treatments[post.imageStyle][english ? 1 : 0] : ""].filter(Boolean);
  const layoutLabel = layout ? (post.aiLayoutSuggestion ? t.layoutAiSuggestedPrefix : "") + layout + " · " + [layoutDict[layout][0], ...extra].join(" · ") : t.layoutNoneLabel;
  const mediaBadgeText = !post.assets.length && !isVideoPost ? t.textOnlyPost : isVideoPost
    ? t.mediaVideo
    : post.assets.length > 1
      ? FB_VIA_UI.withCountToken(t.mediaAlbumCount, post.assets.length)
      : t.mediaPhoto;
  const originBadgeText =
    post.isAiImage === true
      ? post.imageSourceMode === "REAL_HD"
        ? t.postOriginEnhancedBadge
        : t.postOriginAiBadge
      : t.postOriginRealBadge;
  const originBadgeTitle =
    post.isAiImage === true
      ? post.imageSourceMode === "REAL_HD"
        ? t.postOriginEnhancedBadge
        : `${t.postOriginAiBadge} · ${t.postOriginAiHint}`
      : `${t.postOriginRealBadge} · ${t.postOriginRealHint}`;
  const blogBadgeClass = post.blogStatus === FB_VIA_SCAN.BLOG_UPLOADED ? PS.BLOG_BADGE_UPLOADED : post.blogStatus === FB_VIA_SCAN.BLOG_NOT_UPLOADED ? PS.BLOG_BADGE_NOT_UPLOADED : PS.BLOG_BADGE_UNKNOWN;
  const blogBadgeText = post.blogStatus === FB_VIA_SCAN.BLOG_UPLOADED ? t.blogUploadedLabel : post.blogStatus === FB_VIA_SCAN.BLOG_NOT_UPLOADED ? t.blogNotUploadedLabel : t.blogUnknownLabel;
  const blogBadgeTitle = [blogBadgeText, post.blogNote || post.blogUrl].filter(Boolean).join(" · ");
  const captionKey = FB_VIA_UI.captionCopyKey(post.id);
  const commentKey = FB_VIA_UI.commentCopyKey(post.id);
  const seedCommentOnlyKey = `${commentKey}-seed`;
  const linkCopyKey = FB_VIA_UI.linkCopyKey(post.id);
  const activeAssetUrl = activeAsset ? facebookPostAssetUrl(post.viaId, post.pageFolder, post.folderName, activeAsset.fileName, FB_VIA_SCAN.SCOPE_POST, String(activeAsset.sizeBytes)) : "";
  const isActiveImage = Boolean(activeAsset && activeAsset.mediaType !== FB_VIA_SCAN.MEDIA_VIDEO);
  const postImageUrls = useMemo(
    () => post.assets.filter((asset) => asset.mediaType !== FB_VIA_SCAN.MEDIA_VIDEO).map((asset) => facebookPostAssetUrl(post.viaId, post.pageFolder, post.folderName, asset.fileName, FB_VIA_SCAN.SCOPE_POST, String(asset.sizeBytes))),
    [post.assets, post.viaId, post.pageFolder, post.folderName],
  );
  const displayPostTitle = FB_VIA_UI.postDisplayTitle(t.postUnitPrefix, post.order, post.folderName);
  const openableLivePostUrl = useMemo(() => resolveFirstHttpUrl(postUrl), [postUrl]);
  const hasSavedPostLink = Boolean(post.postUrl.trim());
  const saveDetailsBtnLabel = saving
    ? t.working
    : isPosted
      ? viewsChanged && urlChanged
        ? t.savePostLinkAndViewsBtn
        : viewsChanged
          ? t.savePostViewsBtn
          : hasSavedPostLink
            ? t.updatePostLinkBtn
            : t.savePostLinkBtn
      : t.saveStatus;
  const hasMetrics = hasScannedPostMetrics(post.metrics);
  const hasSavedViews = savedViews > 0;
  const activeViewsForRate = enteredViews > 0 ? enteredViews : savedViews;
  const totalInteractions = post.metrics.reactions + post.metrics.comments + post.metrics.shares;
  const liveEngagementText =
    activeViewsForRate > 0 && totalInteractions > 0
      ? FB_VIA_UI.withViewsRateTokens(
          t.postViewsEngagementRate,
          ((totalInteractions * 100) / activeViewsForRate).toFixed(1),
          totalInteractions.toLocaleString(FB_VIA_UI.LOCALE_EN),
          activeViewsForRate.toLocaleString(FB_VIA_UI.LOCALE_EN),
        )
      : "";
  return (
    <div className={cn(PS.CARD_BASE, isPosted ? PS.CARD_POSTED : PS.CARD_UNPOSTED, isChecked && PS.CARD_CHECKED_RING)}>
      <div className={PS.CARD_TOP}>
        <Button
          variant={FB_VIA_UI.UNSTYLED}
          type={FB_VIA_UI.TYPE_BUTTON}
          role={FB_VIA_UI.ROLE_CHECKBOX}
          aria-checked={isChecked}
          aria-label={t.selectPostAria}
          title={t.selectPostAria}
          disabled={deleting}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onToggleCheck(post.folderName)}
          className={cn(PS.POST_CHECKBOX_BTN, isChecked ? S.VIA_CHECKBOX_ON : S.VIA_CHECKBOX_OFF, isPosted && !isChecked && PS.POSTED_INTERACTIVE)}>
          {isChecked ? <Check className={S.ICON_3} /> : null}
        </Button>
        <div className={PS.CARD_IDENTITY}>
          <div className={cn(PS.AVATAR_BOX, avatarUrl && PS.ZOOMABLE, isPosted && (avatarUrl ? PS.POSTED_INTERACTIVE : PS.POSTED_MUTED))} title={avatarUrl ? t.zoomImage : undefined} onClick={avatarUrl ? () => onPreviewImage(avatarUrl) : undefined}>
            {avatarUrl ? (
              <img src={avatarUrl} alt="" className={PS.AVATAR_IMG} loading={FB_VIA_UI.LAZY} />
            ) : (
              <div className={PS.AVATAR_FALLBACK}>
                <Users className={PS.ICON_5_SLATE} />
              </div>
            )}
          </div>
          <div className={PS.IDENTITY_TEXT}>
            <div className={PS.IDENTITY_TITLE_ROW}>
              <p className={cn(isPosted ? PS.POST_TITLE_POSTED : PS.POST_TITLE_UNPOSTED, isPosted && PS.POSTED_MUTED)} title={displayPostTitle}>
                {displayPostTitle}
              </p>
              <Button
                variant={FB_VIA_UI.UNSTYLED}
                type={FB_VIA_UI.TYPE_BUTTON}
                disabled={isPosted || deleting || reordering}
                title={isPosted ? t.reorderLockedPostedTitle : t.reorderBtnTitle}
                aria-label={t.reorderBtnTitle}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => !isPosted && onOpenReorder(post)}
                className={PS.REORDER_INLINE_BTN}>
                <ArrowLeftRight className={PS.ICON_3_5} />
              </Button>
            </div>
            <p className={cn(PS.PAGE_SUBTITLE, isPosted && PS.POSTED_MUTED)}>
              <Globe className={PS.ICON_3} />
              <span>{pageName}</span>
            </p>
          </div>
        </div>
        <div className={cn(PS.TOGGLE_GROUP, isPosted ? PS.TOGGLE_GROUP_POSTED : PS.TOGGLE_GROUP_UNPOSTED)} role={FB_VIA_UI.ROLE_STATUS} aria-label={t.status}>
          <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.statusUnposted} aria-pressed={!isPosted} onMouseDown={(event) => event.preventDefault()} onClick={() => handleToggleStatus(FB_VIA_UI.STATUS_DRAFT)} className={cn(PS.TOGGLE_OPTION_BASE, !isPosted ? PS.TOGGLE_DRAFT_ACTIVE : PS.TOGGLE_DRAFT_IDLE)}>
            <Clock className={PS.ICON_3_5} />
            <span>{t.statusUnposted}</span>
          </Button>
          <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.statusPosted} aria-pressed={isPosted} onMouseDown={(event) => event.preventDefault()} onClick={() => handleToggleStatus(FB_VIA_UI.STATUS_POSTED)} className={cn(PS.TOGGLE_OPTION_BASE, isPosted ? PS.TOGGLE_POSTED_ACTIVE : PS.TOGGLE_POSTED_IDLE)}>
            <CheckCircle2 className={PS.ICON_3_5} />
            <span>{t.statusPosted}</span>
          </Button>
        </div>
      </div>
      <div className={PS.CARD_BODY}>
        <div className={PS.BADGES_BAR}>
          <div className={cn(PS.BADGES_LEFT, isPosted && PS.POSTED_MUTED)}>
            <span className={cn(isVideoPost ? PS.MEDIA_BADGE_VIDEO : PS.MEDIA_BADGE_PHOTO, PS.CARD_TAG_MEDIA)} title={mediaBadgeText}>
              {isVideoPost ? <Film className={PS.ICON_3_5} /> : <ImageIcon className={PS.ICON_3_5} />}
              <span className={PS.CARD_TAG_TEXT}>{mediaBadgeText}</span>
            </span>
            {!isVideoPost && post.assets.length > 0 && (
              <span
                className={cn(
                  post.isAiImage === true ? PS.ORIGIN_BADGE_AI : PS.ORIGIN_BADGE_REAL,
                  post.isAiImage === true && post.imageSourceMode === "REAL_HD" ? PS.CARD_TAG_ORIGIN_LONG : PS.CARD_TAG_ORIGIN_SHORT,
                )}
                title={originBadgeTitle}>
                {post.isAiImage === true ? <Sparkles className={PS.ICON_3_FUCHSIA} /> : <ImageIcon className={PS.ICON_3_EMERALD} />}
                <span className={PS.CARD_TAG_TEXT}>{originBadgeText}</span>
              </span>
            )}
            <span className={cn(blogBadgeClass, PS.CARD_TAG_BLOG)} title={blogBadgeTitle}>
              {post.blogStatus === FB_VIA_SCAN.BLOG_UPLOADED ? <CheckCircle2 className={PS.ICON_3_5} /> : <Globe className={PS.ICON_3_5} />}
              <span className={PS.CARD_TAG_TEXT}>{blogBadgeText}</span>
            </span>
            {!isVideoPost && (
              <span className={cn(PS.BLOG_BADGE_UNKNOWN, PS.CARD_TAG_LAYOUT)} title={layoutLabel}>
                <LayoutGrid className={PS.ICON_3_5} />
                <span className={PS.CARD_TAG_TEXT}>{layoutLabel}</span>
              </span>
            )}
          </div>
          <div className={PS.BADGES_RIGHT_ACTIONS}>
            {hasWebArticle && onOpenInWebTab && (
              <Button
                variant={FB_VIA_UI.UNSTYLED}
                type={FB_VIA_UI.TYPE_BUTTON}
                title={t.openInWebTabTitle}
                aria-label={t.openInWebTabTitle}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onOpenInWebTab(post)}
                className={cn(PS.JUMP_WEB_ICON_BTN, isPosted && PS.POSTED_INTERACTIVE)}>
                <BookOpen className={PS.ICON_3_5} />
              </Button>
            )}
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              title={t.commentReplyOpenTitle}
              aria-label={t.commentReplyOpenTitle}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onOpenReplyModal(post)}
              className={cn(PS.CARD_HEADER_ICON_BTN, isPosted && PS.POSTED_INTERACTIVE)}>
              <MessageSquareReply className={PS.ICON_3_5} />
            </Button>
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              aria-pressed={manage}
              title={isPosted ? t.viewScheduleReadOnly : t.editSchedule}
              aria-label={isPosted ? t.viewScheduleReadOnly : t.editSchedule}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => setManage((value) => !value)}
              className={cn(PS.CARD_HEADER_ICON_BTN, manage && S.BTN_ACTIVE, isPosted && !manage && PS.POSTED_INTERACTIVE)}>
              <SlidersHorizontal className={PS.ICON_3_5} />
            </Button>
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              title={t.deletePostSingleTitle}
              aria-label={t.deletePostSingleTitle}
              disabled={deleting}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onDeleteSingle(post)}
              className={cn(PS.CARD_HEADER_DELETE_ICON_BTN, isPosted && PS.POSTED_INTERACTIVE)}>
              <Trash2 className={PS.ICON_3_5} />
            </Button>
          </div>
        </div>
        <div className={cn(PS.SCHEDULE_BAR, isPosted && PS.POSTED_MUTED)}>
          {scheduledText && (
            <span className={PS.SCHEDULE_ITEM} title={scheduledText}>
              <Calendar className={PS.ICON_3_PURPLE} />
              <span className={PS.SCHEDULE_LABEL}>{FB_VIA_UI.withColon(hasDualDates ? t.scheduledShort : t.scheduledAt)}</span>
              <span className={PS.SCHEDULE_VALUE}>{scheduledDisplay}</span>
            </span>
          )}
          {isPosted && postedText && (
            <span className={PS.SCHEDULE_ITEM} title={postedText}>
              <CheckCircle2 className={PS.ICON_3_EMERALD} />
              <span className={PS.SCHEDULE_LABEL}>{FB_VIA_UI.withColon(hasDualDates ? t.postedShort : t.postedAt)}</span>
              <span className={PS.SCHEDULE_VALUE_POSTED}>{postedDisplay}</span>
            </span>
          )}
        </div>
        <div className={expanded ? PS.CAPTION_BOX_EXPANDED : PS.CAPTION_BOX_COLLAPSED}>
          <div className={expanded ? PS.CAPTION_TOP_ROW : PS.CAPTION_TOP_ROW_COLLAPSED}>
            <p
              ref={captionRef}
              className={cn(
                PS.CAPTION_TEXT_FLEX,
                isPosted ? cn(PS.CAPTION_TEXT_POSTED, !expanded && PS.POSTED_MUTED) : PS.CAPTION_TEXT_UNPOSTED,
                !expanded && PS.CAPTION_CLAMP,
              )}>
              {previewCaption || FB_VIA_UI.DASH}
            </p>
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              title={t.copyCaption}
              aria-label={t.copyCaption}
              disabled={!captionForPage}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => copy(captionForPage, captionKey)}
              className={cn(PS.INLINE_ROW_ICON_BTN, isPosted && Boolean(captionForPage) && PS.POSTED_INTERACTIVE, copiedKey === captionKey && S.BTN_ACTIVE)}>
              {copiedKey === captionKey ? <CheckCircle2 className={PS.ICON_3_5_COPIED} /> : <Copy className={PS.ICON_3_5} />}
            </Button>
          </div>
          <div className={PS.CAPTION_MORE_ROW}>
            <div className="inline-flex items-center h-6 shrink-0">
              {previewCaption && canExpand && (
                <Button
                  variant={FB_VIA_UI.UNSTYLED}
                  type={FB_VIA_UI.TYPE_BUTTON}
                  aria-expanded={expanded}
                  title={expanded ? t.seeLess : t.seeMore}
                  className={cn(PS.SEE_MORE_BTN, isPosted && PS.POSTED_INTERACTIVE)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setExpanded((value) => !value)}>
                  <span className={S.TRUNCATE}>{expanded ? t.seeLess : t.seeMore}</span>
                  {expanded ? <ChevronUp className={PS.ICON_3_5} /> : <ChevronDown className={PS.ICON_3_5} />}
                </Button>
              )}
            </div>
            {(hasMetrics || hasSavedViews || openableLivePostUrl) && (
              <div className={PS.CARD_METRICS_LINE}>
                {hasSavedViews && (
                  <span
                    className={cn(PS.CARD_METRIC_VIEWS, isPosted && PS.POSTED_MUTED)}
                    title={FB_VIA_UI.specChip(t.postViews, savedViews.toLocaleString(FB_VIA_UI.LOCALE_EN))}>
                    <Eye className={PS.ICON_3} />
                    <span>{savedViews.toLocaleString(FB_VIA_UI.LOCALE_EN)}</span>
                  </span>
                )}
                {hasMetrics && (
                  <>
                    <span className={cn(PS.CARD_METRIC_LIKE, isPosted && PS.POSTED_MUTED)} title={FB_VIA_UI.specChip(t.metricReactions, post.metrics.reactions.toLocaleString(FB_VIA_UI.LOCALE_EN))}>
                      <Heart className={PS.ICON_3} />
                      <span>{post.metrics.reactions.toLocaleString(FB_VIA_UI.LOCALE_EN)}</span>
                    </span>
                    <span className={cn(PS.CARD_METRIC_CMT, isPosted && PS.POSTED_MUTED)} title={FB_VIA_UI.specChip(t.metricComments, post.metrics.comments.toLocaleString(FB_VIA_UI.LOCALE_EN))}>
                      <MessageCircle className={PS.ICON_3} />
                      <span>{post.metrics.comments.toLocaleString(FB_VIA_UI.LOCALE_EN)}</span>
                    </span>
                    <span className={cn(PS.CARD_METRIC_SHARE, isPosted && PS.POSTED_MUTED)} title={FB_VIA_UI.specChip(t.metricShares, post.metrics.shares.toLocaleString(FB_VIA_UI.LOCALE_EN))}>
                      <Share2 className={PS.ICON_3} />
                      <span>{post.metrics.shares.toLocaleString(FB_VIA_UI.LOCALE_EN)}</span>
                    </span>
                  </>
                )}
                {openableLivePostUrl && (
                  <Button
                    variant={FB_VIA_UI.UNSTYLED}
                    type={FB_VIA_UI.TYPE_BUTTON}
                    title={t.openLiveFbPostTitle}
                    aria-label={t.openLiveFbPostTitle}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => window.open(openableLivePostUrl, FB_VIA_UI.TARGET_BLANK, FB_VIA_UI.REL_NOOPENER)}
                    className={cn(PS.CARD_METRIC_ICON_BTN, isPosted && PS.POSTED_INTERACTIVE)}>
                    <ArrowUpRight className={PS.ICON_3} />
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
        <div className={PS.MEDIA_WRAP}>
          <div className={PS.MEDIA_STAGE}>
            {activeAsset ? (
              <div
                className={cn(PS.MEDIA_FRAME, isActiveImage && PS.ZOOMABLE, isPosted && (isActiveImage ? PS.POSTED_MEDIA_INTERACTIVE : cn(PS.POSTED_MUTED, PS.MEDIA_FRAME_POSTED)))}
                title={isActiveImage ? t.zoomImage : isPosted ? t.postedActionLocked : undefined}
                onClick={isActiveImage ? () => onPreviewImage(activeAssetUrl, postImageUrls) : undefined}>
                {activeAsset.mediaType === FB_VIA_SCAN.MEDIA_VIDEO ? <StudioVideoPlayer src={activeAssetUrl} fit={FB_VIA_UI.FIT_CONTAIN} className={cn(PS.MEDIA_VIDEO_PLAYER, isPosted && PS.MEDIA_VIDEO_LOCKED)} /> : <img src={activeAssetUrl} alt={activeAsset.fileName} className={cn(PS.MEDIA_IMG, PS.ZOOMABLE)} loading={FB_VIA_UI.LAZY} />}
              </div>
            ) : (
              <div className={cn(PS.MEDIA_FRAME, isPosted && cn(PS.POSTED_MUTED, PS.MEDIA_FRAME_POSTED))} title={t.defaultImageAlt}>
                <img src={FB_VIA_UI.DEFAULT_PLACEHOLDER_IMAGE} alt={t.defaultImageAlt} className={PS.MEDIA_DEFAULT_IMG} loading={FB_VIA_UI.LAZY} />
              </div>
            )}
            {(Boolean(copyableImage) || !activeAsset) && (
              <Button
                variant={FB_VIA_UI.UNSTYLED}
                type={FB_VIA_UI.TYPE_BUTTON}
                title={!copyableImage ? t.noImageToCopy : t.copyImage}
                aria-label={t.copyImage}
                disabled={!copyableImage}
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => {
                  event.stopPropagation();
                  if (copyableImage) void handleCopyImage();
                }}
                className={cn(
                  PS.MEDIA_FLOAT_ICON_BTN,
                  !copyableImage ? PS.POSTED_MUTED : isPosted && PS.POSTED_INTERACTIVE,
                  imageCopied && Boolean(copyableImage) && S.BTN_ACTIVE,
                )}>
                {imageCopied && Boolean(copyableImage) ? <CheckCircle2 className={PS.ICON_3_5_COPIED} /> : <Copy className={PS.ICON_3_5} />}
              </Button>
            )}
            {activeAsset && post.assets.length > 1 && (
              <div className={activeAsset.mediaType === FB_VIA_SCAN.MEDIA_VIDEO ? PS.MEDIA_FLOAT_THUMBS_TOP : PS.MEDIA_FLOAT_THUMBS} onClick={(event) => event.stopPropagation()}>
                {post.assets.map((asset) => {
                  const selected = activeAsset.fileName === asset.fileName;
                  const thumbUrl = facebookPostAssetUrl(post.viaId, post.pageFolder, post.folderName, asset.fileName, FB_VIA_SCAN.SCOPE_POST, String(asset.sizeBytes));
                  const isThumbImage = asset.mediaType !== FB_VIA_SCAN.MEDIA_VIDEO;
                  return (
                    <Button
                      key={asset.fileName}
                      variant={FB_VIA_UI.UNSTYLED}
                      type={FB_VIA_UI.TYPE_BUTTON}
                      role={FB_VIA_UI.ROLE_RADIO}
                      aria-checked={selected}
                      disabled={isPosted && !isThumbImage}
                      title={isThumbImage ? t.zoomImage : isPosted ? t.postedActionLocked : asset.fileName}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        if (isPosted && !isThumbImage) return;
                        setSelectedFile(asset.fileName);
                      }}
                      className={cn(PS.THUMB_BTN_BASE, selected ? PS.THUMB_BTN_ACTIVE : PS.THUMB_BTN_IDLE, isThumbImage && PS.ZOOMABLE, isPosted && (isThumbImage ? PS.POSTED_INTERACTIVE : PS.POSTED_MUTED))}>
                      {asset.mediaType === FB_VIA_SCAN.MEDIA_VIDEO ? <Film className={PS.ICON_4} /> : <img src={thumbUrl} alt={asset.fileName} className={PS.THUMB_IMG} loading={FB_VIA_UI.LAZY} />}
                    </Button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        <div className={PS.COMMENT_LINK_STACK}>
          {parsedCommentAndLink.seedComment ? (
            <div className={PS.COMMENT_ROW_BOX} title={parsedCommentAndLink.seedComment}>
              <div className={cn(PS.COMMENT_ROW_LEFT, isPosted && PS.POSTED_MUTED)}>
                <MessageCircle className={PS.ICON_3_5_PURPLE_TOP} />
                <span className={PS.COMMENT_TEXT}>{parsedCommentAndLink.seedComment}</span>
              </div>
              <Button
                variant={FB_VIA_UI.UNSTYLED}
                type={FB_VIA_UI.TYPE_BUTTON}
                title={t.copySeedCommentOnly}
                aria-label={t.copySeedCommentOnly}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => copy(parsedCommentAndLink.seedComment, seedCommentOnlyKey)}
                className={cn(PS.INLINE_ROW_ICON_BTN, isPosted && PS.POSTED_INTERACTIVE, copiedKey === seedCommentOnlyKey && S.BTN_ACTIVE)}>
                {copiedKey === seedCommentOnlyKey ? <CheckCircle2 className={PS.ICON_3_5_COPIED} /> : <Copy className={PS.ICON_3_5} />}
              </Button>
            </div>
          ) : (
            <div className={cn(PS.COMMENT_ROW_EMPTY, isPosted && PS.POSTED_MUTED)} title={parsedCommentAndLink.linkUrl ? t.noSeedComment : t.noCommentAttached}>
              <div className={PS.COMMENT_ROW_LEFT_CENTER}>
                <MessageCircle className={PS.ICON_3_5_SLATE} />
                <span className={PS.ITALIC_TRUNCATE}>{parsedCommentAndLink.linkUrl ? t.noSeedComment : t.noCommentAttached}</span>
              </div>
            </div>
          )}
          {parsedCommentAndLink.linkUrl ? (
            <div className={PS.LINK_ROW_BOX} title={parsedCommentAndLink.copyableLinkBlock}>
              <div className={cn(PS.LINK_ROW_LEFT, isPosted && PS.POSTED_MUTED)}>
                <Link2 className={PS.ICON_3_5_CYAN} />
                <span className={PS.LINK_READ_MORE_TAG}>{t.webLinkReadMoreBadge}</span>
                <span className={PS.LINK_URL_TEXT}>{parsedCommentAndLink.linkUrl}</span>
              </div>
              <div className={PS.LINK_ROW_ACTIONS}>
                <Button
                  variant={FB_VIA_UI.UNSTYLED}
                  type={FB_VIA_UI.TYPE_BUTTON}
                  title={t.copyWebLinkComment}
                  aria-label={t.copyWebLinkComment}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => copy(parsedCommentAndLink.copyableLinkBlock, linkCopyKey)}
                  className={cn(PS.INLINE_ROW_ICON_BTN, isPosted && PS.POSTED_INTERACTIVE, copiedKey === linkCopyKey && S.BTN_ACTIVE)}>
                  {copiedKey === linkCopyKey ? <CheckCircle2 className={PS.ICON_3_5_COPIED} /> : <Copy className={PS.ICON_3_5} />}
                </Button>
                {Boolean(parsedCommentAndLink.openableLinkUrl) && (
                  <Button
                    variant={FB_VIA_UI.UNSTYLED}
                    type={FB_VIA_UI.TYPE_BUTTON}
                    title={t.openWebLinkTitle}
                    aria-label={t.openWebLinkTitle}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => window.open(parsedCommentAndLink.openableLinkUrl, FB_VIA_UI.TARGET_BLANK, FB_VIA_UI.REL_NOOPENER)}
                    className={cn(PS.INLINE_ROW_ICON_BTN, isPosted && PS.POSTED_INTERACTIVE)}>
                    <ArrowUpRight className={PS.ICON_3_5} />
                  </Button>
                )}
              </div>
            </div>
          ) : parsedCommentAndLink.isLinkPending ? (
            <div className={cn(PS.LINK_ROW_PENDING, isPosted && PS.POSTED_MUTED)} title={t.webLinkPendingHint}>
              <div className={PS.LINK_ROW_LEFT}>
                <Link2 className={PS.ICON_3_5_AMBER} />
                <span className={PS.LINK_PENDING_TAG}>{t.webLinkPendingBadge}</span>
                <span className={PS.LINK_PENDING_TEXT}>{t.webLinkPendingHint}</span>
              </div>
            </div>
          ) : (
            <div className={cn(PS.LINK_ROW_EMPTY, isPosted && PS.POSTED_MUTED)} title={t.webLinkNoneHint}>
              <div className={PS.LINK_ROW_LEFT}>
                <Link2 className={PS.ICON_3_5_SLATE} />
                <span className={PS.ITALIC_TRUNCATE}>{t.webLinkNoneHint}</span>
              </div>
            </div>
          )}
        </div>
      </div>
      {manage && (
        <div className={PS.MANAGE_DRAWER}>
          <div className={PS.MANAGE_GRID}>
            <label className={PS.MANAGE_FIELD}>
              <span className={PS.MANAGE_LABEL_INLINE}>
                <Calendar className={PS.ICON_3} />
                {t.scheduledAt}
              </span>
              <StudioInput type={FB_VIA_UI.TYPE_DATETIME_LOCAL} value={scheduledAt} disabled={isPosted} readOnly={isPosted} onChange={(event) => !isPosted && setScheduledAt(event.target.value)} className={cn(PS.CONTROL, isPosted && PS.CONTROL_READONLY)} />
            </label>
            <label className={PS.MANAGE_FIELD}>
              <span className={PS.MANAGE_LABEL_INLINE}>
                <CheckCircle2 className={PS.ICON_3} />
                {t.postedAt}
              </span>
              <StudioInput type={FB_VIA_UI.TYPE_DATETIME_LOCAL} value={postedAt} disabled={isPosted} readOnly={isPosted} onChange={(event) => !isPosted && setPostedAt(event.target.value)} className={cn(PS.CONTROL, isPosted && PS.CONTROL_READONLY)} />
            </label>
          </div>
          <label className={PS.MANAGE_FIELD}>
            <span className={PS.MANAGE_LABEL_INLINE}>
              <Link2 className={PS.ICON_3} />
              {t.postUrl}
            </span>
            <div className={PS.MANAGE_URL_ROW}>
              <StudioInput value={postUrl} onChange={(event) => setPostUrl(event.target.value)} placeholder={FB_VIA_UI.PLACEHOLDER_POST_URL} className={cn(PS.CONTROL, S.CONTROL_FLEX)} />
              <Button
                variant={FB_VIA_UI.UNSTYLED}
                type={FB_VIA_UI.TYPE_BUTTON}
                title={t.fetchMetricsTitle}
                aria-label={t.fetchMetricsBtn}
                disabled={fetchingMetrics || saving || !postUrl.trim()}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => void handleFetchMetrics()}
                className={PS.INLINE_ROW_ICON_BTN}>
                {fetchingMetrics ? <LoadingIcon className={PS.ICON_3_5_SPIN} /> : <RefreshCw className={PS.ICON_3_5} />}
              </Button>
              {Boolean(openableLivePostUrl) && (
                <Button
                  variant={FB_VIA_UI.UNSTYLED}
                  type={FB_VIA_UI.TYPE_BUTTON}
                  title={t.openLiveFbPostTitle}
                  aria-label={t.openLiveFbPostTitle}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => window.open(openableLivePostUrl, FB_VIA_UI.TARGET_BLANK, FB_VIA_UI.REL_NOOPENER)}
                  className={PS.INLINE_ROW_ICON_BTN}>
                  <ArrowUpRight className={PS.ICON_3_5} />
                </Button>
              )}
            </div>
          </label>
          {isPosted && (
            <div className={PS.MANAGE_FIELD}>
              <div className="flex items-center justify-between gap-2">
                <span className={PS.MANAGE_LABEL_INLINE} title={t.postViewsHint}>
                  <Eye className={PS.ICON_3} />
                  <span>{t.postViews}</span>
                </span>
                <span
                  className={cn(
                    "text-[10.5px] font-semibold normal-case tracking-normal truncate",
                    liveEngagementText ? "text-emerald-400" : "text-[var(--studio-text-muted)]",
                  )}
                  title={t.postViewsHint}>
                  {liveEngagementText || t.postViewsSourceBadge}
                </span>
              </div>
              <div className={PS.MANAGE_URL_ROW}>
                <StudioInput
                  inputMode="numeric"
                  value={views}
                  spellCheck={false}
                  autoComplete={FB_VIA_UI.AUTO_COMPLETE_OFF}
                  title={t.postViewsHint}
                  placeholder={t.postViewsPlaceholder}
                  onChange={(event) => setViews(formatViewsInput(event.target.value))}
                  onKeyDown={(event) => {
                    if (event.key === FB_VIA_UI.KEY_ENTER && viewsChanged) {
                      event.preventDefault();
                      void handleSaveViewsOnly();
                    }
                  }}
                  className={cn(PS.CONTROL, S.CONTROL_FLEX, "font-mono font-bold")}
                />
                {views.length > 0 && (
                  <Button
                    variant={FB_VIA_UI.UNSTYLED}
                    type={FB_VIA_UI.TYPE_BUTTON}
                    title={t.postViewsClearTitle}
                    aria-label={t.postViewsClearTitle}
                    disabled={saving || fetchingMetrics}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      setViews("");
                      if (savedViews > 0) {
                        void persistPatch({ metrics: { views: 0 } }, true, t.postViewsSavedToast);
                      }
                    }}
                    className={PS.INLINE_ROW_ICON_BTN}>
                    <X className={PS.ICON_3_5} />
                  </Button>
                )}
                <Button
                  variant={FB_VIA_UI.UNSTYLED}
                  type={FB_VIA_UI.TYPE_BUTTON}
                  title={viewsChanged ? t.savePostViewsBtn : t.postViewsHint}
                  disabled={saving || fetchingMetrics || !viewsChanged}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => void handleSaveViewsOnly()}
                  className={cn(PS.BTN, "!px-3 shrink-0", viewsChanged && PS.BTN_PRIMARY)}>
                  {saving ? (
                    <LoadingIcon className={PS.ICON_3_5_SPIN} />
                  ) : !viewsChanged && savedViews > 0 ? (
                    <CheckCircle2 className={PS.ICON_3_5_COPIED} />
                  ) : (
                    <Check className={PS.ICON_3_5} />
                  )}
                  <span>{!viewsChanged && savedViews > 0 ? t.postViewsSavedBadge : t.postViewsQuickSaveBtn}</span>
                </Button>
              </div>
            </div>
          )}
          <label className={PS.MANAGE_FIELD}>
            <span className={PS.MANAGE_LABEL_INLINE}>
              <FileText className={PS.ICON_3} />
              {t.postNotes}
            </span>
            <StudioTextarea rows={3} value={notes} disabled={isPosted} readOnly={isPosted} onChange={(event) => !isPosted && setNotes(event.target.value)} className={cn(PS.CONTROL, isPosted && PS.CONTROL_READONLY)} />
          </label>
          <div className={PS.MANAGE_FOOTER_BETWEEN}>
            {isPosted ? <span className={PS.MANAGE_READONLY_HINT}>{t.scheduleReadOnlyBadge}</span> : <span />}
            <Button variant={FB_VIA_UI.UNSTYLED} title={saveDetailsBtnLabel} className={cn(PS.BTN, PS.BTN_PRIMARY, PS.BTN_SAVE)} onClick={handleSaveDetails} disabled={saving || fetchingMetrics}>
              {saving && <LoadingIcon className={PS.ICON_3_5_SPIN} />}
              <span className={S.TRUNCATE}>{saveDetailsBtnLabel}</span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
export function FacebookPostPanel({
  viaId,
  pageFolder,
  pageName,
  pageUsername,
  selectedPage,
  pageNiche,
  pageBio,
  avatarUrl,
  schedule,
  currentLang,
  onPreviewImage,
  onOpenInWebTab,
  onCountsChanged,
}: {
  viaId: string;
  pageFolder: string;
  pageName: string;
  pageUsername?: string;
  selectedPage?: FacebookPage;
  pageNiche?: string;
  pageBio?: string;
  avatarUrl: string;
  schedule?: FacebookPageScheduleConfig;
  currentLang: Lang;
  onPreviewImage?: (url: string, galleryUrls?: readonly string[]) => void;
  onOpenInWebTab?: (post: FacebookPost) => void;
  onCountsChanged?: () => void;
}) {
  const t = FB_VIA_TEXTS[currentLang === FB_VIA_UI.LANG_EN ? FB_VIA_UI.LANG_EN : FB_VIA_UI.LANG_VI];
  const targetKey = FB_VIA_UI.viaChipCopyKey(viaId, pageFolder);
  const initialCached = getCachedPaginatedPosts(buildInitialPostsRoute(viaId, pageFolder));
  const [items, setItems] = useState<FacebookPost[]>(() => initialCached?.items ?? []);
  const [page, setPage] = useState<number>(FB_VIA_PAGINATION.FIRST_PAGE);
  const [pageSize, setPageSize] = useState<number>(FB_VIA_PAGINATION.DEFAULT_PAGE_SIZE);
  const [filteredTotal, setFilteredTotal] = useState(() => initialCached?.totalCount ?? 0);
  const [allTotalCount, setAllTotalCount] = useState(() => initialCached?.allTotalCount ?? 0);
  const [dateTotalCount, setDateTotalCount] = useState(() => initialCached?.dateTotalCount ?? 0);
  const [postedInDateCount, setPostedInDateCount] = useState(() => initialCached?.postedInDateCount ?? 0);
  const [unpostedInDateCount, setUnpostedInDateCount] = useState(() => initialCached?.unpostedInDateCount ?? 0);
  const [overdueCount, setOverdueCount] = useState(() => initialCached?.overdueCount ?? 0);
  const [countsByDateRecord, setCountsByDateRecord] = useState<Record<string, number>>(() => initialCached?.countsByDate ?? {});
  const [allFilteredFolders, setAllFilteredFolders] = useState<string[]>(() => initialCached?.allFilteredFolderNames ?? []);
  const [allItemsSummary, setAllItemsSummary] = useState<FacebookPostSummaryOption[]>(() => initialCached?.allItemsSummary ?? []);
  const [checkedFolders, setCheckedFolders] = useState<string[]>([]);
  const [deleteTargets, setDeleteTargets] = useState<FacebookPostSummaryOption[]>([]);
  const [oldCleanupOpen, setOldCleanupOpen] = useState(false);
  const [deletingPosts, setDeletingPosts] = useState(false);
  const [reorderTarget, setReorderTarget] = useState<FacebookPostSummaryOption | null>(null);
  const [replyTargetPost, setReplyTargetPost] = useState<FacebookPost | null>(
    () => readOpenCommentReplyModal(viaId, pageFolder)?.postSnapshot ?? null,
  );
  const [reordering, setReordering] = useState(false);
  const [reorderEpoch, setReorderEpoch] = useState(0);
  const [loadedKey, setLoadedKey] = useState(() => (initialCached ? targetKey : ""));
  const [loading, setLoading] = useState(() => !initialCached);
  const [refreshingList, setRefreshingList] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [dateFilter, setDateFilter] = useState<string>(() => getLocalDateKey());
  const [statusFilter, setStatusFilter] = useState<"all" | "draft" | "posted">(FB_VIA_UI.STATUS_FILTER_ALL);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [syncingOverdue, setSyncingOverdue] = useState(false);
  const [syncCutoffLabel, setSyncCutoffLabel] = useState("");
  const [localPreview, setLocalPreview] = useState<ImagePreviewState | null>(null);
  const dateNavRef = useRef<HTMLDivElement | null>(null);
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const seqRef = useRef(0);
  const mounted = useRef(false);
  const handleOpenReplyModal = useCallback(
    (target: FacebookPost) => {
      setReplyTargetPost(target);
      writeOpenCommentReplyModal(viaId, pageFolder, target);
    },
    [viaId, pageFolder],
  );
  const handleCloseReplyModal = useCallback(() => {
    setReplyTargetPost(null);
    writeOpenCommentReplyModal(viaId, pageFolder, null);
  }, [viaId, pageFolder]);
  const closeCalendar = useCallback(() => setCalendarOpen(false), []);
  const handlePreviewImage = useCallback(
    (url: string, galleryUrls?: readonly string[]) => {
      if (onPreviewImage) {
        onPreviewImage(url, galleryUrls);
        return;
      }
      setLocalPreview({ url, urls: galleryUrls });
    },
    [onPreviewImage],
  );
  const applyPaginatedPostsData = useCallback((data: FacebookPaginatedPostsResult, requestKey: string) => {
    setItems(data.items);
    setFilteredTotal(data.totalCount);
    setAllTotalCount(data.allTotalCount);
    setDateTotalCount(data.dateTotalCount);
    setPostedInDateCount(data.postedInDateCount);
    setUnpostedInDateCount(data.unpostedInDateCount);
    setOverdueCount(data.overdueCount);
    setCountsByDateRecord(data.countsByDate);
    setAllFilteredFolders(data.allFilteredFolderNames);
    setAllItemsSummary(data.allItemsSummary);
    setLoadedKey(requestKey);
    setLoading(false);
  }, []);
  const tryApplyInstantQuery = useCallback(
    (nextPage: number, nextPageSize: number, nextDateFilter: string, nextStatusFilter: "all" | "draft" | "posted") => {
      const tzOffsetMinutes = new Date().getTimezoneOffset();
      const routeUrl = FB_VIA_ROUTES.postsPaginated(viaId, pageFolder, {
        page: nextPage,
        pageSize: nextPageSize,
        dateFilter: nextDateFilter,
        tzOffsetMinutes,
        statusFilter: nextStatusFilter,
      });
      const instant = resolveInstantPaginatedPosts(viaId, pageFolder, routeUrl, {
        scope: FB_VIA_SCAN.SCOPE_POST,
        page: nextPage,
        pageSize: nextPageSize,
        dateFilter: nextDateFilter,
        tzOffsetMinutes,
        statusFilter: nextStatusFilter,
      });
      if (instant) {
        applyPaginatedPostsData(instant, FB_VIA_UI.viaChipCopyKey(viaId, pageFolder));
      }
    },
    [viaId, pageFolder, applyPaginatedPostsData],
  );
  const load = useCallback(
    async (silent = false, manualRefresh = false) => {
      const requestKey = FB_VIA_UI.viaChipCopyKey(viaId, pageFolder);
      const tzOffsetMinutes = new Date().getTimezoneOffset();
      const routeUrl = FB_VIA_ROUTES.postsPaginated(viaId, pageFolder, {
        page,
        pageSize,
        dateFilter,
        tzOffsetMinutes,
        statusFilter,
      });
      const cached = resolveInstantPaginatedPosts(viaId, pageFolder, routeUrl, {
        scope: FB_VIA_SCAN.SCOPE_POST,
        page,
        pageSize,
        dateFilter,
        tzOffsetMinutes,
        statusFilter,
      });
      const seq = ++seqRef.current;
      if (cached && !manualRefresh) {
        applyPaginatedPostsData(cached, requestKey);
      } else if (!silent && loadedKey !== requestKey) {
        setLoading(true);
      } else if (manualRefresh) {
        setRefreshingList(true);
      }
      setLoadError("");
      try {
        const data = await requestFacebookViaApi<FacebookPaginatedPostsResult>(routeUrl);
        if (!mounted.current || seq !== seqRef.current) return;
        setCachedPaginatedPosts(routeUrl, data);
        applyPaginatedPostsData(data, requestKey);
        if (data.page !== page) setPage(data.page);
      } catch (error) {
        if (!mounted.current || seq !== seqRef.current) return;
        setLoadError(getErrorMessage(error, t.loadError));
        setLoadedKey(requestKey);
      } finally {
        if (mounted.current && seq === seqRef.current) {
          setLoading(false);
          setRefreshingList(false);
        }
      }
    },
    [viaId, pageFolder, page, pageSize, dateFilter, statusFilter, loadedKey, applyPaginatedPostsData, t.loadError],
  );
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    setDateFilter(getLocalDateKey());
    setStatusFilter(FB_VIA_UI.STATUS_FILTER_ALL);
    setPage(FB_VIA_PAGINATION.FIRST_PAGE);
    setCalendarOpen(false);
    setCheckedFolders([]);
    setDeleteTargets([]);
    setOldCleanupOpen(false);
    setReorderTarget(null);
    setReplyTargetPost(readOpenCommentReplyModal(viaId, pageFolder)?.postSnapshot ?? null);
  }, [pageFolder, targetKey, viaId]);
  useEffect(() => {
    if (!allItemsSummary.length && loading) return;
    const validSet = new Set(allItemsSummary.map((item) => item.folderName));
    setCheckedFolders((current) => (current.every((name) => validSet.has(name)) ? current : current.filter((name) => validSet.has(name))));
    if (!loading && loadedKey === targetKey) {
      setReplyTargetPost((current) => {
        if (!current) return null;
        if (!validSet.has(current.folderName)) {
          writeOpenCommentReplyModal(viaId, pageFolder, null);
          return null;
        }
        const freshPost = items.find((item) => item.id === current.id);
        return freshPost && freshPost !== current ? freshPost : current;
      });
    }
  }, [allItemsSummary, items, loadedKey, loading, pageFolder, targetKey, viaId]);
  useEffect(() => {
    void load();
  }, [load]);
  const changeDateFilter = useCallback(
    (nextDate: string) => {
      setDateFilter(nextDate);
      setPage(FB_VIA_PAGINATION.FIRST_PAGE);
      tryApplyInstantQuery(FB_VIA_PAGINATION.FIRST_PAGE, pageSize, nextDate, statusFilter);
      scrollAreaRef.current?.scrollTo({ top: 0 });
    },
    [pageSize, statusFilter, tryApplyInstantQuery],
  );
  const changeStatusFilter = useCallback(
    (nextStatus: "all" | "draft" | "posted") => {
      setStatusFilter(nextStatus);
      setPage(FB_VIA_PAGINATION.FIRST_PAGE);
      tryApplyInstantQuery(FB_VIA_PAGINATION.FIRST_PAGE, pageSize, dateFilter, nextStatus);
      scrollAreaRef.current?.scrollTo({ top: 0 });
    },
    [pageSize, dateFilter, tryApplyInstantQuery],
  );
  const handlePageChange = useCallback(
    (nextPage: number) => {
      setPage(nextPage);
      tryApplyInstantQuery(nextPage, pageSize, dateFilter, statusFilter);
      scrollAreaRef.current?.scrollTo({ top: 0 });
    },
    [pageSize, dateFilter, statusFilter, tryApplyInstantQuery],
  );
  const handlePageSizeChange = useCallback(
    (nextPageSize: number) => {
      setPageSize(nextPageSize);
      setPage(FB_VIA_PAGINATION.FIRST_PAGE);
      tryApplyInstantQuery(FB_VIA_PAGINATION.FIRST_PAGE, nextPageSize, dateFilter, statusFilter);
      scrollAreaRef.current?.scrollTo({ top: 0 });
    },
    [dateFilter, statusFilter, tryApplyInstantQuery],
  );
  const todayKey = getLocalDateKey();
  const isAllDates = dateFilter === FB_VIA_UI.FILTER_ALL;
  const activeDateInput = isAllDates ? todayKey : dateFilter;
  const activeDateLabel = useMemo(() => formatDateKeyLabel(activeDateInput), [activeDateInput]);
  const postCountsByDate = useMemo(() => new Map<string, number>(Object.entries(countsByDateRecord)), [countsByDateRecord]);
  const todayCount = postCountsByDate.get(todayKey) ?? 0;
  const handlePostUpdated = useCallback(
    (updated: FacebookPost) => {
      updateCachedPagePostItem(updated);
      setItems((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setReplyTargetPost((current) => {
        if (current?.id !== updated.id) return current;
        writeOpenCommentReplyModal(viaId, pageFolder, updated);
        return updated;
      });
      void load(true);
    },
    [load, pageFolder, viaId],
  );
  const summaryByFolder = useMemo(() => new Map(allItemsSummary.map((item) => [item.folderName, item] as const)), [allItemsSummary]);
  const checkedSet = useMemo(() => new Set(checkedFolders), [checkedFolders]);
  const allFilteredChecked = allFilteredFolders.length > 0 && allFilteredFolders.every((name) => checkedSet.has(name));
  const oldCandidatesCount = useMemo(() => filterOldPostCandidates(allItemsSummary, FB_VIA_UI.OLD_POST_MODE_POSTED_OR_BEFORE_TODAY, todayKey).length, [allItemsSummary, todayKey]);
  const toggleCheckFolder = useCallback((folderName: string) => {
    setCheckedFolders((current) => (current.includes(folderName) ? current.filter((item) => item !== folderName) : [...current, folderName]));
  }, []);
  const toggleSelectAllFiltered = useCallback(() => {
    if (!allFilteredFolders.length) return;
    if (allFilteredChecked) {
      const removeSet = new Set(allFilteredFolders);
      setCheckedFolders((current) => current.filter((item) => !removeSet.has(item)));
      return;
    }
    setCheckedFolders((current) => Array.from(new Set([...current, ...allFilteredFolders])));
  }, [allFilteredFolders, allFilteredChecked]);
  const openDeleteSingle = useCallback(
    (post: FacebookPost) => {
      const existing = summaryByFolder.get(post.folderName) ?? {
        folderName: post.folderName,
        order: post.order,
        title: (post.caption.split(/\r?\n/)[0] || "").trim().slice(0, 100) || post.folderName,
        status: post.status,
        blogStatus: post.blogStatus,
        scheduledAt: post.scheduledAt,
        hasBlog: hasPostWebArticle(post),
        blogTitle: post.blogTitle || "",
      };
      setDeleteTargets([existing]);
    },
    [summaryByFolder],
  );
  const openReorderSingle = useCallback(
    (post: FacebookPost) => {
      if (post.status === FB_VIA_UI.STATUS_POSTED) return;
      const existing = summaryByFolder.get(post.folderName) ?? {
        folderName: post.folderName,
        order: post.order,
        title: (post.caption.split(/\r?\n/)[0] || "").trim().slice(0, 100) || post.folderName,
        status: post.status,
        blogStatus: post.blogStatus,
        scheduledAt: post.scheduledAt,
        hasBlog: hasPostWebArticle(post),
        blogTitle: post.blogTitle || "",
      };
      setReorderTarget(existing);
    },
    [summaryByFolder],
  );
  const executeReorderPost = useCallback(
    async (sourceFolder: string, targetOrder: number) => {
      if (reordering) return;
      setReordering(true);
      try {
        const result = await requestFacebookViaApi<FacebookReorderPostResult>(FB_VIA_ROUTES.postsReorder(viaId, pageFolder), FB_VIA_ROUTES.METHOD_POST, {
          sourceFolder,
          targetOrder,
        });
        await load(true);
        onCountsChanged?.();
        if (mounted.current) {
          setReorderEpoch((value) => value + 1);
          const affected = new Set([result.sourceOldFolder, result.sourceNewFolder, result.swappedFolder || ""].filter(Boolean));
          setCheckedFolders((current) => current.filter((name) => !affected.has(name)));
          setReorderTarget(null);
          const fromLabel = FB_VIA_UI.postDisplayTitle(t.postUnitPrefix, result.sourceOldOrder, result.sourceOldFolder);
          const toLabel = FB_VIA_UI.postDisplayTitle(t.postUnitPrefix, result.sourceNewOrder, result.sourceNewFolder);
          toast.success(FB_VIA_UI.withReorderTokens(result.mode === FB_VIA_SCAN.REORDER_MODE_SWAP ? t.reorderDoneSwapToast : t.reorderDoneMoveToast, fromLabel, toLabel));
        }
      } catch (error) {
        if (mounted.current) toast.error(getErrorMessage(error, t.loadError));
      } finally {
        if (mounted.current) setReordering(false);
      }
    },
    [reordering, viaId, pageFolder, load, onCountsChanged, t.postUnitPrefix, t.reorderDoneSwapToast, t.reorderDoneMoveToast, t.loadError],
  );
  const openBulkDeleteModal = useCallback(() => {
    const targets = checkedFolders.map((name) => summaryByFolder.get(name)).filter((item): item is FacebookPostSummaryOption => Boolean(item));
    if (targets.length) setDeleteTargets(targets);
  }, [checkedFolders, summaryByFolder]);
  const executeDeleteFolders = useCallback(
    async (folderNames: string[], hardDelete: boolean) => {
      if (!folderNames.length || deletingPosts) return;
      const removedSet = new Set(folderNames);
      setDeletingPosts(true);
      try {
        const result = await requestFacebookViaApi<FacebookDeletePostsResult>(FB_VIA_ROUTES.postsBulkDelete(viaId, pageFolder), FB_VIA_ROUTES.METHOD_POST, {
          postFolders: folderNames,
          scope: FB_VIA_SCAN.SCOPE_POST,
          hardDelete,
        });
        invalidatePagePosts(viaId, pageFolder);
        await load(true);
        onCountsChanged?.();
        if (mounted.current) {
          folderNames.forEach((folder) => {
            removeCommentReplyDraft(viaId, `${pageFolder}::${folder}`);
          });
          setCheckedFolders((current) => current.filter((name) => !removedSet.has(name)));
          setReplyTargetPost((current) => {
            if (current && removedSet.has(current.folderName)) {
              writeOpenCommentReplyModal(viaId, pageFolder, null);
              return null;
            }
            return current;
          });
          setDeleteTargets([]);
          setOldCleanupOpen(false);
          if (result.deletedCount !== removedSet.size) toast.warning(t.deletePartial + " " + result.deletedCount + "/" + removedSet.size);
          else toast.success(hardDelete ? t.deletePostHardDoneToast : t.deletePostDoneToast);
        }
      } catch (error) {
        invalidatePagePosts(viaId, pageFolder);
        await load(true);
        onCountsChanged?.();
        setDeleteTargets([]);
        setOldCleanupOpen(false);
        if (mounted.current) toast.error(getErrorMessage(error, t.loadError));
      } finally {
        if (mounted.current) setDeletingPosts(false);
      }
    },
    [deletingPosts, viaId, pageFolder, load, onCountsChanged, t.deletePartial, t.deletePostHardDoneToast, t.deletePostDoneToast, t.loadError],
  );
  const openSyncOverdueModal = useCallback(() => {
    setSyncCutoffLabel(FB_VIA_UI.formatNowCutoff());
  }, []);
  const closeSyncOverdueModal = useCallback(() => {
    if (syncingOverdue) return;
    setSyncCutoffLabel("");
  }, [syncingOverdue]);
  const handleSyncOverdue = useCallback(async () => {
    if (syncingOverdue) return;
    setSyncingOverdue(true);
    try {
      const result = await requestFacebookViaApi<FacebookSyncOverdueResult>(FB_VIA_ROUTES.syncOverduePagePosts(viaId, pageFolder), FB_VIA_ROUTES.METHOD_POST, {});
      if (mounted.current) {
        setSyncCutoffLabel("");
        await load(true);
      }
      toast.success(result.updatedCount > 0 ? FB_VIA_UI.syncOverdueDoneLabel(result.updatedCount, t.syncOverdueDoneSuffix) : t.syncOverdueNone);
    } catch (error) {
      if (mounted.current) toast.error(getErrorMessage(error, t.loadError));
    } finally {
      if (mounted.current) setSyncingOverdue(false);
    }
  }, [syncingOverdue, viaId, pageFolder, load, t.syncOverdueDoneSuffix, t.syncOverdueNone, t.loadError]);
  const isInitialLoading = loading || loadedKey !== targetKey;
  if (isInitialLoading) {
    return (
      <div className={PS.ROOT}>
        <div className={PS.LOADING_BOX}>
          <LoadingIcon className={PS.LOADING_ICON} />
        </div>
      </div>
    );
  }
  if (loadError) {
    return (
      <div className={PS.ERROR_BOX}>
        <span>{loadError}</span>
        <Button variant={FB_VIA_UI.UNSTYLED} title={t.retry} className={PS.BTN} onClick={() => void load()}>
          <span className={S.TRUNCATE}>{t.retry}</span>
        </Button>
      </div>
    );
  }
  if (!allTotalCount) {
    return (
      <div className={PS.ROOT}>
        <div className={PS.EMPTY_BOX}>
          <div className={PS.EMPTY_ICON_WRAP}>
            <FileText className={PS.EMPTY_ICON} />
          </div>
          <p className={PS.EMPTY_TEXT}>{t.noPostsFound}</p>
        </div>
      </div>
    );
  }
  return (
    <div className={PS.ROOT}>
      <div className={PS.FIXED_HEADER}>
        <div className={PS.HINT_ROW}>
          <span className={PS.SUMMARY_PILL}>{FB_VIA_UI.shownPostsSummary(filteredTotal, allTotalCount, t.postCount)}</span>
          <div className={PS.FILTER_GROUP}>
            {[
              { key: FB_VIA_UI.STATUS_FILTER_ALL, label: t.filterStatusAll, count: dateTotalCount },
              { key: FB_VIA_UI.STATUS_FILTER_UNPOSTED, label: t.statusUnposted, count: unpostedInDateCount },
              { key: FB_VIA_UI.STATUS_FILTER_POSTED, label: t.statusPosted, count: postedInDateCount },
            ].map((item) => (
              <Button
                key={item.key}
                variant={FB_VIA_UI.UNSTYLED}
                type={FB_VIA_UI.TYPE_BUTTON}
                aria-pressed={statusFilter === item.key}
                title={FB_VIA_UI.filterCountLabel(item.label, item.count)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => changeStatusFilter(item.key)}
                className={cn(PS.FILTER_SEG_BASE, statusFilter === item.key ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE)}>
                <span className={S.TRUNCATE}>{item.label}</span>
                <span className={cn(PS.FILTER_COUNT, S.BTN_SHRINK_0)}>{FB_VIA_UI.filterCount(item.count)}</span>
              </Button>
            ))}
          </div>
          {checkedFolders.length > 0 && (
            <div className={PS.POST_BULK_ACTIONS}>
              <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.clearSelection} className={PS.POST_BULK_CLEAR_BTN} disabled={deletingPosts} onMouseDown={(event) => event.preventDefault()} onClick={() => setCheckedFolders([])}>
                <X className={PS.ICON_3_5} />
                <span className={S.TRUNCATE}>{FB_VIA_UI.deleteCountLabel(t.clearSelection, checkedFolders.length)}</span>
              </Button>
              <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={FB_VIA_UI.deleteCountLabel(t.remove, checkedFolders.length)} className={PS.POST_BULK_DELETE_BTN} disabled={deletingPosts} onMouseDown={(event) => event.preventDefault()} onClick={openBulkDeleteModal}>
                <Trash2 className={PS.ICON_3_5} />
                <span className={S.TRUNCATE}>{FB_VIA_UI.deleteCountLabel(t.remove, checkedFolders.length)}</span>
              </Button>
            </div>
          )}
        </div>
        <FacebookCollapsibleChips
          t={t}
          resetKey={targetKey}
          className={PS.TOOLBAR_RIGHT}
          expandedClassName={PS.TOOLBAR_RIGHT_EXPANDED}
          items={[
            {
              key: FB_VIA_UI.TOOLBAR_KEY_DATES,
              node: (
                <div className={PS.FILTER_GROUP}>
                  <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} aria-pressed={dateFilter === todayKey} title={FB_VIA_UI.filterCountLabel(t.filterToday, todayCount)} onMouseDown={(event) => event.preventDefault()} onClick={() => changeDateFilter(todayKey)} className={cn(PS.FILTER_SEG_BASE, dateFilter === todayKey ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE)}>
                    <span className={S.TRUNCATE}>{t.filterToday}</span>
                    <span className={cn(PS.FILTER_COUNT, S.BTN_SHRINK_0)}>{FB_VIA_UI.filterCount(todayCount)}</span>
                  </Button>
                  <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} aria-pressed={isAllDates} title={FB_VIA_UI.filterCountLabel(t.filterAllDates, allTotalCount)} onMouseDown={(event) => event.preventDefault()} onClick={() => changeDateFilter(FB_VIA_UI.FILTER_ALL)} className={cn(PS.FILTER_SEG_BASE, isAllDates ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE)}>
                    <span className={S.TRUNCATE}>{t.filterAllDates}</span>
                    <span className={cn(PS.FILTER_COUNT, S.BTN_SHRINK_0)}>{FB_VIA_UI.filterCount(allTotalCount)}</span>
                  </Button>
                </div>
              ),
            },
            {
              key: FB_VIA_UI.TOOLBAR_KEY_CALENDAR,
              node: (
                <div ref={dateNavRef} className={cn(PS.DATE_NAV_GROUP, calendarOpen && PS.DATE_NAV_GROUP_OPEN)}>
                  <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} aria-label={t.prevDay} title={t.prevDay} className={PS.DATE_STEP_BTN} onMouseDown={(event) => event.preventDefault()} onClick={() => changeDateFilter(shiftDateKey(activeDateInput, -1))}>
                    <ChevronLeft className={PS.ICON_4} />
                  </Button>
                  <Button
                    variant={FB_VIA_UI.UNSTYLED}
                    type={FB_VIA_UI.TYPE_BUTTON}
                    aria-label={t.pickDate}
                    aria-expanded={calendarOpen}
                    aria-pressed={calendarOpen || (!isAllDates && dateFilter !== todayKey)}
                    title={FB_VIA_UI.specChip(t.pickDate, activeDateLabel)}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => setCalendarOpen((value) => !value)}
                    className={cn(PS.DATE_TRIGGER_BTN, (calendarOpen || (!isAllDates && dateFilter !== todayKey)) && PS.FILTER_SEG_ACTIVE)}>
                    <Calendar className={PS.DATE_CALENDAR_ICON} />
                    <span className={S.TRUNCATE}>{activeDateLabel}</span>
                  </Button>
                  <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} aria-label={t.nextDay} title={t.nextDay} className={PS.DATE_STEP_BTN} onMouseDown={(event) => event.preventDefault()} onClick={() => changeDateFilter(shiftDateKey(activeDateInput, 1))}>
                    <ChevronRight className={PS.ICON_4} />
                  </Button>
                </div>
              ),
            },
            {
              key: FB_VIA_UI.TOOLBAR_KEY_OVERDUE,
              node: (
                <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={overdueCount > 0 ? FB_VIA_UI.deleteCountLabel(t.syncOverdueBtn, overdueCount) : t.syncOverdueBtn} className={cn(PS.BTN, PS.TOOLBAR_BTN, Boolean(syncCutoffLabel) && S.BTN_ACTIVE)} disabled={refreshingList || syncingOverdue || deletingPosts} onClick={openSyncOverdueModal}>
                  {syncingOverdue ? <LoadingIcon className={PS.ICON_3_5_SPIN} /> : <CheckCircle2 className={PS.ICON_3_5_EMERALD} />}
                  <span className={S.TRUNCATE}>{overdueCount > 0 ? FB_VIA_UI.deleteCountLabel(t.syncOverdueBtn, overdueCount) : t.syncOverdueBtn}</span>
                </Button>
              ),
            },
            {
              key: FB_VIA_UI.TOOLBAR_KEY_SELECT_ALL,
              node: (
                <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} aria-pressed={allFilteredChecked} title={allFilteredChecked ? t.clearSelection : t.selectAll} className={cn(PS.BTN, PS.TOOLBAR_BTN, "!min-w-[106px]", allFilteredChecked && S.BTN_ACTIVE)} disabled={!allFilteredFolders.length || deletingPosts} onMouseDown={(event) => event.preventDefault()} onClick={toggleSelectAllFiltered}>
                  <span className={S.TRUNCATE}>{allFilteredChecked ? t.clearSelection : t.selectAll}</span>
                </Button>
              ),
            },
            {
              key: FB_VIA_UI.TOOLBAR_KEY_DELETE_OLD,
              node: (
                <Button
                  variant={FB_VIA_UI.UNSTYLED}
                  type={FB_VIA_UI.TYPE_BUTTON}
                  title={oldCandidatesCount > 0 ? FB_VIA_UI.deleteCountLabel(t.deleteOldPostsBtn, oldCandidatesCount) : t.deleteOldPostsBtn}
                  className={cn(PS.BTN, PS.TOOLBAR_BTN, oldCleanupOpen && S.BTN_ACTIVE)}
                  disabled={deletingPosts}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setOldCleanupOpen(true)}>
                  <Trash2 className={S.ICON_3_5_ROSE_SHRINK} />
                  <span className={S.TRUNCATE}>{oldCandidatesCount > 0 ? FB_VIA_UI.deleteCountLabel(t.deleteOldPostsBtn, oldCandidatesCount) : t.deleteOldPostsBtn}</span>
                </Button>
              ),
            },
            {
              key: FB_VIA_UI.TOOLBAR_KEY_REFRESH,
              node: (
                <Button variant={FB_VIA_UI.UNSTYLED} title={t.refresh} className={cn(PS.BTN, PS.TOOLBAR_BTN)} disabled={refreshingList || deletingPosts} onClick={() => void load(false, true)}>
                  {refreshingList ? <LoadingIcon className={PS.ICON_3_5_SPIN} /> : <RefreshCw className={PS.ICON_3_5} />}
                  <span className={S.TRUNCATE}>{t.refresh}</span>
                </Button>
              ),
            },
          ]}
        />
        <FacebookDatePopover open={calendarOpen} anchorRef={dateNavRef} selectedKey={activeDateInput} isAllDates={isAllDates} todayKey={todayKey} postCountsByDate={postCountsByDate} t={t} onSelect={changeDateFilter} onClose={closeCalendar} />
      </div>
      <div ref={scrollAreaRef} className={PS.SCROLL_AREA}>
        {!items.length ? (
          <div className={PS.EMPTY_BOX}>
            <div className={PS.EMPTY_ICON_WRAP}>
              <Calendar className={PS.EMPTY_ICON} />
            </div>
            <p className={PS.EMPTY_TEXT}>{t.noPostsOnDate}</p>
            <p className={PS.EMPTY_HINT}>{t.noPostsOnDateHint}</p>
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              title={t.showAllPosts}
              className={cn(PS.BTN, PS.BTN_PRIMARY)}
                onClick={() => {
                  setDateFilter(FB_VIA_UI.FILTER_ALL);
                  setStatusFilter(FB_VIA_UI.STATUS_FILTER_ALL);
                  setPage(FB_VIA_PAGINATION.FIRST_PAGE);
                  tryApplyInstantQuery(FB_VIA_PAGINATION.FIRST_PAGE, pageSize, FB_VIA_UI.FILTER_ALL, FB_VIA_UI.STATUS_FILTER_ALL);
                }}>
              <span className={S.TRUNCATE}>{t.showAllPosts}</span>
            </Button>
          </div>
        ) : (
          <div className={PS.GRID}>
            {items.map((post) => (
              <PostCard
                key={`${post.id}::${reorderEpoch}`}
                post={post}
                t={t}
                currentLang={currentLang}
                pageName={pageName}
                avatarUrl={avatarUrl}
                isChecked={checkedSet.has(post.folderName)}
                deleting={deletingPosts}
                reordering={reordering}
                onToggleCheck={toggleCheckFolder}
                onOpenReorder={openReorderSingle}
                onOpenReplyModal={handleOpenReplyModal}
                onOpenInWebTab={onOpenInWebTab}
                onDeleteSingle={openDeleteSingle}
                onUpdated={handlePostUpdated}
                onPreviewImage={handlePreviewImage}
              />
            ))}
          </div>
        )}
      </div>
      <FacebookPaginationBar page={page} pageSize={pageSize} totalCount={filteredTotal} t={t} onPageChange={handlePageChange} onPageSizeChange={handlePageSizeChange} />
      <FacebookSelectedPostsDeleteModal targets={deleteTargets} scope={FB_VIA_SCAN.SCOPE_POST} deleting={deletingPosts} t={t} onClose={() => !deletingPosts && setDeleteTargets([])} onConfirm={(folders, hard) => void executeDeleteFolders(folders, hard)} />
      <FacebookOldItemsCleanupModal isOpen={oldCleanupOpen} scope={FB_VIA_SCAN.SCOPE_POST} allItems={allItemsSummary} todayKey={todayKey} deleting={deletingPosts} t={t} onClose={() => !deletingPosts && setOldCleanupOpen(false)} onConfirm={(folders, hard) => void executeDeleteFolders(folders, hard)} />
      <FacebookPostReorderModal target={reorderTarget} allSlots={allItemsSummary} schedule={schedule} reordering={reordering} t={t} onClose={() => !reordering && setReorderTarget(null)} onConfirm={(sourceFolder, targetOrder) => void executeReorderPost(sourceFolder, targetOrder)} />
      <FacebookCommentReplyModal
        post={replyTargetPost}
        pageName={pageName}
        pageNiche={pageNiche}
        pageBio={pageBio}
        topic={selectedPage ? pageAudience(selectedPage, items).topic : undefined}
        currentLang={currentLang}
        t={t}
        onPostUpdated={handlePostUpdated}
        onClose={handleCloseReplyModal}
      />
      <Modal
        isOpen={Boolean(syncCutoffLabel)}
        onClose={closeSyncOverdueModal}
        title={t.syncOverdueModalTitle}
        maxWidth={FB_VIA_UI.MODAL_MD}
        footer={
          <>
            <Button variant={FB_VIA_UI.UNSTYLED} title={t.cancel} className={S.BTN} disabled={syncingOverdue} onClick={closeSyncOverdueModal}>
              <span className={S.TRUNCATE}>{t.cancel}</span>
            </Button>
            <Button variant={FB_VIA_UI.UNSTYLED} title={syncingOverdue ? t.working : t.syncOverdueConfirmBtn} className={cn(S.BTN, S.BTN_PRIMARY, S.BTN_PX_4)} disabled={syncingOverdue} onClick={() => void handleSyncOverdue()}>
              {syncingOverdue ? <LoadingIcon className={S.ICON_3_5_SPIN} /> : <Check className={S.ICON_3_5} />}
              <span className={S.TRUNCATE}>{syncingOverdue ? t.working : t.syncOverdueConfirmBtn}</span>
            </Button>
          </>
        }
      >
        <div className={S.SPACE_Y_4}>
          <div className={S.DELETE_INFO_BOX}>
            <div className={S.DELETE_ROW_TOP}>
              <p className={S.DELETE_NAME}>{pageName}</p>
              <span className={S.COUNT_PILL}>{FB_VIA_UI.countLabel(overdueCount, t.postCount)}</span>
            </div>
            {(() => {
              const handle = FB_VIA_UI.resolvePageHandle(pageUsername, pageName || pageFolder);
              const subText = handle || (pageFolder !== pageName ? pageFolder : "");
              return subText ? <p className={S.DELETE_EMAIL}>{subText}</p> : null;
            })()}
          </div>
          <p className={S.DELETE_HINT}>{FB_VIA_UI.withTimeToken(t.syncOverduePageHint, syncCutoffLabel)}</p>
        </div>
      </Modal>
      {!onPreviewImage && <ImagePreviewModal imageUrl={localPreview?.url ?? null} images={localPreview?.urls} currentLang={currentLang} onClose={() => setLocalPreview(null)} />}
    </div>
  );
}
