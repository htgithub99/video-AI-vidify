import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeftRight, ArrowUpRight, BookOpen, Calendar, Check, CheckCircle2, Clock, Copy, Download, FileText, Globe2, Image as ImageIcon, Link2, Megaphone, RefreshCw, RotateCcw, ShieldCheck, Trash2, Users, X } from "lucide-react";
import { LoadingIcon } from "../../../components/common/LoadingIcon.js";
import { Button } from "../../../components/ui/Button.js";
import { StudioInput, StudioTextarea } from "../../../components/ui/Studio.js";
import { CLIPBOARD_FEEDBACK } from "../../../constants/clipboardFeedback.js";
import { FB_DEFAULT_WEB_WRITING_RULES, FB_DEFAULT_WEB_WRITING_RULES_EN, FB_PAGE_TAB_STYLES as TS, FB_POST_STYLES as PS, FB_VIA_PAGINATION, FB_VIA_ROUTES, FB_VIA_SCAN, FB_VIA_STYLES as S, FB_VIA_UI, type FbViaTextSet } from "../../../constants/facebookVia.js";
import { useClipboardFeedback } from "../../../hooks/useClipboardFeedback.js";
import type { Lang } from "../../../lib/lang.js";
import { getPagination } from "../../../lib/pagination.js";
import { cn } from "../../../lib/utils.js";
import type {
  FacebookDeletePostsResult,
  FacebookPage,
  FacebookPageAdsOverview,
  FacebookPageScheduleConfig,
  FacebookPaginatedPostsResult,
  FacebookPost,
  FacebookPostAsset,
  FacebookPostBlogStatus,
  FacebookPostPatch,
  FacebookPostSummaryOption,
  FacebookReorderPostResult,
  FacebookWebWritingRules,
} from "../../../types/facebookVia";
import { getErrorMessage } from "../../../utils/errorUtils.js";
import { facebookAdsAssetUrl, facebookBlogAssetUrl, facebookBrandingUrl, requestFacebookViaApi } from "../services/facebookViaApi";
import {
  buildInitialBlogsRoute,
  buildInitialBlogSlotsSummaryRoute,
  getCachedPageAds,
  invalidatePagePosts,
  getCachedPaginatedPosts,
  getCachedWritingRules,
  resolveInstantPaginatedPosts,
  setCachedPageAds,
  setCachedPaginatedPosts,

  setCachedWritingRules,
  updateCachedPagePostItem,



} from "../services/facebookPagePrefetch.js";
import { FacebookCollapsibleChips } from "./FacebookCollapsibleChips.js";
import { FacebookPaginationBar } from "./FacebookPaginationBar.js";
import { FacebookOldItemsCleanupModal, FacebookSelectedPostsDeleteModal, filterOldBlogCandidates } from "./FacebookPostDeleteModals.js";
import { FacebookPostReorderModal } from "./FacebookPostReorderModal.js";
const getLocalTodayKey = (date = new Date()): string => FB_VIA_UI.dateKey(date.getFullYear(), date.getMonth() + 1, date.getDate());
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
const triggerImageDownload = async (url: string, downloadName: string, fallbackError: string): Promise<void> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(fallbackError);
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = downloadName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
};
const formatScheduleSummary = (page: FacebookPage, t: FbViaTextSet): string => {
  const parts = page.schedule.startDate.split(FB_VIA_UI.HYPHEN);
  const dateDisplay = parts.length === 3 ? FB_VIA_UI.displayOnlyDate(parts[2], parts[1], Number(parts[0])) : page.schedule.startDate;
  const ruleNote = page.schedule.firstDayEveningOnly ? t.scheduleFirstEveningNote : t.scheduleTwoPerDayNote;
  return `${dateDisplay} · ${page.schedule.morningTime} & ${page.schedule.eveningTime} · ${ruleNote}`;
};
const resolveAdCreativeTitle = (fileName: string, index: number, t: FbViaTextSet): string => {
  const lower = fileName.toLowerCase();
  if (lower.includes("like")) return t.adsCreativeLikeLabel;
  if (lower.includes("engage")) return t.adsCreativeEngageLabel;
  if (lower.includes("ab_test") || lower.includes("cpm")) return t.adsCreativeAbTestLabel;
  return `${t.adsCreativePrefix} ${FB_VIA_UI.pad2(index + 1)}`;
};
interface AdCampaignCardItem {
  id: string;
  badgeNumber: string;
  title: string;
  objectiveLine: string;
  fileName: string;
  headline: string;
  primaryText: string;
  target: string;
}
const buildAdCampaignCards = (ads: FacebookPageAdsOverview, t: FbViaTextSet): AdCampaignCardItem[] => {
  const findSectionBody = (matcher: (heading: string) => boolean): string => ads.sections.find((sec) => matcher(sec.heading.toLowerCase()))?.body.trim() || "";
  const goalBody = findSectionBody((h) => h.includes("mục tiêu") || h.includes("goal") || h.includes("objective"));
  const targetBody = findSectionBody((h) => h.includes("target") || h.includes("đối tượng"));
  const primaryTextBody = findSectionBody((h) => h.includes("primary") || h.includes("nội dung"));
  const headlineBody = findSectionBody((h) => h.includes("headline") || h.includes("tiêu đề"));
  const goalLines = goalBody
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);
  if (!ads.assets.length) {
    return [
      {
        id: "campaign-01",
        badgeNumber: FB_VIA_UI.pad2(1),
        title: `${t.adsPostUnitPrefix} ${FB_VIA_UI.pad2(1)}`,
        objectiveLine: goalLines[0] || "",
        fileName: "",
        headline: headlineBody,
        primaryText: primaryTextBody || ads.rawCopy,
        target: targetBody,
      },
    ];
  }
  return ads.assets.map((asset, index) => {
    const numLabel = FB_VIA_UI.pad2(index + 1);
    const creativeRole = resolveAdCreativeTitle(asset.fileName, index, t);
    const matchedGoal = goalLines.find((line) => line.toLowerCase().includes(asset.fileName.toLowerCase())) || goalLines[index] || creativeRole;
    const cleanObjective = matchedGoal.split(":")[0]?.trim() || creativeRole;
    return {
      id: asset.fileName,
      badgeNumber: numLabel,
      title: `${t.adsPostUnitPrefix} ${numLabel} · ${creativeRole}`,
      objectiveLine: cleanObjective,
      fileName: asset.fileName,
      headline: headlineBody,
      primaryText: primaryTextBody,
      target: targetBody,
    };
  });
};
export function FacebookBrandingTab({ viaId, page, currentLang, t, onPreviewImage }: { viaId: string; page: FacebookPage; currentLang: Lang; t: FbViaTextSet; onPreviewImage: (url: string, galleryUrls?: readonly string[]) => void }) {
  const { copiedKey, copyText } = useClipboardFeedback({ duration: CLIPBOARD_FEEDBACK.SHORT_DURATION_MS, language: currentLang });
  const copyingAssetRef = useRef(false);
  const [copiedAssetKey, setCopiedAssetKey] = useState<string | null>(null);
  const assetTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(assetTimerRef.current), []);
  const copy = (value: string, key: string) => {
    if (!value.trim()) return;
    void copyText(value, key, t.copied);
  };
  const copyImageFromUrl = async (url: string, key: string) => {
    if (!url || copyingAssetRef.current) return;
    copyingAssetRef.current = true;
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(t.imageCopyError);
      const pngBlob = await convertBlobToPng(await response.blob());
      await navigator.clipboard.write([new ClipboardItem({ [FB_VIA_UI.MIME_PNG]: pngBlob })]);
      setCopiedAssetKey(key);
      clearTimeout(assetTimerRef.current);
      assetTimerRef.current = setTimeout(() => setCopiedAssetKey(null), CLIPBOARD_FEEDBACK.SHORT_DURATION_MS);
      toast.success(t.imageCopied);
    } catch (error) {
      toast.error(getErrorMessage(error, t.imageCopyError));
    } finally {
      copyingAssetRef.current = false;
    }
  };
  const downloadAsset = async (url: string, fileName: string) => {
    if (!url) return;
    try {
      await triggerImageDownload(url, FB_VIA_UI.downloadFileName(page.name, fileName), t.imageCopyError);
    } catch (error) {
      toast.error(getErrorMessage(error, t.imageCopyError));
    }
  };
  const coverUrl = page.coverFile ? facebookBrandingUrl(viaId, page.folderName, page.coverFile) : "";
  const avatarUrl = page.avatarFile ? facebookBrandingUrl(viaId, page.folderName, page.avatarFile) : "";
  const resolvedUsername = FB_VIA_UI.resolvePageUsername(page.username, page.name);
  const resolvedHandle = FB_VIA_UI.resolvePageHandle(page.username, page.name);
  const scheduleSummary = useMemo(() => formatScheduleSummary(page, t), [page, t]);
  const fullInfoBlock = useMemo(() => {
    return [
      FB_VIA_UI.specChip(t.fieldPageName, page.name),
      resolvedHandle ? FB_VIA_UI.specChip(t.fieldUsername, resolvedHandle) : "",
      page.category ? FB_VIA_UI.specChip(t.fieldCategory, page.category) : "",
      page.niche ? FB_VIA_UI.specChip(t.fieldNiche, page.niche) : "",
      page.bio ? FB_VIA_UI.specChip(t.fieldBio, page.bio) : "",
      page.linkDisplayName ? FB_VIA_UI.specChip(t.fieldLinkDisplay, page.linkDisplayName) : "",
      page.websiteUrl ? FB_VIA_UI.specChip(t.fieldWebsite, page.websiteUrl) : "",
      page.email ? FB_VIA_UI.specChip(t.fieldEmail, page.email) : "",
    ]
      .filter(Boolean)
      .join("\n");
  }, [page, resolvedHandle, t]);
  const compactFields = [
    { key: "name", label: t.fieldPageName, value: page.name, copyRaw: page.name, mono: false },
    { key: "username", label: t.fieldUsername, value: resolvedHandle, copyRaw: resolvedUsername, mono: true },
    { key: "category", label: t.fieldCategory, value: page.category, copyRaw: page.category, mono: false },
    { key: "niche", label: t.fieldNiche, value: page.niche, copyRaw: page.niche, mono: false },
    { key: "linkDisplay", label: t.fieldLinkDisplay, value: page.linkDisplayName, copyRaw: page.linkDisplayName, mono: false },
    { key: "website", label: t.fieldWebsite, value: page.websiteUrl, copyRaw: page.websiteUrl, mono: true },
    { key: "webAdmin", label: t.fieldWebAdmin, value: page.websiteAdminUrl, copyRaw: page.websiteAdminUrl, mono: true },
    { key: "email", label: t.fieldEmail, value: page.email, copyRaw: page.email, mono: true },
  ];
  const wideFields = [
    { key: "bio", label: t.fieldBio, value: page.bio },
    { key: "schedule", label: t.fieldScheduleRule, value: scheduleSummary },
  ];
  const coverCopyKey = FB_VIA_UI.brandingFieldCopyKey(page.folderName, "cover-img");
  const avatarCopyKey = FB_VIA_UI.brandingFieldCopyKey(page.folderName, "avatar-img");
  const allCopyKey = FB_VIA_UI.brandingFieldCopyKey(page.folderName, "all-info");
  return (
    <div className={TS.SCROLL_PANEL}>
      <div className={TS.BRAND_LAYOUT}>
        <div className={TS.BRAND_PREVIEW_CARD}>
          <div className={cn(TS.BRAND_COVER_STAGE, coverUrl && S.ZOOMABLE)} title={coverUrl ? t.zoomImage : undefined} onClick={coverUrl ? () => onPreviewImage(coverUrl) : undefined}>
            {coverUrl ? (
              <>
                <img src={coverUrl} alt={t.coverAlt} className={S.PAGE_COVER_IMG} loading={FB_VIA_UI.LAZY} />
                <div className={S.PAGE_COVER_VIGNETTE} />
              </>
            ) : (
              <div className={S.PAGE_COVER_FALLBACK}>
                <ImageIcon className={S.ICON_6_SLATE} />
              </div>
            )}
            {coverUrl && (
              <div className={TS.BRAND_FLOAT_ACTIONS} onClick={(event) => event.stopPropagation()}>
                <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.copyCoverShort} className={cn(TS.BRAND_FLOAT_BTN, copiedAssetKey === coverCopyKey && S.BTN_ACTIVE)} onClick={() => void copyImageFromUrl(coverUrl, coverCopyKey)}>
                  {copiedAssetKey === coverCopyKey ? <CheckCircle2 className={S.ICON_3_5_COPIED} /> : <Copy className={S.ICON_3_5} />}
                  <span className={S.TRUNCATE}>{t.copyCoverShort}</span>
                </Button>
                <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.downloadImage} aria-label={t.downloadImage} className={TS.BRAND_FLOAT_ICON_BTN} onClick={() => void downloadAsset(coverUrl, page.coverFile)}>
                  <Download className={S.ICON_3_5} />
                </Button>
              </div>
            )}
          </div>
          <div className={TS.BRAND_PROFILE_BODY}>
            <div className={TS.BRAND_AVATAR_ROW}>
              <div className={cn(TS.BRAND_AVATAR_RING, avatarUrl && S.ZOOMABLE)} title={avatarUrl ? t.zoomImage : undefined} onClick={avatarUrl ? () => onPreviewImage(avatarUrl) : undefined}>
                {avatarUrl ? (
                  <img src={avatarUrl} alt={t.avatarAlt} className={S.AVATAR_IMG} loading={FB_VIA_UI.LAZY} />
                ) : (
                  <div className={S.AVATAR_FALLBACK}>
                    <Users className={S.ICON_5_SLATE} />
                  </div>
                )}
              </div>
              {avatarUrl && (
                <div className={TS.BRAND_AVATAR_BTNS}>
                  <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.copyAvatarShort} className={cn(S.INLINE_COPY_BTN, copiedAssetKey === avatarCopyKey && S.BTN_ACTIVE)} onClick={() => void copyImageFromUrl(avatarUrl, avatarCopyKey)}>
                    {copiedAssetKey === avatarCopyKey ? <CheckCircle2 className={S.ICON_3_5_COPIED} /> : <Copy className={S.ICON_3_5} />}
                    <span className={S.TRUNCATE}>{t.copyAvatarShort}</span>
                  </Button>
                  <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.downloadAvatarShort} aria-label={t.downloadAvatarShort} className={cn(S.BTN, S.BTN_ICON_SM)} onClick={() => void downloadAsset(avatarUrl, page.avatarFile)}>
                    <Download className={S.ICON_3_5} />
                  </Button>
                </div>
              )}
            </div>
            <div className={TS.BRAND_IDENTITY_BLOCK}>
              <h3 className={TS.BRAND_PAGE_TITLE} title={page.name}>
                {page.name}
              </h3>
              {resolvedHandle && <p className={TS.BRAND_HANDLE_TEXT}>{resolvedHandle}</p>}
            </div>
            {(page.category || page.niche) && (
              <div className={TS.BRAND_TAGS_ROW}>
                {page.category && <span className={TS.BRAND_TAG_PILL}>{page.category}</span>}
                {page.niche && <span className={TS.BRAND_TAG_PILL}>{page.niche}</span>}
              </div>
            )}
            {page.bio && <p className={TS.BRAND_BIO_PREVIEW}>{page.bio}</p>}
            <div className={TS.BRAND_PROFILE_FOOTER}>
              <span className={TS.BRAND_FOOTER_LINK} title={page.websiteUrl}>
                <Link2 className={S.ICON_3_5_PURPLE_SHRINK} />
                <span className={S.TRUNCATE}>{page.websiteUrl || FB_VIA_UI.DASH}</span>
              </span>
              <span className={S.COUNT_PILL}>{FB_VIA_UI.countLabel(page.postCount, t.postCount)}</span>
            </div>
          </div>
        </div>
        <div className={TS.BRAND_INFO_CARD}>
          <div className={TS.BRAND_MEDIA_HEAD}>
            <span className={TS.BRAND_MEDIA_TITLE}>
              <Globe2 className={S.ICON_3_5_PURPLE} />
              <span className={S.TRUNCATE}>{t.brandingInfoTitle}</span>
            </span>
            <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.copyPageInfo} className={cn(PS.BTN, copiedKey === allCopyKey && S.BTN_ACTIVE)} onClick={() => copy(fullInfoBlock, allCopyKey)}>
              {copiedKey === allCopyKey ? <CheckCircle2 className={S.ICON_3_5_COPIED} /> : <Copy className={S.ICON_3_5} />}
              <span className={S.TRUNCATE}>{t.copyPageInfo}</span>
            </Button>
          </div>
          <div className={TS.BRAND_FIELDS_GRID}>
            {compactFields.map((field) => {
              const key = FB_VIA_UI.brandingFieldCopyKey(page.folderName, field.key);
              const copyTarget = field.copyRaw.trim();
              const isCopied = copiedKey === key;
              return (
                <div
                  key={field.key}
                  role={copyTarget ? FB_VIA_UI.ROLE_BUTTON : undefined}
                  tabIndex={copyTarget ? 0 : undefined}
                  title={copyTarget ? `${t.copy}: ${field.value}` : field.label}
                  onClick={() => copyTarget && copy(copyTarget, key)}
                  onKeyDown={(event) => (copyTarget && (event.key === FB_VIA_UI.KEY_ENTER || event.key === FB_VIA_UI.KEY_SPACE) ? (event.preventDefault(), copy(copyTarget, key)) : undefined)}
                  className={cn(TS.BRAND_COPY_ROW, isCopied && TS.BRAND_COPY_ROW_ACTIVE, !copyTarget && TS.BRAND_COPY_ROW_IDLE)}>
                  <div className={TS.BRAND_ROW_TEXT_COL}>
                    <span className={TS.BRAND_FIELD_LABEL}>{field.label}</span>
                    <p className={cn(TS.BRAND_ROW_VALUE, field.mono && TS.BRAND_FIELD_MONO)}>{field.value || FB_VIA_UI.DASH}</p>
                  </div>
                  {copyTarget && <span className={TS.BRAND_ROW_ICON}>{isCopied ? <CheckCircle2 className={S.ICON_3_5_COPIED} /> : <Copy className={S.ICON_3_5} />}</span>}
                </div>
              );
            })}
            {wideFields.map((field) => {
              const key = FB_VIA_UI.brandingFieldCopyKey(page.folderName, field.key);
              const copyTarget = field.value.trim();
              const isCopied = copiedKey === key;
              return (
                <div
                  key={field.key}
                  role={copyTarget ? FB_VIA_UI.ROLE_BUTTON : undefined}
                  tabIndex={copyTarget ? 0 : undefined}
                  title={copyTarget ? t.clickRowToCopyHint : field.label}
                  onClick={() => copyTarget && copy(copyTarget, key)}
                  onKeyDown={(event) => (copyTarget && (event.key === FB_VIA_UI.KEY_ENTER || event.key === FB_VIA_UI.KEY_SPACE) ? (event.preventDefault(), copy(copyTarget, key)) : undefined)}
                  className={cn(TS.BRAND_COPY_ROW, TS.BRAND_FIELD_WIDE, isCopied && TS.BRAND_COPY_ROW_ACTIVE, !copyTarget && TS.BRAND_COPY_ROW_IDLE)}>
                  <div className={TS.BRAND_ROW_TEXT_COL}>
                    <span className={TS.BRAND_FIELD_LABEL}>{field.label}</span>
                    <p className={TS.BRAND_FIELD_VALUE}>{field.value || FB_VIA_UI.DASH}</p>
                  </div>
                  {copyTarget && <span className={TS.BRAND_ROW_ICON}>{isCopied ? <CheckCircle2 className={S.ICON_3_5_COPIED} /> : <Copy className={S.ICON_3_5} />}</span>}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
export function FacebookAdsTab({ viaId, pageFolder, pageName, currentLang, t, onPreviewImage, onCountChange }: {
  viaId: string;
  pageFolder: string;
  pageName: string;
  currentLang: Lang;
  t: FbViaTextSet;
  onPreviewImage: (url: string, galleryUrls?: readonly string[]) => void;
  onCountChange: (viaId: string, pageFolder: string, count: number) => void;
}) {
  const initialAds = getCachedPageAds(viaId, pageFolder) ?? null;
  const [ads, setAds] = useState<FacebookPageAdsOverview | null>(() => initialAds);
  const [loading, setLoading] = useState(() => !initialAds);
  const [loadError, setLoadError] = useState("");
  const copyingFileRef = useRef(false);
  const [copiedFile, setCopiedFile] = useState<string | null>(null);
  const [adsPage, setAdsPage] = useState<number>(FB_VIA_PAGINATION.FIRST_PAGE);
  const [adsPageSize, setAdsPageSize] = useState<number>(FB_VIA_PAGINATION.DEFAULT_PAGE_SIZE);
  const adsScrollRef = useRef<HTMLDivElement | null>(null);
  const fileTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const seqRef = useRef(0);
  const { copiedKey, copyText } = useClipboardFeedback({ duration: CLIPBOARD_FEEDBACK.SHORT_DURATION_MS, language: currentLang });
  useEffect(() => () => clearTimeout(fileTimerRef.current), []);
  const load = useCallback(async () => {
    const seq = ++seqRef.current;
    const cached = getCachedPageAds(viaId, pageFolder);
    if (cached) {
      setAds(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setLoadError("");
    try {
      const data = await requestFacebookViaApi<FacebookPageAdsOverview>(FB_VIA_ROUTES.pageAds(viaId, pageFolder));
      if (seq !== seqRef.current) return;
      setCachedPageAds(viaId, pageFolder, data);
      setAds(data);
      onCountChange(viaId, pageFolder, data.assets.length);
    } catch (error) {
      if (seq === seqRef.current && !cached) setLoadError(getErrorMessage(error, t.loadError));
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  }, [viaId, pageFolder, t.loadError, onCountChange]);
  useEffect(() => {
    setAdsPage(FB_VIA_PAGINATION.FIRST_PAGE);
    void load();
    const refresh = () => void load();
    window.addEventListener("focus", refresh);
    return () => {
      seqRef.current++;
      window.removeEventListener("focus", refresh);
    };
  }, [load]);
  const copy = (value: string, key: string) => {
    if (!value.trim()) return;
    void copyText(value, key, t.copied);
  };
  const copyAdImage = async (fileName: string) => {
    if (copyingFileRef.current) return;
    copyingFileRef.current = true;
    try {
      const url = facebookAdsAssetUrl(viaId, pageFolder, fileName);
      const response = await fetch(url);
      if (!response.ok) throw new Error(t.imageCopyError);
      const pngBlob = await convertBlobToPng(await response.blob());
      await navigator.clipboard.write([new ClipboardItem({ [FB_VIA_UI.MIME_PNG]: pngBlob })]);
      setCopiedFile(fileName);
      clearTimeout(fileTimerRef.current);
      fileTimerRef.current = setTimeout(() => setCopiedFile(null), CLIPBOARD_FEEDBACK.SHORT_DURATION_MS);
      toast.success(t.imageCopied);
    } catch (error) {
      toast.error(getErrorMessage(error, t.imageCopyError));
    } finally {
      copyingFileRef.current = false;
    }
  };
  const downloadAdImage = async (fileName: string) => {
    try {
      await triggerImageDownload(facebookAdsAssetUrl(viaId, pageFolder, fileName), FB_VIA_UI.downloadFileName(pageName, fileName), t.imageCopyError);
    } catch (error) {
      toast.error(getErrorMessage(error, t.imageCopyError));
    }
  };
  if (loading) {
    return (
      <div className={PS.LOADING_BOX}>
        <LoadingIcon className={PS.LOADING_ICON} />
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
  if (!ads || (!ads.assets.length && !ads.rawCopy)) {
    return (
      <div className={PS.EMPTY_BOX}>
        <div className={PS.EMPTY_ICON_WRAP}>
          <Megaphone className={PS.EMPTY_ICON} />
        </div>
        <p className={PS.EMPTY_TEXT}>{t.noAdsData}</p>
      </div>
    );
  }
  const campaignCards = buildAdCampaignCards(ads, t);
  const adGalleryUrls = ads.assets.map((asset) => facebookAdsAssetUrl(viaId, pageFolder, asset.fileName));
  const { page: safeAdsPage, start: adsStart, end: adsEnd } = getPagination(campaignCards.length, adsPage, adsPageSize);
  const visibleCampaignCards = campaignCards.slice(adsStart, adsEnd);
  return (
    <div className={PS.ROOT}>
      <div ref={adsScrollRef} className={PS.SCROLL_AREA}>
        <div className={TS.ADS_CARDS_GRID}>
          {visibleCampaignCards.map((card) => {
          const imgUrl = card.fileName ? facebookAdsAssetUrl(viaId, pageFolder, card.fileName) : "";
          const isImgCopied = copiedFile === card.fileName;
          const bundleCopyKey = FB_VIA_UI.adsFieldCopyKey(pageFolder, `${card.id}-bundle`);
          const bundleText = [
            card.title,
            card.objectiveLine ? FB_VIA_UI.specChip(t.adsHeadingGoal, card.objectiveLine) : "",
            card.headline ? FB_VIA_UI.specChip(t.adsHeadingHeadline, card.headline) : "",
            card.primaryText ? `${t.adsHeadingPrimaryText}:\n${card.primaryText}` : "",
            card.target ? `${t.adsHeadingTarget}:\n${card.target}` : "",
          ]
            .filter(Boolean)
            .join("\n\n");
          const copyBlocks = [
            { key: "headline", label: t.adsHeadingHeadline, value: card.headline, grow: false },
            { key: "primary", label: t.adsHeadingPrimaryText, value: card.primaryText, grow: true },
            { key: "target", label: t.adsHeadingTarget, value: card.target, grow: false },
          ].filter((block) => Boolean(block.value));
          return (
            <div key={card.id} className={TS.ADS_CAMPAIGN_CARD}>
              <div className={TS.ADS_CAMPAIGN_HEAD}>
                <div className={TS.ADS_CAMPAIGN_HEAD_LEFT}>
                  <span className={TS.ADS_CAMPAIGN_BADGE}>{card.badgeNumber}</span>
                  <div className={TS.ADS_CAMPAIGN_TITLE_COL}>
                    <h4 className={TS.ADS_CAMPAIGN_TITLE} title={card.title}>
                      {card.title}
                    </h4>
                    {card.objectiveLine && (
                      <p className={TS.ADS_CAMPAIGN_SUB} title={card.objectiveLine}>
                        {card.objectiveLine}
                      </p>
                    )}
                  </div>
                </div>
                <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.copyAdBundle} className={cn(PS.BTN, copiedKey === bundleCopyKey && S.BTN_ACTIVE)} onClick={() => copy(bundleText, bundleCopyKey)}>
                  {copiedKey === bundleCopyKey ? <CheckCircle2 className={S.ICON_3_5_COPIED} /> : <Copy className={S.ICON_3_5} />}
                  <span className={S.TRUNCATE}>{t.copyAdBundle}</span>
                </Button>
              </div>
              <div className={imgUrl ? TS.ADS_CAMPAIGN_BODY : TS.ADS_CAMPAIGN_BODY_NO_IMG}>
                {imgUrl && (
                  <div className={TS.ADS_CREATIVE_COL}>
                    <div className={cn(TS.ADS_IMAGE_FRAME, S.ZOOMABLE)} title={t.zoomImage} onClick={() => onPreviewImage(imgUrl, adGalleryUrls)}>
                      <img src={imgUrl} alt={card.title} className={cn(TS.ADS_IMAGE_EL, S.ZOOMABLE)} loading={FB_VIA_UI.LAZY} />
                    </div>
                    <div className={TS.ADS_CREATIVE_BTNS}>
                      <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.copyImage} className={cn(S.INLINE_COPY_BTN, isImgCopied && S.BTN_ACTIVE)} onClick={() => void copyAdImage(card.fileName)}>
                        {isImgCopied ? <CheckCircle2 className={S.ICON_3_5_COPIED} /> : <Copy className={S.ICON_3_5} />}
                        <span className={S.TRUNCATE}>{t.copyImageShort}</span>
                      </Button>
                      <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.downloadImage} className={S.INLINE_COPY_BTN} onClick={() => void downloadAdImage(card.fileName)}>
                        <Download className={S.ICON_3_5} />
                        <span className={S.TRUNCATE}>{t.downloadImage}</span>
                      </Button>
                    </div>
                    <div className={TS.ADS_FILE_PILL} title={card.fileName}>
                      {card.fileName}
                    </div>
                  </div>
                )}
                <div className={TS.ADS_COPY_COL}>
                  {copyBlocks.map((block) => {
                    const blockKey = FB_VIA_UI.adsFieldCopyKey(pageFolder, `${card.id}-${block.key}`);
                    const isBlockCopied = copiedKey === blockKey;
                    return (
                      <div
                        key={block.key}
                        role={FB_VIA_UI.ROLE_BUTTON}
                        tabIndex={0}
                        title={t.clickRowToCopyHint}
                        onClick={() => copy(block.value, blockKey)}
                        onKeyDown={(event) => (event.key === FB_VIA_UI.KEY_ENTER || event.key === FB_VIA_UI.KEY_SPACE ? (event.preventDefault(), copy(block.value, blockKey)) : undefined)}
                        className={cn(TS.ADS_SECTION_CARD, block.grow && TS.ADS_SECTION_GROW, isBlockCopied && TS.BRAND_COPY_ROW_ACTIVE)}>
                        <div className={TS.BRAND_FIELD_TOP}>
                          <span className={TS.BRAND_FIELD_LABEL}>{block.label}</span>
                          {isBlockCopied ? <CheckCircle2 className={S.ICON_3_5_COPIED} /> : <Copy className={S.ICON_3_SLATE} />}
                        </div>
                        <p className={TS.ADS_SECTION_TEXT}>{block.value}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
        </div>
      </div>
      <FacebookPaginationBar
        page={safeAdsPage}
        pageSize={adsPageSize}
        totalCount={campaignCards.length}
        t={t}
        onPageChange={(nextPage) => {
          setAdsPage(nextPage);
          adsScrollRef.current?.scrollTo({ top: 0 });
        }}
        onPageSizeChange={setAdsPageSize}
      />
    </div>
  );
}
const resolveCoverBlogAsset = (assets: FacebookPostAsset[]): FacebookPostAsset | null =>
  assets.find((item) => item.mediaType !== FB_VIA_SCAN.MEDIA_VIDEO && item.kind === FB_VIA_SCAN.KIND_COVER) ||
  assets.find((item) => item.mediaType !== FB_VIA_SCAN.MEDIA_VIDEO) ||
  null;
const hasPostBlogContent = (post: FacebookPost): boolean => Boolean(post.blogBody.trim() || post.blogAssets.length > 0 || post.blogTitle.trim() || post.blogSlug.trim() || post.blogUrl.trim());
const parseBlogDateSafe = (value: string | null): Date | null => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};
const formatBlogDisplayDate = (value: string | null): string => {
  const date = parseBlogDateSafe(value);
  if (!date) return "";
  return FB_VIA_UI.displayDateTime(
    FB_VIA_UI.pad2(date.getHours()),
    FB_VIA_UI.pad2(date.getMinutes()),
    FB_VIA_UI.pad2(date.getDate()),
    FB_VIA_UI.pad2(date.getMonth() + 1),
    date.getFullYear(),
  );
};
const formatBlogShortDate = (value: string | null): string => {
  const date = parseBlogDateSafe(value);
  if (!date) return "";
  return FB_VIA_UI.shortDateTime(
    FB_VIA_UI.pad2(date.getHours()),
    FB_VIA_UI.pad2(date.getMinutes()),
    FB_VIA_UI.pad2(date.getDate()),
    FB_VIA_UI.pad2(date.getMonth() + 1),
  );
};
const resolveBlogSortTimestamp = (post: Pick<FacebookPost, "postedAt" | "scheduledAt" | "createdAt">): number => {
  const raw = post.postedAt || post.scheduledAt || post.createdAt || "";
  const parsed = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(parsed) ? parsed : 0;
};
const sortBlogPostsNewestFirst = (posts: readonly FacebookPost[]): FacebookPost[] =>
  [...posts].sort(
    (a, b) =>
      b.order - a.order ||
      resolveBlogSortTimestamp(b) - resolveBlogSortTimestamp(a) ||
      b.folderName.localeCompare(a.folderName, undefined, { numeric: true }),
  );
const resolveOpenableHttpUrl = (rawUrl: string): string | null => {
  const firstToken = rawUrl
    .split(/[|\s]+/)
    .map((part) => part.trim())
    .find(Boolean);
  if (!firstToken) return null;
  const candidate = /^https?:\/\//i.test(firstToken) ? firstToken : /^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(firstToken) ? `https://${firstToken}` : "";
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
};
const BlogCard = ({
  post,
  t,
  currentLang,
  isChecked,
  deleting,
  reordering,
  onToggleCheck,
  onOpenReorder,
  onDeleteSingle,
  onUpdated,
  onPreviewImage,
}: {
  post: FacebookPost;
  t: FbViaTextSet;
  currentLang: Lang;
  isChecked: boolean;
  deleting: boolean;
  reordering: boolean;
  onToggleCheck: (folderName: string) => void;
  onOpenReorder: (post: FacebookPost) => void;
  onDeleteSingle: (post: FacebookPost) => void;
  onUpdated: (next: FacebookPost) => void;
  onPreviewImage: (url: string, galleryUrls?: readonly string[]) => void;
}) => {
  const [blogUrl, setBlogUrl] = useState(post.blogUrl);
  const [blogStatus, setBlogStatus] = useState<FacebookPostBlogStatus>(post.blogStatus);
  const savingToggleRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const copyingCoverRef = useRef(false);
  const [coverCopied, setCoverCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { copiedKey, copyText } = useClipboardFeedback({ duration: CLIPBOARD_FEEDBACK.SHORT_DURATION_MS, language: currentLang });
  useEffect(() => {
    setBlogUrl(post.blogUrl);
  }, [post.blogUrl]);
  useEffect(() => () => clearTimeout(timerRef.current), []);
  useEffect(() => {
    setBlogStatus(post.blogStatus);
  }, [post.blogStatus]);
  const isUploaded = blogStatus === FB_VIA_SCAN.BLOG_UPLOADED;
  const isFbPosted = post.status === FB_VIA_UI.STATUS_POSTED;
  const imageBlogAssets = useMemo(() => post.blogAssets.filter((asset) => asset.mediaType !== FB_VIA_SCAN.MEDIA_VIDEO), [post.blogAssets]);
  const coverAsset = resolveCoverBlogAsset(imageBlogAssets);
  const coverUrl = coverAsset ? facebookBlogAssetUrl(post.viaId, post.pageFolder, post.folderName, coverAsset.fileName, String(coverAsset.sizeBytes)) : "";
  const blogGalleryUrls = useMemo(
    () => imageBlogAssets.map((asset) => facebookBlogAssetUrl(post.viaId, post.pageFolder, post.folderName, asset.fileName, String(asset.sizeBytes))),
    [imageBlogAssets, post.viaId, post.pageFolder, post.folderName],
  );
  const postLabel = FB_VIA_UI.postDisplayTitle(t.postUnitPrefix, post.order, post.folderName);
  const scheduledText = formatBlogDisplayDate(post.scheduledAt);
  const postedText = formatBlogDisplayDate(post.postedAt);
  const hasDualDates = Boolean(isFbPosted && scheduledText && postedText);
  const scheduledDisplay = hasDualDates ? formatBlogShortDate(post.scheduledAt) : scheduledText;
  const postedDisplay = hasDualDates ? formatBlogShortDate(post.postedAt) : postedText;
  const copy = (value: string, key: string) => {
    if (!value.trim()) return;
    void copyText(value, key, t.copied);
  };
  const saveBlogPatch = async (patch: FacebookPostPatch) => {
    if (saving) return;
    setSaving(true);
    try {
      const updated = await requestFacebookViaApi<FacebookPost>(FB_VIA_ROUTES.postItem(post.viaId, post.id), FB_VIA_ROUTES.METHOD_PUT, patch);
      updateCachedPagePostItem(updated);
      setBlogUrl(updated.blogUrl);
      setBlogStatus(updated.blogStatus);
      onUpdated(updated);
      toast.success(t.statusSaved);
    } catch (error) {
      setBlogUrl(post.blogUrl);
      toast.error(getErrorMessage(error, t.loadError));
    } finally {
      setSaving(false);
    }
  };
  const handleCopyCover = async () => {
    if (!coverUrl || copyingCoverRef.current) return;
    copyingCoverRef.current = true;
    try {
      const response = await fetch(coverUrl);
      if (!response.ok) throw new Error(t.imageCopyError);
      const pngBlob = await convertBlobToPng(await response.blob());
      await navigator.clipboard.write([new ClipboardItem({ [FB_VIA_UI.MIME_PNG]: pngBlob })]);
      setCoverCopied(true);
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCoverCopied(false), CLIPBOARD_FEEDBACK.SHORT_DURATION_MS);
      toast.success(t.imageCopied);
    } catch (error) {
      toast.error(getErrorMessage(error, t.imageCopyError));
    } finally {
      copyingCoverRef.current = false;
    }
  };
  const handleToggleBlogStatus = (targetStatus: FacebookPostBlogStatus) => {
    if (saving || savingToggleRef.current || blogStatus === targetStatus) return;
    if (targetStatus === FB_VIA_SCAN.BLOG_UPLOADED) {
      setBlogUrl(post.blogUrl);
    }
    setBlogStatus(targetStatus);
    savingToggleRef.current = true;
    void requestFacebookViaApi<FacebookPost>(FB_VIA_ROUTES.postItem(post.viaId, post.id), FB_VIA_ROUTES.METHOD_PUT, { blogStatus: targetStatus })
      .then((updated) => {
        updateCachedPagePostItem(updated);
        setBlogUrl(updated.blogUrl);
        setBlogStatus(updated.blogStatus);
        onUpdated(updated);
        toast.success(t.statusSaved);
      })
      .catch((error) => {
        setBlogUrl(post.blogUrl);
        setBlogStatus(post.blogStatus);
        toast.error(getErrorMessage(error, t.loadError));
      })
      .finally(() => {
        savingToggleRef.current = false;
      });
  };
  const titleCopyKey = FB_VIA_UI.blogFieldCopyKey(post.id, "title");
  const slugCopyKey = FB_VIA_UI.blogFieldCopyKey(post.id, "slug");
  const mdCopyKey = FB_VIA_UI.blogFieldCopyKey(post.id, "md");
  const urlCopyKey = FB_VIA_UI.blogFieldCopyKey(post.id, "url");
  const trimmedBlogUrl = blogUrl.trim();
  const openableUrl = resolveOpenableHttpUrl(trimmedBlogUrl);
  const hasSavedBlogUrl = Boolean(post.blogUrl.trim());
  const blogSaveLabel = hasSavedBlogUrl ? t.blogUpdateUrl : t.blogSaveUrl;
  const urlDirty = !isUploaded && trimmedBlogUrl !== post.blogUrl.trim();
  const blogWordCount = useMemo(() => {
    const clean = post.blogBody
      .replace(/^#{1,6}\s+.*$|^\*\*(?:Slug|Meta Description):.*$/gim, "")
      .replace(/!\[[^\]]*\]\([^)]*\)|<[^>]*>|https?:\/\/\S+/g, " ")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .trim();
    return clean ? clean.split(/\s+/).filter(Boolean).length : 0;
  }, [post.blogBody]);
  const markdownPreviewText = useMemo(() => {
    const meta = (post.blogMeta || post.blogNote || "").trim();
    if (meta) return meta;
    const firstBodyLine = post.blogBody
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => Boolean(line) && !line.startsWith("#") && !/^\*\*(?:Slug|Meta Description):/i.test(line));
    return firstBodyLine || FB_VIA_UI.DASH;
  }, [post.blogMeta, post.blogNote, post.blogBody]);
  return (
    <div className={cn(PS.CARD_BASE, isUploaded ? PS.CARD_POSTED : PS.CARD_UNPOSTED, isChecked && PS.CARD_CHECKED_RING)}>
      <div className={cn(TS.BLOG_COVER_WRAP, coverUrl && S.ZOOMABLE)} title={coverUrl ? t.zoomImage : t.defaultImageAlt} onClick={coverUrl ? () => onPreviewImage(coverUrl, blogGalleryUrls) : undefined}>
        {coverUrl ? (
          <img src={coverUrl} alt={post.blogTitle || postLabel} className={cn(TS.BLOG_COVER_IMG, isUploaded && TS.BLOG_COVER_IMG_UPLOADED)} loading={FB_VIA_UI.LAZY} />
        ) : (
          <img src={FB_VIA_UI.DEFAULT_PLACEHOLDER_IMAGE} alt={t.defaultImageAlt} className={cn(TS.BLOG_DEFAULT_COVER_IMG, isUploaded && PS.POSTED_MUTED)} loading={FB_VIA_UI.LAZY} />
        )}
        <Button
          variant={FB_VIA_UI.UNSTYLED}
          type={FB_VIA_UI.TYPE_BUTTON}
          title={!coverUrl ? t.noImageToCopy : t.copyImage}
          aria-label={t.copyImage}
          disabled={!coverUrl}
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => {
            event.stopPropagation();
            if (coverUrl) void handleCopyCover();
          }}
          className={cn(
            PS.MEDIA_FLOAT_ICON_BTN,
            !coverUrl ? PS.POSTED_MUTED : isUploaded && PS.POSTED_INTERACTIVE,
            coverCopied && Boolean(coverUrl) && S.BTN_ACTIVE,
          )}>
          {coverCopied && Boolean(coverUrl) ? <CheckCircle2 className={PS.ICON_3_5_COPIED} /> : <Copy className={PS.ICON_3_5} />}
        </Button>
      </div>
      <div className={TS.BLOG_HEAD_BAR}>
        <div className={TS.BLOG_HEAD_LEFT}>
          <Button
            variant={FB_VIA_UI.UNSTYLED}
            type={FB_VIA_UI.TYPE_BUTTON}
            role={FB_VIA_UI.ROLE_CHECKBOX}
            aria-checked={isChecked}
            aria-label={t.selectBlogAria}
            title={t.selectBlogAria}
            disabled={deleting}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onToggleCheck(post.folderName)}
            className={cn(PS.POST_CHECKBOX_BTN, isChecked ? S.VIA_CHECKBOX_ON : S.VIA_CHECKBOX_OFF, isUploaded && !isChecked && PS.POSTED_INTERACTIVE)}>
            {isChecked ? <Check className={S.ICON_3} /> : null}
          </Button>
          <div className={TS.BLOG_IDENTITY_GROUP}>
            <span className={cn(isUploaded ? PS.POST_TITLE_POSTED : PS.POST_TITLE_UNPOSTED, isUploaded && PS.POSTED_MUTED)} title={postLabel}>
              {postLabel}
            </span>
            <span className={cn(S.COUNT_PILL, isUploaded && PS.POSTED_MUTED)}>{imageBlogAssets.length}</span>
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              disabled={isFbPosted || deleting || reordering}
              title={isFbPosted ? t.reorderLockedPostedTitle : t.reorderBtnTitle}
              aria-label={t.reorderBtnTitle}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => !isFbPosted && onOpenReorder(post)}
              className={cn(PS.REORDER_INLINE_BTN, isUploaded && !isFbPosted && PS.POSTED_INTERACTIVE)}>
              <ArrowLeftRight className={PS.ICON_3_5} />
            </Button>
          </div>
        </div>
        <div className={TS.BLOG_HEAD_RIGHT}>
          <div className={cn(PS.TOGGLE_GROUP, isUploaded ? PS.TOGGLE_GROUP_POSTED : PS.TOGGLE_GROUP_UNPOSTED)} role={FB_VIA_UI.ROLE_STATUS}>
            <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.blogFilterNotUploaded} aria-pressed={!isUploaded} onMouseDown={(event) => event.preventDefault()} onClick={() => handleToggleBlogStatus(FB_VIA_SCAN.BLOG_NOT_UPLOADED)} className={cn(PS.TOGGLE_OPTION_BASE, !isUploaded ? PS.TOGGLE_DRAFT_ACTIVE : PS.TOGGLE_DRAFT_IDLE)}>
              <Clock className={PS.ICON_3_5} />
              <span>{t.blogToggleNotUploaded}</span>
            </Button>
            <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.blogFilterUploaded} aria-pressed={isUploaded} onMouseDown={(event) => event.preventDefault()} onClick={() => handleToggleBlogStatus(FB_VIA_SCAN.BLOG_UPLOADED)} className={cn(PS.TOGGLE_OPTION_BASE, isUploaded ? PS.TOGGLE_POSTED_ACTIVE : PS.TOGGLE_POSTED_IDLE)}>
              <CheckCircle2 className={PS.ICON_3_5} />
              <span>{t.blogToggleUploaded}</span>
            </Button>
          </div>
          <Button
            variant={FB_VIA_UI.UNSTYLED}
            type={FB_VIA_UI.TYPE_BUTTON}
            title={t.deleteBlogSingleTitle}
            aria-label={t.deleteBlogSingleTitle}
            disabled={deleting}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onDeleteSingle(post)}
            className={cn(PS.CARD_DELETE_ICON_BTN, isUploaded && PS.POSTED_INTERACTIVE)}>
            <Trash2 className={PS.ICON_3_5} />
          </Button>
        </div>
      </div>
      <div className={cn(PS.SCHEDULE_BAR, isUploaded && PS.POSTED_MUTED)}>
        {scheduledText && (
          <span className={PS.SCHEDULE_ITEM} title={scheduledText}>
            <Calendar className={PS.ICON_3_PURPLE} />
            <span className={PS.SCHEDULE_LABEL}>{FB_VIA_UI.withColon(hasDualDates ? t.scheduledShort : t.scheduledAt)}</span>
            <span className={PS.SCHEDULE_VALUE}>{scheduledDisplay}</span>
          </span>
        )}
        {isFbPosted && postedText && (
          <span className={PS.SCHEDULE_ITEM} title={postedText}>
            <CheckCircle2 className={PS.ICON_3_EMERALD} />
            <span className={PS.SCHEDULE_LABEL}>{FB_VIA_UI.withColon(hasDualDates ? t.postedShort : t.postedAt)}</span>
            <span className={PS.SCHEDULE_VALUE_POSTED}>{postedDisplay}</span>
          </span>
        )}
        {!scheduledText && !(isFbPosted && postedText) && (
          <span className={PS.SCHEDULE_ITEM}>
            <Calendar className={PS.ICON_3_PURPLE} />
            <span className={PS.SCHEDULE_LABEL}>{FB_VIA_UI.withColon(t.scheduledAt)}</span>
            <span className={PS.SCHEDULE_VALUE}>{FB_VIA_UI.DASH}</span>
          </span>
        )}
      </div>
      <div className={TS.BLOG_BODY_BOX}>
        <div className={TS.BLOG_TITLE_ROW}>
          <h4 className={cn(isUploaded ? TS.BLOG_TITLE_TEXT_UPLOADED : TS.BLOG_TITLE_TEXT, isUploaded && PS.POSTED_MUTED)} title={post.blogTitle || postLabel}>
            {post.blogTitle || postLabel}
          </h4>
          <Button
            variant={FB_VIA_UI.UNSTYLED}
            type={FB_VIA_UI.TYPE_BUTTON}
            title={t.blogCopyTitle}
            aria-label={t.blogCopyTitle}
            disabled={!post.blogTitle}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => copy(post.blogTitle, titleCopyKey)}
            className={cn(PS.INLINE_ROW_ICON_BTN, isUploaded && Boolean(post.blogTitle) && PS.POSTED_INTERACTIVE, copiedKey === titleCopyKey && S.BTN_ACTIVE)}>
            {copiedKey === titleCopyKey ? <CheckCircle2 className={PS.ICON_3_5_COPIED} /> : <Copy className={PS.ICON_3_5} />}
          </Button>
        </div>
        <div className={TS.BLOG_SLUG_ROW} title={post.blogSlug || t.blogNoSlugLabel}>
          <span className={cn(TS.BLOG_SLUG_TEXT, !post.blogSlug && TS.BLOG_SLUG_MUTED, isUploaded && PS.POSTED_MUTED)}>{post.blogSlug || t.blogNoSlugLabel}</span>
          <Button
            variant={FB_VIA_UI.UNSTYLED}
            type={FB_VIA_UI.TYPE_BUTTON}
            title={t.blogCopySlug}
            aria-label={t.blogCopySlug}
            disabled={!post.blogSlug}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => copy(post.blogSlug, slugCopyKey)}
            className={cn(PS.INLINE_ROW_ICON_BTN, isUploaded && Boolean(post.blogSlug) && PS.POSTED_INTERACTIVE, copiedKey === slugCopyKey && S.BTN_ACTIVE)}>
            {copiedKey === slugCopyKey ? <CheckCircle2 className={PS.ICON_3_5_COPIED} /> : <Copy className={PS.ICON_3_5} />}
          </Button>
        </div>
        <div className={TS.BLOG_MD_BOX} title={markdownPreviewText}>
          <div className={cn(TS.BLOG_MD_LEFT, isUploaded && PS.POSTED_MUTED)}>
            <FileText className={PS.ICON_3_5_PURPLE_TOP} />
            <span className={TS.BLOG_MD_TEXT}>{markdownPreviewText}</span>
            {blogWordCount > 0 && (
              <span className={cn(TS.BLOG_WORD_PILL, (blogWordCount < 700 || blogWordCount > 950 || imageBlogAssets.length < 4) && "!text-amber-500")}
                title={t.blogMetricsCheckTooltip}>
                {`${blogWordCount} ${t.blogWordUnit} · ${imageBlogAssets.length} ${t.blogPhotoUnit}`}
              </span>
            )}
          </div>
          <Button
            variant={FB_VIA_UI.UNSTYLED}
            type={FB_VIA_UI.TYPE_BUTTON}
            title={t.blogCopyMarkdown}
            aria-label={t.blogCopyMarkdown}
            disabled={!post.blogBody}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => copy(post.blogBody, mdCopyKey)}
            className={cn(PS.INLINE_ROW_ICON_BTN, isUploaded && Boolean(post.blogBody) && PS.POSTED_INTERACTIVE, copiedKey === mdCopyKey && S.BTN_ACTIVE)}>
            {copiedKey === mdCopyKey ? <CheckCircle2 className={PS.ICON_3_5_COPIED} /> : <Copy className={PS.ICON_3_5} />}
          </Button>
        </div>
        <div className={TS.BLOG_BOTTOM_DOCK}>
          <div className={TS.BLOG_THUMBS_ROW}>
            {imageBlogAssets.length > 0 ? (
              imageBlogAssets.map((asset) => {
                const thumbUrl = facebookBlogAssetUrl(post.viaId, post.pageFolder, post.folderName, asset.fileName, String(asset.sizeBytes));
                return (
                  <Button key={asset.fileName} variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.zoomImage} className={cn(TS.BLOG_THUMB_ITEM, isUploaded && PS.POSTED_INTERACTIVE)} onClick={() => onPreviewImage(thumbUrl, blogGalleryUrls)}>
                    <img src={thumbUrl} alt={asset.fileName} className={PS.THUMB_IMG} loading={FB_VIA_UI.LAZY} />
                  </Button>
                );
              })
            ) : (
              <div className={cn(TS.BLOG_THUMB_DEFAULT, isUploaded && PS.POSTED_MUTED)} title={t.defaultImageAlt}>
                <img src={FB_VIA_UI.DEFAULT_PLACEHOLDER_IMAGE} alt={t.defaultImageAlt} className={PS.THUMB_IMG} loading={FB_VIA_UI.LAZY} />
              </div>
            )}
          </div>
          <div className={TS.BLOG_URL_ROW}>
            <StudioInput value={blogUrl} disabled={isUploaded} title={isUploaded ? t.blogUploadedActionLocked : undefined} onChange={(event) => !isUploaded && setBlogUrl(event.target.value)} placeholder={t.blogUrlPlaceholder} className={cn(PS.CONTROL, S.CONTROL_FLEX, isUploaded && PS.CONTROL_READONLY)} />
            {urlDirty && (
              <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={blogSaveLabel} disabled={saving} className={cn(PS.BTN, PS.BTN_PRIMARY, S.BTN_SHRINK_0)} onClick={() => void saveBlogPatch({ blogUrl, ...(trimmedBlogUrl ? { blogStatus: FB_VIA_SCAN.BLOG_UPLOADED } : {}) })}>
                {saving ? <LoadingIcon className={PS.ICON_3_5_SPIN} /> : <Check className={PS.ICON_3_5} />}
                <span className={S.TRUNCATE}>{blogSaveLabel}</span>
              </Button>
            )}
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              title={t.blogCopyUrl}
              aria-label={t.blogCopyUrl}
              disabled={!trimmedBlogUrl}
              className={cn(TS.BLOG_URL_ICON_BTN, isUploaded && Boolean(trimmedBlogUrl) && PS.POSTED_INTERACTIVE, copiedKey === urlCopyKey && S.BTN_ACTIVE)}
              onClick={() => copy(trimmedBlogUrl, urlCopyKey)}>
              {copiedKey === urlCopyKey ? <CheckCircle2 className={PS.ICON_3_5_COPIED} /> : <Copy className={PS.ICON_3_5} />}
            </Button>
            {Boolean(openableUrl) && (
              <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.blogOpenUrl} aria-label={t.blogOpenUrl} className={cn(TS.BLOG_URL_ICON_BTN, isUploaded && PS.POSTED_INTERACTIVE)} onClick={() => window.open(openableUrl, FB_VIA_UI.TARGET_BLANK, FB_VIA_UI.REL_NOOPENER)}>
                <ArrowUpRight className={PS.ICON_3_5} />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
export function FacebookBlogsTab({
  viaId,
  pageFolder,
  schedule,
  jumpSearchRequest,
  currentLang,
  t,
  onPreviewImage,
  onConsumeJumpSearch,
  onCountsChanged,
}: {
  viaId: string;
  pageFolder: string;
  pageName?: string;
  schedule?: FacebookPageScheduleConfig;
  jumpSearchRequest?: { query: string; nonce: number } | null;
  currentLang: Lang;
  t: FbViaTextSet;
  onPreviewImage: (url: string, galleryUrls?: readonly string[]) => void;
  onConsumeJumpSearch?: () => void;
  onCountsChanged?: () => void;
}) {
  const targetKey = FB_VIA_UI.viaChipCopyKey(viaId, pageFolder);
  const initialQuery = jumpSearchRequest?.query || "";
  const initialBlogsCached = initialQuery
    ? resolveInstantPaginatedPosts(
        viaId,
        pageFolder,
        FB_VIA_ROUTES.postsPaginated(viaId, pageFolder, {
          scope: FB_VIA_SCAN.SCOPE_BLOG,
          page: FB_VIA_PAGINATION.FIRST_PAGE,
          pageSize: FB_VIA_PAGINATION.DEFAULT_PAGE_SIZE,
          blogFilter: FB_VIA_UI.BLOG_FILTER_ALL,
          query: initialQuery,
        }),
        {
          scope: FB_VIA_SCAN.SCOPE_BLOG,
          page: FB_VIA_PAGINATION.FIRST_PAGE,
          pageSize: FB_VIA_PAGINATION.DEFAULT_PAGE_SIZE,
          blogFilter: FB_VIA_UI.BLOG_FILTER_ALL,
          query: initialQuery,
        },
      )
    : getCachedPaginatedPosts(buildInitialBlogsRoute(viaId, pageFolder));
  const initialSlotsCached = getCachedPaginatedPosts(buildInitialBlogSlotsSummaryRoute(viaId, pageFolder));
  const [items, setItems] = useState<FacebookPost[]>(() =>
    initialBlogsCached ? sortBlogPostsNewestFirst(initialBlogsCached.items.filter(hasPostBlogContent)) : [],
  );
  const [page, setPage] = useState<number>(FB_VIA_PAGINATION.FIRST_PAGE);
  const [pageSize, setPageSize] = useState<number>(FB_VIA_PAGINATION.DEFAULT_PAGE_SIZE);
  const [filteredTotal, setFilteredTotal] = useState(() => initialBlogsCached?.totalCount ?? 0);
  const [allTotalCount, setAllTotalCount] = useState(() => initialBlogsCached?.allTotalCount ?? 0);
  const [uploadedCount, setUploadedCount] = useState(() => initialBlogsCached?.blogUploadedTotalCount ?? 0);
  const [notUploadedCount, setNotUploadedCount] = useState(() => initialBlogsCached?.blogNotUploadedTotalCount ?? 0);
  const [allFilteredFolders, setAllFilteredFolders] = useState<string[]>(() => initialBlogsCached?.allFilteredFolderNames ?? []);
  const [allItemsSummary, setAllItemsSummary] = useState<FacebookPostSummaryOption[]>(() => initialBlogsCached?.allItemsSummary ?? []);
  const [allPostSlots, setAllPostSlots] = useState<FacebookPostSummaryOption[]>(() => initialSlotsCached?.allItemsSummary ?? initialBlogsCached?.allItemsSummary ?? []);
  const [checkedFolders, setCheckedFolders] = useState<string[]>([]);
  const [deleteTargets, setDeleteTargets] = useState<FacebookPostSummaryOption[]>([]);
  const [oldCleanupOpen, setOldCleanupOpen] = useState(false);
  const [deletingBlogs, setDeletingBlogs] = useState(false);
  const [reorderTarget, setReorderTarget] = useState<FacebookPostSummaryOption | null>(null);
  const [reordering, setReordering] = useState(false);
  const [reorderEpoch, setReorderEpoch] = useState(0);
  const [loadedKey, setLoadedKey] = useState(() => (initialBlogsCached ? targetKey : ""));
  const [loading, setLoading] = useState(() => !initialBlogsCached);
  const [refreshingList, setRefreshingList] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [blogFilter, setBlogFilter] = useState<"all" | FacebookPostBlogStatus>(FB_VIA_UI.BLOG_FILTER_ALL);
  const [query, setQuery] = useState<string>(() => jumpSearchRequest?.query || "");
  const [searchInputEpoch, setSearchInputEpoch] = useState(0);
  const prevTargetKeyRef = useRef(targetKey);
  const appliedJumpNonceRef = useRef(jumpSearchRequest?.nonce ?? 0);
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const seqRef = useRef(0);
  const load = useCallback(
    async (silent = false, manualRefresh = false) => {
      const seq = ++seqRef.current;
      const blogsRoute = FB_VIA_ROUTES.postsPaginated(viaId, pageFolder, {
        scope: FB_VIA_SCAN.SCOPE_BLOG,
        page,
        pageSize,
        blogFilter,
        query,
      });
      const slotsRoute = FB_VIA_ROUTES.postsPaginated(viaId, pageFolder, {
        scope: FB_VIA_SCAN.SCOPE_POST,
        page: FB_VIA_PAGINATION.FIRST_PAGE,
        pageSize: FB_VIA_PAGINATION.FIRST_PAGE,
        dateFilter: FB_VIA_UI.FILTER_ALL,
      });
      const cachedBlogs = resolveInstantPaginatedPosts(viaId, pageFolder, blogsRoute, {
        scope: FB_VIA_SCAN.SCOPE_BLOG,
        page,
        pageSize,
        blogFilter,
        query,
      });
      const cachedSlots = getCachedPaginatedPosts(slotsRoute);
      if (cachedBlogs && !manualRefresh) {
        setItems(sortBlogPostsNewestFirst(cachedBlogs.items.filter(hasPostBlogContent)));
        setFilteredTotal(cachedBlogs.totalCount);
        setAllTotalCount(cachedBlogs.allTotalCount);
        setUploadedCount(cachedBlogs.blogUploadedTotalCount);
        setNotUploadedCount(cachedBlogs.blogNotUploadedTotalCount);
        setAllFilteredFolders(cachedBlogs.allFilteredFolderNames);
        setAllItemsSummary(cachedBlogs.allItemsSummary);
        setAllPostSlots(cachedSlots ? cachedSlots.allItemsSummary : cachedBlogs.allItemsSummary);
        setLoadedKey(targetKey);
        setLoading(false);
      } else if (!silent && loadedKey !== targetKey) {
        setLoading(true);
      } else if (manualRefresh) {
        setRefreshingList(true);
      }
      setLoadError("");
      try {
        const [data, postScopeSummary] = await Promise.all([
          requestFacebookViaApi<FacebookPaginatedPostsResult>(blogsRoute),
          requestFacebookViaApi<FacebookPaginatedPostsResult>(slotsRoute).catch(() => null),
        ]);
        if (seq !== seqRef.current) return;
        setCachedPaginatedPosts(blogsRoute, data);
        if (postScopeSummary) setCachedPaginatedPosts(slotsRoute, postScopeSummary);
        setItems(sortBlogPostsNewestFirst(data.items.filter(hasPostBlogContent)));
        setFilteredTotal(data.totalCount);
        setAllTotalCount(data.allTotalCount);
        setUploadedCount(data.blogUploadedTotalCount);
        setNotUploadedCount(data.blogNotUploadedTotalCount);
        setAllFilteredFolders(data.allFilteredFolderNames);
        setAllItemsSummary(data.allItemsSummary);
        setAllPostSlots(postScopeSummary ? postScopeSummary.allItemsSummary : data.allItemsSummary);
        if (data.page !== page) setPage(data.page);
        setLoadedKey(targetKey);
      } catch (error) {
        if (seq === seqRef.current) {
          setLoadError(getErrorMessage(error, t.loadError));
          setLoadedKey(targetKey);
        }
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setRefreshingList(false);
        }
      }
    },
    [viaId, pageFolder, page, pageSize, blogFilter, query, targetKey, loadedKey, t.loadError],
  );
  useEffect(() => {
    if (prevTargetKeyRef.current === targetKey) return;
    prevTargetKeyRef.current = targetKey;
    setBlogFilter(FB_VIA_UI.BLOG_FILTER_ALL);
    setQuery("");
    setSearchInputEpoch((value) => value + 1);
    setPage(FB_VIA_PAGINATION.FIRST_PAGE);
    setCheckedFolders([]);
    setDeleteTargets([]);
    setOldCleanupOpen(false);
    setReorderTarget(null);
    setAllPostSlots([]);
    onConsumeJumpSearch?.();
  }, [targetKey, onConsumeJumpSearch]);
  useEffect(() => {
    if (!jumpSearchRequest || jumpSearchRequest.nonce === appliedJumpNonceRef.current) return;
    appliedJumpNonceRef.current = jumpSearchRequest.nonce;
    setBlogFilter(FB_VIA_UI.BLOG_FILTER_ALL);
    setQuery(jumpSearchRequest.query);
    setSearchInputEpoch((value) => value + 1);
    setPage(FB_VIA_PAGINATION.FIRST_PAGE);
    scrollAreaRef.current?.scrollTo({ top: 0 });
  }, [jumpSearchRequest]);
  useEffect(() => {
    if (!allItemsSummary.length && loading) return;
    const validSet = new Set(allItemsSummary.map((item) => item.folderName));
    setCheckedFolders((current) => (current.every((name) => validSet.has(name)) ? current : current.filter((name) => validSet.has(name))));
  }, [allItemsSummary, loading]);
  useEffect(() => {
    void load();
  }, [load]);
  const latestBlogsQueryRef = useRef({ viaId, pageFolder, targetKey, pageSize, blogFilter, query });
  latestBlogsQueryRef.current = { viaId, pageFolder, targetKey, pageSize, blogFilter, query };
  const tryApplyInstantBlogsQuery = useCallback((nextPage: number, nextPageSize: number, nextFilter: "all" | FacebookPostBlogStatus, nextQuery: string) => {
    const cur = latestBlogsQueryRef.current;
    const blogsRoute = FB_VIA_ROUTES.postsPaginated(cur.viaId, cur.pageFolder, {
      scope: FB_VIA_SCAN.SCOPE_BLOG,
      page: nextPage,
      pageSize: nextPageSize,
      blogFilter: nextFilter,
      query: nextQuery,
    });
    const instant = resolveInstantPaginatedPosts(cur.viaId, cur.pageFolder, blogsRoute, {
      scope: FB_VIA_SCAN.SCOPE_BLOG,
      page: nextPage,
      pageSize: nextPageSize,
      blogFilter: nextFilter,
      query: nextQuery,
    });
    if (!instant) return;
    setItems(sortBlogPostsNewestFirst(instant.items.filter(hasPostBlogContent)));
    setFilteredTotal(instant.totalCount);
    setAllTotalCount(instant.allTotalCount);
    setUploadedCount(instant.blogUploadedTotalCount);
    setNotUploadedCount(instant.blogNotUploadedTotalCount);
    setAllFilteredFolders(instant.allFilteredFolderNames);
    setAllItemsSummary(instant.allItemsSummary);
    setLoadedKey(cur.targetKey);
    setLoading(false);
  }, []);
  const handleChangeFilter = useCallback((nextFilter: "all" | FacebookPostBlogStatus) => {
    setBlogFilter(nextFilter);
    tryApplyInstantBlogsQuery(FB_VIA_PAGINATION.FIRST_PAGE, latestBlogsQueryRef.current.pageSize, nextFilter, latestBlogsQueryRef.current.query);
    setPage(FB_VIA_PAGINATION.FIRST_PAGE);
    scrollAreaRef.current?.scrollTo({ top: 0 });
  }, []);
  const handleChangeQuery = useCallback(
    (nextQuery: string) => {
      setQuery(nextQuery);
      tryApplyInstantBlogsQuery(FB_VIA_PAGINATION.FIRST_PAGE, latestBlogsQueryRef.current.pageSize, latestBlogsQueryRef.current.blogFilter, nextQuery);
      setPage(FB_VIA_PAGINATION.FIRST_PAGE);
      scrollAreaRef.current?.scrollTo({ top: 0 });
      onConsumeJumpSearch?.();
    },
    [onConsumeJumpSearch],
  );
  const handleClearQuery = useCallback(() => {
    tryApplyInstantBlogsQuery(FB_VIA_PAGINATION.FIRST_PAGE, latestBlogsQueryRef.current.pageSize, latestBlogsQueryRef.current.blogFilter, "");
    setQuery("");
    setSearchInputEpoch((value) => value + 1);
    setPage(FB_VIA_PAGINATION.FIRST_PAGE);
    scrollAreaRef.current?.scrollTo({ top: 0 });
    onConsumeJumpSearch?.();
  }, [onConsumeJumpSearch]);
  const handlePageSizeChange = useCallback((nextPageSize: number) => {
    setPageSize(nextPageSize);
    setPage(FB_VIA_PAGINATION.FIRST_PAGE);
    tryApplyInstantBlogsQuery(FB_VIA_PAGINATION.FIRST_PAGE, nextPageSize, latestBlogsQueryRef.current.blogFilter, latestBlogsQueryRef.current.query);
    scrollAreaRef.current?.scrollTo({ top: 0 });
  }, [tryApplyInstantBlogsQuery]);
  const handlePageChange = useCallback((nextPage: number) => {
    tryApplyInstantBlogsQuery(nextPage, latestBlogsQueryRef.current.pageSize, latestBlogsQueryRef.current.blogFilter, latestBlogsQueryRef.current.query);
    setPage(nextPage);
    scrollAreaRef.current?.scrollTo({ top: 0 });
  }, []);
  const handleUpdated = useCallback(
    (updated: FacebookPost) => {
      updateCachedPagePostItem(updated);
      setItems((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      void load(true);
    },
    [load],
  );
  const todayKey = getLocalTodayKey();
  const summaryByFolder = useMemo(() => new Map(allItemsSummary.map((item) => [item.folderName, item] as const)), [allItemsSummary]);
  const checkedSet = useMemo(() => new Set(checkedFolders), [checkedFolders]);
  const allFilteredChecked = allFilteredFolders.length > 0 && allFilteredFolders.every((name) => checkedSet.has(name));
  const oldBlogsCount = useMemo(() => filterOldBlogCandidates(allItemsSummary, FB_VIA_UI.OLD_BLOG_MODE_UPLOADED_ONLY, todayKey).length, [allItemsSummary, todayKey]);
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
        title: post.blogTitle || post.folderName,
        status: post.status,
        blogStatus: post.blogStatus,
        scheduledAt: post.scheduledAt,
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
        title: post.blogTitle || post.folderName,
        status: post.status,
        blogStatus: post.blogStatus,
        scheduledAt: post.scheduledAt,
        hasBlog: hasPostBlogContent(post),
        blogTitle: post.blogTitle || "",
      };
      if (!allPostSlots.length) setAllPostSlots(allItemsSummary);
      setReorderTarget(existing);
    },
    [summaryByFolder, allPostSlots.length, allItemsSummary],
  );
  const executeReorderBlog = useCallback(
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
        setReorderEpoch((value) => value + 1);
        const affected = new Set([result.sourceOldFolder, result.sourceNewFolder, result.swappedFolder || ""].filter(Boolean));
        setCheckedFolders((current) => current.filter((name) => !affected.has(name)));
        setReorderTarget(null);
        const fromLabel = FB_VIA_UI.postDisplayTitle(t.postUnitPrefix, result.sourceOldOrder, result.sourceOldFolder);
        const toLabel = FB_VIA_UI.postDisplayTitle(t.postUnitPrefix, result.sourceNewOrder, result.sourceNewFolder);
        toast.success(FB_VIA_UI.withReorderTokens(result.mode === FB_VIA_SCAN.REORDER_MODE_SWAP ? t.reorderDoneSwapToast : t.reorderDoneMoveToast, fromLabel, toLabel));
      } catch (error) {
        toast.error(getErrorMessage(error, t.loadError));
      } finally {
        setReordering(false);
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
      if (!folderNames.length || deletingBlogs) return;
      const removedSet = new Set(folderNames);
      setDeletingBlogs(true);
      try {
        const result = await requestFacebookViaApi<FacebookDeletePostsResult>(FB_VIA_ROUTES.postsBulkDelete(viaId, pageFolder), FB_VIA_ROUTES.METHOD_POST, {
          postFolders: folderNames,
          scope: FB_VIA_SCAN.SCOPE_BLOG,
          hardDelete,
        });
        invalidatePagePosts(viaId, pageFolder);
        await load(true);
        onCountsChanged?.();
        setCheckedFolders((current) => current.filter((name) => !removedSet.has(name)));
        setDeleteTargets([]);
        setOldCleanupOpen(false);
        if (result.deletedCount !== removedSet.size) toast.warning(t.deletePartial + " " + result.deletedCount + "/" + removedSet.size);
        else toast.success(hardDelete ? t.deleteBlogHardDoneToast : t.deleteBlogDoneToast);
      } catch (error) {
        invalidatePagePosts(viaId, pageFolder);
        await load(true);
        onCountsChanged?.();
        setDeleteTargets([]);
        setOldCleanupOpen(false);
        toast.error(getErrorMessage(error, t.loadError));
      } finally {
        setDeletingBlogs(false);
      }
    },
    [deletingBlogs, viaId, pageFolder, load, onCountsChanged, t.deletePartial, t.deleteBlogHardDoneToast, t.deleteBlogDoneToast, t.loadError],
  );
  if (loading || loadedKey !== targetKey) {
    return (
      <div className={PS.LOADING_BOX}>
        <LoadingIcon className={PS.LOADING_ICON} />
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
            <BookOpen className={PS.EMPTY_ICON} />
          </div>
          <p className={PS.EMPTY_TEXT}>{t.noBlogsFound}</p>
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
              { key: FB_VIA_UI.BLOG_FILTER_ALL, label: t.blogFilterAll, count: allTotalCount },
              { key: FB_VIA_UI.BLOG_FILTER_UPLOADED, label: t.blogFilterUploaded, count: uploadedCount },
              { key: FB_VIA_UI.BLOG_FILTER_NOT_UPLOADED, label: t.blogFilterNotUploaded, count: notUploadedCount },
            ].map((item) => (
              <Button
                key={item.key}
                variant={FB_VIA_UI.UNSTYLED}
                type={FB_VIA_UI.TYPE_BUTTON}
                aria-pressed={blogFilter === item.key}
                title={FB_VIA_UI.filterCountLabel(item.label, item.count)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => handleChangeFilter(item.key)}
                className={cn(PS.FILTER_SEG_BASE, blogFilter === item.key ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE)}>
                <span className={S.TRUNCATE}>{item.label}</span>
                <span className={cn(PS.FILTER_COUNT, S.BTN_SHRINK_0)}>{FB_VIA_UI.filterCount(item.count)}</span>
              </Button>
            ))}
          </div>
          {checkedFolders.length > 0 && (
            <div className={PS.POST_BULK_ACTIONS}>
              <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.clearSelection} className={PS.POST_BULK_CLEAR_BTN} disabled={deletingBlogs} onMouseDown={(event) => event.preventDefault()} onClick={() => setCheckedFolders([])}>
                <X className={PS.ICON_3_5} />
                <span className={S.TRUNCATE}>{FB_VIA_UI.deleteCountLabel(t.clearSelection, checkedFolders.length)}</span>
              </Button>
              <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={FB_VIA_UI.deleteCountLabel(t.remove, checkedFolders.length)} className={PS.POST_BULK_DELETE_BTN} disabled={deletingBlogs} onMouseDown={(event) => event.preventDefault()} onClick={openBulkDeleteModal}>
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
              key: FB_VIA_UI.TOOLBAR_KEY_SEARCH,
              node: (
                <div className={TS.BLOG_SEARCH_WRAP}>
                  <StudioInput key={searchInputEpoch} value={query} onChange={(event) => handleChangeQuery(event.target.value)} placeholder={t.blogSearchPlaceholder} className={TS.BLOG_SEARCH_INPUT} deferred />
                  {query.trim() && (
                    <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.clearSearchTitle} aria-label={t.clearSearchTitle} onMouseDown={(event) => event.preventDefault()} onClick={handleClearQuery} className={TS.BLOG_SEARCH_CLEAR_BTN}>
                      <X className={PS.ICON_3_5} />
                    </Button>
                  )}
                </div>
              ),
            },
            {
              key: FB_VIA_UI.TOOLBAR_KEY_SELECT_ALL,
              node: (
                <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} aria-pressed={allFilteredChecked} title={allFilteredChecked ? t.clearSelection : t.selectAll} className={cn(PS.BTN, PS.TOOLBAR_BTN, "!min-w-[106px]", allFilteredChecked && S.BTN_ACTIVE)} disabled={!allFilteredFolders.length || deletingBlogs} onMouseDown={(event) => event.preventDefault()} onClick={toggleSelectAllFiltered}>
                  <span className={S.TRUNCATE}>{allFilteredChecked ? t.clearSelection : t.selectAll}</span>
                </Button>
              ),
            },
            {
              key: FB_VIA_UI.TOOLBAR_KEY_REFRESH,
              node: (
                <Button variant={FB_VIA_UI.UNSTYLED} title={t.refresh} className={cn(PS.BTN, PS.TOOLBAR_BTN)} disabled={refreshingList || deletingBlogs} onClick={() => void load(false, true)}>
                  {refreshingList ? <LoadingIcon className={PS.ICON_3_5_SPIN} /> : <RefreshCw className={PS.ICON_3_5} />}
                  <span className={S.TRUNCATE}>{t.refresh}</span>
                </Button>
              ),
            },
            {
              key: FB_VIA_UI.TOOLBAR_KEY_DELETE_OLD,
              node: (
                <Button
                  variant={FB_VIA_UI.UNSTYLED}
                  type={FB_VIA_UI.TYPE_BUTTON}
                  title={oldBlogsCount > 0 ? FB_VIA_UI.deleteCountLabel(t.deleteOldBlogsBtn, oldBlogsCount) : t.deleteOldBlogsBtn}
                  className={cn(PS.BTN, PS.TOOLBAR_BTN, oldCleanupOpen && S.BTN_ACTIVE)}
                  disabled={deletingBlogs}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setOldCleanupOpen(true)}>
                  <Trash2 className={S.ICON_3_5_ROSE_SHRINK} />
                  <span className={S.TRUNCATE}>{oldBlogsCount > 0 ? FB_VIA_UI.deleteCountLabel(t.deleteOldBlogsBtn, oldBlogsCount) : t.deleteOldBlogsBtn}</span>
                </Button>
              ),
            },
          ]}
        />
      </div>
      <div ref={scrollAreaRef} className={PS.SCROLL_AREA}>
        {!items.length ? (
          <div className={PS.EMPTY_BOX}>
            <div className={PS.EMPTY_ICON_WRAP}>
              <BookOpen className={PS.EMPTY_ICON} />
            </div>
            <p className={PS.EMPTY_TEXT}>{t.noBlogsMatch}</p>
          </div>
        ) : (
          <div className={TS.BLOG_GRID}>
            {items.map((post) => (
              <BlogCard
                key={`${post.id}::${reorderEpoch}`}
                post={post}
                t={t}
                currentLang={currentLang}
                isChecked={checkedSet.has(post.folderName)}
                deleting={deletingBlogs}
                reordering={reordering}
                onToggleCheck={toggleCheckFolder}
                onOpenReorder={openReorderSingle}
                onDeleteSingle={openDeleteSingle}
                onUpdated={handleUpdated}
                onPreviewImage={onPreviewImage}
              />
            ))}
          </div>
        )}
      </div>
      <FacebookPaginationBar page={page} pageSize={pageSize} totalCount={filteredTotal} t={t} onPageChange={handlePageChange} onPageSizeChange={handlePageSizeChange} />
      <FacebookSelectedPostsDeleteModal targets={deleteTargets} scope={FB_VIA_SCAN.SCOPE_BLOG} deleting={deletingBlogs} t={t} onClose={() => !deletingBlogs && setDeleteTargets([])} onConfirm={(folders, hard) => void executeDeleteFolders(folders, hard)} />
      <FacebookOldItemsCleanupModal isOpen={oldCleanupOpen} scope={FB_VIA_SCAN.SCOPE_BLOG} allItems={allItemsSummary} todayKey={todayKey} deleting={deletingBlogs} t={t} onClose={() => !deletingBlogs && setOldCleanupOpen(false)} onConfirm={(folders, hard) => void executeDeleteFolders(folders, hard)} />
      <FacebookPostReorderModal target={reorderTarget} allSlots={allPostSlots.length ? allPostSlots : allItemsSummary} schedule={schedule} reordering={reordering} t={t} onClose={() => !reordering && setReorderTarget(null)} onConfirm={(sourceFolder, targetOrder) => void executeReorderBlog(sourceFolder, targetOrder)} />
    </div>
  );
}
const parseRuleLines = (rulesText: string): string[] =>
  rulesText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.replace(/^[-–—•*]+\s*/, "").trim())
    .filter(Boolean);
export function FacebookWritingRulesTab({ currentLang, t }: { currentLang: Lang; t: FbViaTextSet }) {
  const initialRules = getCachedWritingRules();
  const [savedRules, setSavedRules] = useState<FacebookWebWritingRules | null>(() => initialRules);
  const [title, setTitle] = useState<string>(() => initialRules?.title ?? FB_DEFAULT_WEB_WRITING_RULES.TITLE);
  const [intro, setIntro] = useState<string>(() => initialRules?.intro ?? FB_DEFAULT_WEB_WRITING_RULES.INTRO);
  const [rulesText, setRulesText] = useState<string>(() => initialRules?.rulesText ?? FB_DEFAULT_WEB_WRITING_RULES.RULES_TEXT);
  const [loading, setLoading] = useState(() => !initialRules);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const { copiedKey, copyText } = useClipboardFeedback({ duration: CLIPBOARD_FEEDBACK.SHORT_DURATION_MS, language: currentLang });
  const loadRules = useCallback(async () => {
    const cached = getCachedWritingRules();
    if (!cached) setLoading(true);
    setLoadError("");
    try {
      const data = await requestFacebookViaApi<FacebookWebWritingRules>(FB_VIA_ROUTES.WEB_WRITING_RULES);
      setCachedWritingRules(data);
      setSavedRules(data);
      setTitle(data.title);
      setIntro(data.intro);
      setRulesText(data.rulesText);
    } catch (error) {
      if (!cached) setLoadError(getErrorMessage(error, t.loadError));
    } finally {
      setLoading(false);
    }
  }, [t.loadError]);
  useEffect(() => {
    void loadRules();
  }, [loadRules]);
  const copy = (value: string, key: string) => {
    if (!value.trim()) return;
    void copyText(value, key, t.copied);
  };
  const isEn = currentLang === FB_VIA_UI.LANG_EN;
  const shownTitle = isEn && title.trim() === FB_DEFAULT_WEB_WRITING_RULES.TITLE.trim() ? FB_DEFAULT_WEB_WRITING_RULES_EN.TITLE : title;
  const shownIntro = isEn && intro.trim() === FB_DEFAULT_WEB_WRITING_RULES.INTRO.trim() ? FB_DEFAULT_WEB_WRITING_RULES_EN.INTRO : intro;
  const shownRulesText = isEn && rulesText.trim() === FB_DEFAULT_WEB_WRITING_RULES.RULES_TEXT.trim() ? FB_DEFAULT_WEB_WRITING_RULES_EN.RULES_TEXT : rulesText;
  const parsedItems = useMemo(() => parseRuleLines(shownRulesText), [shownRulesText]);
  const fullCopyText = useMemo(() => [shownTitle.trim(), shownIntro.trim(), shownRulesText.trim()].filter(Boolean).join("\n"), [shownTitle, shownIntro, shownRulesText]);
  const isDirty = Boolean(savedRules && (title.trim() !== savedRules.title.trim() || intro.trim() !== savedRules.intro.trim() || rulesText.trim() !== savedRules.rulesText.trim()));
  const handleSave = async () => {
    if (saving || !rulesText.trim()) return;
    setSaving(true);
    try {
      const updated = await requestFacebookViaApi<FacebookWebWritingRules>(FB_VIA_ROUTES.WEB_WRITING_RULES, FB_VIA_ROUTES.METHOD_PUT, { title, intro, rulesText });
      setCachedWritingRules(updated);
      setSavedRules(updated);
      setTitle(updated.title);
      setIntro(updated.intro);
      setRulesText(updated.rulesText);
      toast.success(t.rulesSavedToast);
    } catch (error) {
      toast.error(getErrorMessage(error, t.loadError));
    } finally {
      setSaving(false);
    }
  };
  const handleResetDefault = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const updated = await requestFacebookViaApi<FacebookWebWritingRules>(FB_VIA_ROUTES.WEB_WRITING_RULES, FB_VIA_ROUTES.METHOD_PUT, {
        title: FB_DEFAULT_WEB_WRITING_RULES.TITLE,
        intro: FB_DEFAULT_WEB_WRITING_RULES.INTRO,
        rulesText: FB_DEFAULT_WEB_WRITING_RULES.RULES_TEXT,
      });
      setCachedWritingRules(updated);
      setSavedRules(updated);
      setTitle(updated.title);
      setIntro(updated.intro);
      setRulesText(updated.rulesText);
      toast.success(t.rulesResetToast);
    } catch (error) {
      toast.error(getErrorMessage(error, t.loadError));
    } finally {
      setSaving(false);
    }
  };
  if (loading) {
    return (
      <div className={PS.LOADING_BOX}>
        <LoadingIcon className={PS.LOADING_ICON} />
      </div>
    );
  }
  if (loadError) {
    return (
      <div className={PS.ERROR_BOX}>
        <span>{loadError}</span>
        <Button variant={FB_VIA_UI.UNSTYLED} title={t.retry} className={PS.BTN} onClick={() => void loadRules()}>
          <span className={S.TRUNCATE}>{t.retry}</span>
        </Button>
      </div>
    );
  }
  const allCopyKey = FB_VIA_UI.rulesCopyKey("all");
  const updatedTimeLabel = savedRules?.updatedAt ? FB_VIA_UI.formatViaTimestamp(savedRules.updatedAt, true) : "";
  return (
    <div className={TS.SCROLL_PANEL}>
      <div className={TS.RULES_LAYOUT}>
        <div className={TS.RULES_CARD}>
          <div className={TS.RULES_CARD_HEAD}>
            <div className={TS.RULES_TITLE_COL}>
              <h3 className={TS.RULES_CARD_TITLE}>
                <ShieldCheck className={S.ICON_4_PURPLE} />
                <span className={S.TRUNCATE}>{shownTitle.trim() || t.rulesPreviewTitle}</span>
                <span className={S.COUNT_PILL}>{parsedItems.length}</span>
              </h3>
              <p className={TS.RULES_CARD_SUB}>{t.rulesPreviewSub}</p>
            </div>
            <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.rulesCopyAllBtn} disabled={!fullCopyText} className={cn(PS.BTN, copiedKey === allCopyKey && S.BTN_ACTIVE)} onClick={() => copy(fullCopyText, allCopyKey)}>
              {copiedKey === allCopyKey ? <CheckCircle2 className={S.ICON_3_5_COPIED} /> : <Copy className={S.ICON_3_5} />}
              <span className={S.TRUNCATE}>{t.rulesCopyAllBtn}</span>
            </Button>
          </div>
          {shownIntro.trim() && <div className={TS.RULES_INTRO_BANNER}>{shownIntro.trim()}</div>}
          <div className={TS.RULES_ITEMS_LIST}>
            {parsedItems.map((ruleItem, index) => {
              const itemKey = FB_VIA_UI.rulesCopyKey(String(index));
              const isItemCopied = copiedKey === itemKey;
              return (
                <div
                  key={`${index}-${ruleItem.slice(0, 24)}`}
                  role={FB_VIA_UI.ROLE_BUTTON}
                  tabIndex={0}
                  title={t.clickRowToCopyHint}
                  onClick={() => copy(ruleItem, itemKey)}
                  onKeyDown={(event) => (event.key === FB_VIA_UI.KEY_ENTER || event.key === FB_VIA_UI.KEY_SPACE ? (event.preventDefault(), copy(ruleItem, itemKey)) : undefined)}
                  className={cn(TS.RULES_ITEM_ROW, isItemCopied && TS.BRAND_COPY_ROW_ACTIVE)}>
                  <div className={TS.RULES_ITEM_LEFT}>
                    <span className={TS.RULES_ITEM_NUM}>{FB_VIA_UI.pad2(index + 1)}</span>
                    <p className={TS.RULES_ITEM_TEXT}>{ruleItem}</p>
                  </div>
                  {isItemCopied ? <CheckCircle2 className={S.ICON_3_5_COPIED} /> : <Copy className={S.ICON_3_5_SLATE} />}
                </div>
              );
            })}
          </div>
          <div className={TS.RULES_FOOTER_NOTE}>
            <span className={isDirty ? TS.RULES_DIRTY_BADGE : TS.RULES_SYNC_BADGE}>
              {isDirty ? <Clock className={S.ICON_3_5_AMBER} /> : <CheckCircle2 className={S.ICON_3_5_EMERALD} />}
              <span>{isDirty ? t.rulesDirtyBadge : t.rulesSyncedBadge}</span>
            </span>
            {updatedTimeLabel && (
              <span className={S.VIA_CHIP_MONO}>
                {FB_VIA_UI.specChip(t.rulesUpdatedPrefix, updatedTimeLabel)}
              </span>
            )}
          </div>
        </div>
        <div className={TS.RULES_CARD}>
          <div className={TS.RULES_CARD_HEAD}>
            <div className={TS.RULES_TITLE_COL}>
              <h3 className={TS.RULES_CARD_TITLE}>
                <FileText className={S.ICON_4_PURPLE} />
                <span className={S.TRUNCATE}>{t.rulesEditorTitle}</span>
              </h3>
              <p className={TS.RULES_CARD_SUB}>{t.rulesEditorSub}</p>
            </div>
          </div>
          <div className={TS.RULES_EDITOR_FIELDS}>
            <label className={S.FIELD}>
              <span className={S.FIELD_HEAD}>{t.rulesTitleFieldLabel}</span>
              <StudioInput value={shownTitle} onChange={(event) => setTitle(event.target.value)} className={PS.CONTROL} />
            </label>
            <label className={S.FIELD}>
              <span className={S.FIELD_HEAD}>{t.rulesIntroFieldLabel}</span>
              <StudioInput value={shownIntro} onChange={(event) => setIntro(event.target.value)} className={PS.CONTROL} />
            </label>
            <label className={TS.RULES_TEXTAREA_FIELD}>
              <span className={S.FIELD_HEAD}>{t.rulesListFieldLabel}</span>
              <StudioTextarea rows={10} value={shownRulesText} onChange={(event) => setRulesText(event.target.value)} className={cn(PS.CONTROL, TS.RULES_TEXTAREA_CONTROL)} />
            </label>
          </div>
          <div className={TS.RULES_FOOTER_NOTE}>
            <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.rulesResetBtn} disabled={saving} className={PS.BTN} onClick={() => void handleResetDefault()}>
              <RotateCcw className={PS.ICON_3_5} />
              <span className={S.TRUNCATE}>{t.rulesResetBtn}</span>
            </Button>
            <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={saving ? t.working : t.rulesSaveBtn} disabled={saving || !rulesText.trim() || !isDirty} className={cn(PS.BTN, PS.BTN_PRIMARY, PS.BTN_SAVE)} onClick={() => void handleSave()}>
              {saving ? <LoadingIcon className={PS.ICON_3_5_SPIN} /> : <Check className={PS.ICON_3_5} />}
              <span className={S.TRUNCATE}>{saving ? t.working : t.rulesSaveBtn}</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
