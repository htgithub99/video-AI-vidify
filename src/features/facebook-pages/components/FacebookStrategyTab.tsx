import { LinkTime, LinkTimeTrigger } from "./ScanEvidence.js";
import { scanGroups, uniqueTargets, dueAt, movement, scanKey, type ScanFilter } from "../lib/smartScan.js";
import { FacebookAnalysisOptionsModal } from "./FacebookAnalysisOptionsModal.js";
import { FacebookCommentReplyModal } from "./FacebookCommentReplyModal.js";
import {
  readOpenCommentReplyModal,
  writeOpenCommentReplyModal,
} from "../lib/commentReplyDraftStorage.js";
import { relatedHistory } from "../lib/pageStoryHistory.js";
import { buildAllGrowthModeBriefs, strategyBrief } from "../lib/strategyBrief.js";
import { strategyScope, useStrategyPreference } from "../hooks/useStrategyPreference.js";
import { growthModes } from "../lib/pageAnalysisOptions.js";
import { LayoutLibrary } from "./PhotoLayouts.js";
import { MarketingDashboard } from "./MarketingDashboard";
import { budgetLabel, linkBudget } from "../lib/linkAccounting.js";
import { pageAudience } from "../lib/pageAudience.js";
import { vnPlanDate } from "../lib/pageAnalysisOptions.js";
import { decision, isLink, stageLimit } from "../lib/marketingAnalytics";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { toast } from "sonner";
import { Activity, AlertTriangle, ArrowUpRight, BarChart3, Check, CheckCircle2, Clock, Copy, ExternalLink, Eye, FileText, Filter, Flame, Heart, HelpCircle, Image as ImageIcon, KeyRound, Link2, Lock, MessageCircle, MessageSquareReply, RefreshCw, Rocket, Share2, ShieldAlert, ShieldCheck, SlidersHorizontal, Sparkles, Trash2, TrendingUp, Unlock, Users, X, type LucideIcon } from "lucide-react";
import { localizeCommentSignal } from "../lib/commentSignals.js";
import { LoadingIcon } from "../../../components/common/LoadingIcon.js";
import { Button } from "../../../components/ui/Button.js";
import { Modal } from "../../../components/ui/Modal.js";
import { StudioInput } from "../../../components/ui/Studio.js";
import { CLIPBOARD_FEEDBACK } from "../../../constants/clipboardFeedback.js";
import { FB_POST_STYLES as PS, FB_STRATEGY_CONSTANTS, FB_STRATEGY_STYLES as SS, FB_VIA_PAGINATION, FB_VIA_ROUTES, FB_VIA_SCAN, FB_VIA_STYLES as S, FB_VIA_UI, type FbViaTextSet } from "../../../constants/facebookVia.js";
import { useClipboardFeedback } from "../../../hooks/useClipboardFeedback.js";
import type { Lang } from "../../../lib/lang.js";
import { getPagination } from "../../../lib/pagination.js";
import { cn } from "../../../lib/utils.js";
import type { FacebookBatchFetchMetricsInput, FacebookBatchFetchMetricsResult, FacebookFetchPageFollowersResult, FacebookFetchPostMetricsResult, FacebookWebWritingRules, PageGrowthMode, PageDevelopment, FacebookMetricsScanRange, FacebookPage, FacebookPost, FacebookPostMetrics } from "../../../types/facebookVia";
import { getErrorMessage } from "../../../utils/errorUtils.js";
import { type AiPlanFreshnessLabels, analyzeFacebookPageStrategy, describeMetricsScannedAgo, describePostPublishedTime, filterPeriodPostsForScanModal, hasTrackedPostMetrics, resolveDefaultMetricsScanRange, type FacebookPageStrategyReport } from "../lib/facebookPageStrategyEngine.js";
import { requestFacebookViaApi } from "../services/facebookViaApi";
import { loadDevelopment, getCachedStrategyBundle, setCachedStrategyBundle, updateCachedPagePostItem } from "../services/facebookPagePrefetch.js";
import { FacebookPaginationBar } from "./FacebookPaginationBar.js";

type StrategySubview =
  | typeof FB_STRATEGY_CONSTANTS.SUBVIEW_OVERVIEW
  | typeof FB_STRATEGY_CONSTANTS.SUBVIEW_METRICS
  | typeof FB_STRATEGY_CONSTANTS.SUBVIEW_INSIGHTS;

type MetricsSyncFilter =
  | typeof FB_STRATEGY_CONSTANTS.SYNC_FILTER_ALL
  | typeof FB_STRATEGY_CONSTANTS.SYNC_FILTER_POSTED
  | typeof FB_STRATEGY_CONSTANTS.SYNC_FILTER_MISSING;

const resolveHttpUrl = (rawUrl: string): string => {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : /^[a-z0-9.-]+\.[a-z]{2,}\//i.test(trimmed) ? `https://${trimmed}` : "";
  if (!withScheme) return "";
  try {
    const parsed = new URL(withScheme);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : "";
  } catch {
    return "";
  }
};

const hasAnyPostMetric = (metrics: FacebookPostMetrics): boolean => hasTrackedPostMetrics(metrics);

interface SyncListColumnLayout {
  badgeGridTemplate: string;
  showOriginSlot: boolean;
  showSourceSlot: boolean;
  showLinkTimeSlot: boolean;
  showViewsSlot: boolean;
  showHijackSlot: boolean;
}

const RECOGNIZED_METRIC_SOURCES = new Set<string>([
  FB_VIA_UI.METRICS_SOURCE_GRAPH_API,
  FB_VIA_UI.METRICS_SOURCE_SCANNER_CHROME,
  FB_VIA_UI.METRICS_SOURCE_CDP,
  FB_VIA_UI.METRICS_SOURCE_PUBLIC,
  FB_VIA_UI.METRICS_SOURCE_MANUAL,
]);

const hasPostOriginBadge = (post: FacebookPost): boolean =>
  post.contentKind !== FB_VIA_SCAN.CONTENT_VIDEO && !post.publishedWithoutImage && post.assets.length > 0;

const formatCompactMetricCount = (value: number): string => {
  if (!Number.isFinite(value) || value < 0) return "0";
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (value >= 10_000) {
    return `${(value / 1_000).toFixed(value >= 100_000 ? 0 : 1).replace(/\.0$/, "")}K`;
  }
  return value.toLocaleString("en-US");
};

const buildSyncListColumnLayout = (rows: readonly FacebookPost[], isEn: boolean): SyncListColumnLayout => {
  const hasScheduledTime = rows.some(
    (item) => item.status !== FB_VIA_UI.STATUS_POSTED && Boolean(item.postedAt || item.scheduledAt),
  );
  const showOriginSlot = rows.some(hasPostOriginBadge);
  const showSourceSlot = rows.some((item) => RECOGNIZED_METRIC_SOURCES.has(String(item.metrics.source ?? "")));
  const showLinkTimeSlot = rows.some((item) => item.status === FB_VIA_UI.STATUS_POSTED);
  const showViewsSlot = rows.some((item) => (item.metrics.views || item.metrics.reach) > 0);
  const showHijackSlot = rows.some((item) => item.status === FB_VIA_UI.STATUS_POSTED && !isLink(item));

  const badgeTracks: string[] = [
    "48px",
    hasScheduledTime ? "138px" : "114px",
    "minmax(112px, 164px)",
    ...(showOriginSlot ? [isEn ? "minmax(112px, 156px)" : "minmax(120px, 182px)"] : []),
    ...(showSourceSlot ? [isEn ? "114px" : "88px"] : []),
    ...(showLinkTimeSlot ? ["minmax(114px, 1fr)"] : []),
  ];

  return {
    badgeGridTemplate: badgeTracks.join(" "),
    showOriginSlot,
    showSourceSlot,
    showLinkTimeSlot,
    showViewsSlot,
    showHijackSlot,
  };
};

const STRATEGY_MODE_ICONS: Record<PageGrowthMode, LucideIcon> = {
  auto: SlidersHorizontal,
  launch: Rocket,
  recovery: RefreshCw,
  growth: TrendingUp,
  traffic: ExternalLink,
  steady: ShieldCheck,
  link_push: Link2,
};

const formatShortDayMonth = (iso: string | null): string => {
  if (!iso) return FB_VIA_UI.DASH;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return FB_VIA_UI.DASH;
  return FB_VIA_UI.shortDayLabel(FB_VIA_UI.pad2(parsed.getDate()), FB_VIA_UI.pad2(parsed.getMonth() + 1));
};

export function FacebookBatchMetricsScanModal({
  shortcut,en,now,
  scope,
  isOpen,
  posts,
  postWeaponsByFolder,
  hasGraphToken,
  scanning,
  t,
  onClose,
  onPostUpdated,
  onConfirmScan,
}: {
  scope: string;
  shortcut?: ScanFilter; en:boolean; now:number;
  isOpen: boolean;
  posts: readonly FacebookPost[];
  postWeaponsByFolder: FacebookPageStrategyReport["postWeaponsByFolder"];
  hasGraphToken: boolean;
  scanning: boolean;
  t: FbViaTextSet;
  onClose: () => void;
  onPostUpdated: (updated: FacebookPost) => void;
  onConfirmScan: (input: FacebookBatchFetchMetricsInput) => void;
}) {
  const defaultRange = useMemo(() => resolveDefaultMetricsScanRange(posts), [posts]);
  const [selectedRange, setSelectedRange] = useStrategyPreference<FacebookMetricsScanRange>(
    scope, "scanRange", defaultRange, v => ["7d","14d","30d"].includes(String(v)));
  const [scanFilter, setScanFilter] = useStrategyPreference<ScanFilter>(
    scope, "scanFilter", "smart", v => ["smart","due","growing","linked","all","unscanned","missingUrl"].includes(String(v)));
  const [modalPage, setModalPage] = useState<number>(FB_VIA_PAGINATION.FIRST_PAGE);
  const [draftUrls, setDraftUrls] = useState<Record<string, string>>({});
  const [rowBusyFolder, setRowBusyFolder] = useState<string>("");
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      if(shortcut){setScanFilter(shortcut);setSelectedRange('30d');}
      setModalPage(FB_VIA_PAGINATION.FIRST_PAGE);
      setDraftUrls({});
      setRowBusyFolder("");
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, posts, shortcut, setScanFilter, setSelectedRange]);

  const rangeTabs = useMemo(
    () =>
      (
        [
          { key: FB_STRATEGY_CONSTANTS.SCAN_RANGE_7D, label: t.scanRange7dTitle, tip: t.scanRange7dSub },
          { key: FB_STRATEGY_CONSTANTS.SCAN_RANGE_14D, label: t.scanRange14dTitle, tip: t.scanRange14dSub },
          { key: FB_STRATEGY_CONSTANTS.SCAN_RANGE_30D, label: t.scanRange30dTitle, tip: t.scanRange30dSub },
        ] as const
      ).map((tab) => ({
        ...tab,
        count: filterPeriodPostsForScanModal(posts, tab.key, { referenceNowMs:now }).length,
      })),
    [
      posts,
      now,
      t.scanRange7dTitle,
      t.scanRange7dSub,
      t.scanRange14dTitle,
      t.scanRange14dSub,
      t.scanRange30dTitle,
      t.scanRange30dSub,
    ],
  );

  const allPeriodPosts = useMemo(
    () => filterPeriodPostsForScanModal(posts, selectedRange, { referenceNowMs:now }),
    [posts, selectedRange,now],
  );
  // Keep rows in their saved group until blur saves the URL, so typing never unmounts the input.
  const groups = useMemo(()=>scanGroups(allPeriodPosts,now),[allPeriodPosts,now]);
  const visiblePeriodPosts = useMemo(() => groups[scanFilter].map(post =>
    Object.prototype.hasOwnProperty.call(draftUrls, post.folderName)
      ? { ...post, postUrl: draftUrls[post.folderName] }
      : post
  ), [groups, scanFilter, draftUrls]);
  const readyToScanPosts = useMemo(
    () => uniqueTargets(visiblePeriodPosts),
    [visiblePeriodPosts],
  );
  const filters = [
    { key: "smart", label: en ? "Smart scan" : "Quét thông minh", tip: en ? "Due, unmeasured or growing" : "Đến mốc, chưa đo hoặc đang tăng" },
    { key: "due", label: en ? "Due" : "Đến mốc", tip: "1h · 6h · 24h · 72h · 7d" },
    { key: "growing", label: en ? "Growing" : "Đang tăng", tip: en ? "Growing, last measured 1–24h ago" : "Tương tác tăng, đo cách đây 1–24h" },
    { key: "linked", label: en ? "Linked" : "Có link", tip: en ? "Posts with web links" : "Bài gắn link web" },
    { key: "all", label: t.scanModeRefreshAllTitle, tip: t.scanModeRefreshAllDesc },
    { key: "unscanned", label: t.scanModeOnlyMissingTitle, tip: t.scanModeOnlyMissingDesc },
    { key: "missingUrl", label: en ? "No URL" : "Thiếu URL", tip: t.scanNoUrlDesc },
  ] as const;

  const { page: safeModalPage, start: rowStart, end: rowEnd } = getPagination(
    visiblePeriodPosts.length,
    modalPage,
    FB_STRATEGY_CONSTANTS.SCAN_MODAL_PAGE_SIZE,
  );
  const pagedPeriodPosts = visiblePeriodPosts.slice(rowStart, rowEnd);

  const handleRowBlurSave = async (post: FacebookPost) => {
    if (scanning || rowBusyFolder) return;
    if (!Object.prototype.hasOwnProperty.call(draftUrls, post.folderName)) return;
    const cleanUrl = draftUrls[post.folderName].trim();
    const originalPost = posts.find((item) => item.folderName === post.folderName);
    if (!originalPost || cleanUrl === originalPost.postUrl.trim()) return;
    try {
      const updated = await requestFacebookViaApi<FacebookPost>(
        FB_VIA_ROUTES.postItem(post.viaId, post.id),
        FB_VIA_ROUTES.METHOD_PUT,
        { postUrl: cleanUrl },
      );
      onPostUpdated(updated);
    } catch (error) {
      toast.error(getErrorMessage(error, t.loadError));
    }
  };

  const handleRowSingleScan = async (post: FacebookPost) => {
    const cleanUrl = post.postUrl.trim();
    if (!scanKey(cleanUrl) || scanning || Boolean(rowBusyFolder)) return;
    setRowBusyFolder(post.folderName);
    try {
      const result = await requestFacebookViaApi<FacebookFetchPostMetricsResult>(
        FB_VIA_ROUTES.postFetchMetrics(post.viaId, post.id),
        FB_VIA_ROUTES.METHOD_POST,
        { postUrl: cleanUrl },
      );
      onPostUpdated(result.post);
      setDraftUrls((prev) => {
        const next = { ...prev };
        delete next[post.folderName];
        return next;
      });
      toast.success(
        result.source === FB_VIA_UI.METRICS_SOURCE_GRAPH_API
          ? t.fetchMetricsSuccessGraph
          : result.source === FB_VIA_UI.METRICS_SOURCE_SCANNER_CHROME
            ? t.fetchMetricsSuccessCdp
            : t.fetchMetricsSuccessPublic,
      );
    } catch (error) {
      toast.error(getErrorMessage(error, t.loadError));
    } finally {
      setRowBusyFolder("");
    }
  };

  const isBusy = scanning || Boolean(rowBusyFolder);

  const activeFilterTip = filters.find((item) => item.key === scanFilter)?.tip ?? "";

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !isBusy && onClose()}
      maxWidth={FB_VIA_UI.MODAL_3XL}
      title={
        <div className={S.MODAL_TITLE_WRAP}>
          <div className={S.MODAL_TITLE_ICON}>
            <RefreshCw className={S.ICON_4} />
          </div>
          <div className={S.MIN_W_0_LEFT}>
            <span className={S.MODAL_TITLE_TEXT}>{t.scanModalTitle}</span>
            <p className={S.MODAL_TITLE_SUB}>{t.scanModalSubtitle}</p>
          </div>
        </div>
      }>
      <div className={S.MODAL_FORM_SHELL}>
        <div className={SS.SCAN_MODAL_BODY}>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className={PS.FILTER_GROUP}>
                {rangeTabs.map((tab) => {
                  const active = selectedRange === tab.key;
                  return (
                    <Button
                      key={tab.key}
                      variant={FB_VIA_UI.UNSTYLED}
                      type={FB_VIA_UI.TYPE_BUTTON}
                      aria-pressed={active}
                      disabled={isBusy}
                      title={tab.tip}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        setSelectedRange(tab.key);
                        setModalPage(FB_VIA_PAGINATION.FIRST_PAGE);
                      }}
                      className={cn(PS.FILTER_SEG_BASE, active ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE)}>
                      <span className={S.TRUNCATE}>{tab.label}</span>
                      <span className={PS.FILTER_COUNT}>{FB_VIA_UI.filterCount(tab.count)}</span>
                    </Button>
                  );
                })}
              </div>

              <div className="box-border inline-flex h-10 min-h-[40px] max-h-[40px] flex-1 min-w-[200px] items-center gap-2 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-3.5 text-xs font-semibold text-[var(--studio-text-secondary)] overflow-hidden">
                <Filter className="h-3.5 w-3.5 text-[var(--studio-accent)] shrink-0" aria-hidden="true" />
                <span className={S.TRUNCATE}>{activeFilterTip}</span>
              </div>
            </div>

            <div role="group" aria-label={en ? "Scan filters" : "Bộ lọc bài quét"} className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {filters.map(({ key, label, tip }) => {
                const active = scanFilter === key;
                return (
                  <Button
                    key={key}
                    variant={FB_VIA_UI.UNSTYLED}
                    type={FB_VIA_UI.TYPE_BUTTON}
                    aria-pressed={active}
                    disabled={isBusy}
                    title={tip}
                    onClick={() => {
                      setScanFilter(key);
                      setModalPage(FB_VIA_PAGINATION.FIRST_PAGE);
                    }}
                    className={cn(
                      S.BTN,
                      "box-border !h-10 !min-h-[40px] !max-h-[40px] w-full justify-center px-3 !gap-1.5",
                      active && S.BTN_ACTIVE,
                    )}>
                    <span className={S.TRUNCATE}>{label}</span>
                    <span className={cn(PS.FILTER_COUNT, "shrink-0")}>{FB_VIA_UI.filterCount(groups[key].length)}</span>
                  </Button>
                );
              })}
            </div>
          </div>

          <div className={SS.SCAN_LIST_BOX}>
            {pagedPeriodPosts.length === 0 ? (
              <div className={SS.SCAN_EMPTY_BOX}>
                <div className={S.DELETE_HINT}>{!allPeriodPosts.length ? t.scanPreviewEmptyRange : scanFilter === "missingUrl" ? t.scanNoUrlEmpty : scanFilter==="unscanned"?t.scanNoUnmeasured:en?"No matching posts":"Không có bài phù hợp"}</div>
                {!allPeriodPosts.length && selectedRange !== FB_STRATEGY_CONSTANTS.SCAN_RANGE_30D && (
                  <Button
                    variant={FB_VIA_UI.UNSTYLED}
                    type={FB_VIA_UI.TYPE_BUTTON}
                    title={t.scanJumpPasteLinkBtn}
                    disabled={isBusy}
                    onClick={() => {
                      setSelectedRange(FB_STRATEGY_CONSTANTS.SCAN_RANGE_30D);
                      setScanFilter("all");
                      setModalPage(FB_VIA_PAGINATION.FIRST_PAGE);
                    }}
                    className={SS.STAT_JUMP_BTN}>
                    <span>{t.scanJumpPasteLinkBtn}</span>
                  </Button>
                )}
              </div>
            ) : (
              <div className={SS.SCAN_ROWS_STACK}>
                {pagedPeriodPosts.map((post) => {
                  const codeStr = String(post.order).padStart(FB_VIA_SCAN.REORDER_PAD_DIGITS, "0");
                  const weapon = postWeaponsByFolder[post.folderName];
                  const dateShort = formatShortDayMonth(post.postedAt || post.scheduledAt);
                  const hasStats = hasTrackedPostMetrics(post.metrics);
                  const hasUrl = Boolean(scanKey(post.postUrl));
                  const openableRowUrl = resolveHttpUrl(post.postUrl);
                  const isRowScanning = rowBusyFolder === post.folderName;
                  const dueLabel = dueAt(post, now);
                  const speedPerHour = movement(post, now).perHour;
                  const hasLiveTag = Boolean(dueLabel) || (speedPerHour != null && speedPerHour > 0);
                  return (
                    <div
                      key={post.id}
                      className={cn(SS.SCAN_ROW, "sm:!grid-cols-[232px_minmax(0,1fr)_auto]", hasUrl && SS.SCAN_ROW_HAS_LINK)}>
                      <div className={SS.SCAN_ROW_META} title={post.caption || post.blogTitle}>
                        <span className={SS.SCAN_ROW_CODE}>{`#${codeStr}`}</span>
                        <span className={SS.SCAN_ROW_DATE}>{dateShort}</span>
                        {dueLabel && (
                          <span className="rounded-md border border-amber-500/40 bg-amber-500/12 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-amber-500 shrink-0">
                            {dueLabel}
                          </span>
                        )}
                        {speedPerHour != null && speedPerHour > 0 && (
                          <span className="rounded-md border border-emerald-500/35 bg-emerald-500/12 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-emerald-500 shrink-0">
                            {`+${speedPerHour}/h`}
                          </span>
                        )}
                        {!hasLiveTag && weapon && (
                          <span
                            className={cn(SS.SYNC_WEAPON_TAG, "min-w-0 !shrink overflow-hidden")}
                            title={weapon.name && weapon.name !== weapon.shortTag ? `${weapon.shortTag} · ${weapon.name}` : weapon.shortTag}>
                            <span className={S.TRUNCATE}>{weapon.shortTag}</span>
                          </span>
                        )}
                      </div>

                      <StudioInput
                        value={post.postUrl}
                        disabled={isBusy}
                        spellCheck={false}
                        autoComplete={FB_VIA_UI.AUTO_COMPLETE_OFF}
                        placeholder={FB_VIA_UI.withCodeToken(t.scanRowUrlPlaceholder, codeStr)}
                        onChange={(event) => {
                          const val = event.target.value;
                          setDraftUrls((prev) => ({ ...prev, [post.folderName]: val }));
                        }}
                        onBlur={() => void handleRowBlurSave(post)}
                        onKeyDown={(event) =>
                          event.key === FB_VIA_UI.KEY_ENTER && hasUrl ? void handleRowSingleScan(post) : undefined
                        }
                        className={SS.SCAN_ROW_INPUT}
                      />

                      <div className={SS.SCAN_ROW_RIGHT}>
                        {hasStats ? (
                          <span className={cn(SS.METRIC_CHIP_LIKE, "min-w-[64px] justify-center tabular-nums")} title={t.metricReactions}>
                            <Heart className={PS.ICON_3} />
                            <span>
                              {post.metrics.missing?.includes("reactions")
                                ? "—"
                                : formatCompactMetricCount(post.metrics.reactions)}
                            </span>
                          </span>
                        ) : (
                          <span className={cn(SS.METRIC_EMPTY_TEXT, "inline-flex min-w-[64px] items-center justify-center !pr-0")}>
                            {hasUrl ? t.scanNoStatsShort : t.scanNoUrlTitle}
                          </span>
                        )}
                        <Button
                          variant={FB_VIA_UI.UNSTYLED}
                          type={FB_VIA_UI.TYPE_BUTTON}
                          title={t.fetchMetricsTitle}
                          aria-label={t.fetchMetricsBtn}
                          disabled={isBusy || !hasUrl}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => void handleRowSingleScan(post)}
                          className={PS.INLINE_ROW_ICON_BTN}>
                          {isRowScanning ? <LoadingIcon className={PS.ICON_3_5_SPIN} /> : <RefreshCw className={PS.ICON_3_5} />}
                        </Button>
                        {openableRowUrl ? (
                          <Button
                            variant={FB_VIA_UI.UNSTYLED}
                            type={FB_VIA_UI.TYPE_BUTTON}
                            title={t.openLiveFbPostTitle}
                            aria-label={t.openLiveFbPostTitle}
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => window.open(openableRowUrl, FB_VIA_UI.TARGET_BLANK, FB_VIA_UI.REL_NOOPENER)}
                            className={PS.INLINE_ROW_ICON_BTN}>
                            <ArrowUpRight className={PS.ICON_3_5} />
                          </Button>
                        ) : (
                          <span aria-hidden="true" className="inline-block h-6 w-6 min-w-[24px] shrink-0" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {visiblePeriodPosts.length > FB_STRATEGY_CONSTANTS.SCAN_MODAL_PAGE_SIZE && (
              <FacebookPaginationBar
                page={safeModalPage}
                pageSize={FB_STRATEGY_CONSTANTS.SCAN_MODAL_PAGE_SIZE}
                totalCount={visiblePeriodPosts.length}
                t={t}
                compact
                onPageChange={(nextPage) => setModalPage(nextPage)}
              />
            )}
          </div>
        </div>

        <div className={SS.SCAN_FOOTER_BETWEEN}>
          <div className={SS.SCAN_FOOTER_STATUS}>
            <span className={SS.SCAN_FOOTER_LINKED_TAG}>
              {FB_VIA_UI.withCountToken(t.scanPreviewTitle, readyToScanPosts.length)}
            </span>
            <span className="inline-flex min-w-0 items-center gap-1">
              <ShieldCheck className={PS.ICON_3_5_EMERALD_SHRINK} />
              <span className={SS.SCAN_FOOTER_ENGINE_TEXT}>
                {hasGraphToken ? t.scanEngineGraphNote : t.scanEngineIsolatedNote}
              </span>
            </span>
          </div>

          <div className={SS.SCAN_FOOTER_ACTIONS}>
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              title={t.cancel}
              disabled={isBusy}
              onClick={onClose}
              className={S.BTN}>
              <X className={S.ICON_3_5} />
              <span className={S.TRUNCATE}>{t.cancel}</span>
            </Button>
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              title={FB_VIA_UI.withCountToken(t.scanConfirmBtn, readyToScanPosts.length)}
              disabled={isBusy || readyToScanPosts.length === 0}
              onClick={() => {
                const overridesPayload: Record<string, string> = {};
                readyToScanPosts.forEach((item) => {
                  overridesPayload[item.folderName] = item.postUrl.trim();
                });
                onConfirmScan({
                  range: selectedRange,
                  onlyUnscanned: scanFilter === "unscanned",
                  postFolders: readyToScanPosts.map((item) => item.folderName),
                  urlOverrides: overridesPayload,
                });
              }}
              className={cn(S.BTN, S.BTN_PRIMARY)}>
              {scanning ? <LoadingIcon className={S.ICON_3_5_SPIN} /> : <RefreshCw className={S.ICON_3_5} />}
              <span className={S.TRUNCATE}>
                {scanning
                  ? FB_VIA_UI.withCountToken(t.scanRunningBtn, readyToScanPosts.length)
                  : FB_VIA_UI.withCountToken(t.scanConfirmBtn, readyToScanPosts.length)}
              </span>
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

async function loadBriefData(page: FacebookPage, viaId: string) {
  const posts = await requestFacebookViaApi<FacebookPost[]>(FB_VIA_ROUTES.posts(viaId,page.folderName,FB_VIA_SCAN.SCOPE_POST));
  return {page,posts,blogs:[],rules:""};
}

// A no-link day must still work when the Web catalog or writing rules are unavailable.
async function completeBrief(input: Parameters<typeof strategyBrief>[0], viaId: string) {
  const preview = strategyBrief(input);
  if (!preview.allowWeb) return preview;
  const [blogs, rules] = await Promise.all([
    requestFacebookViaApi<FacebookPost[]>(FB_VIA_ROUTES.posts(viaId,input.page.folderName,FB_VIA_SCAN.SCOPE_BLOG)),
    requestFacebookViaApi<FacebookWebWritingRules>(FB_VIA_ROUTES.WEB_WRITING_RULES),
  ]);
  return strategyBrief({...input,blogs,rules:rules.rulesText});
}

async function completeAllBriefs(
  input: Parameters<typeof buildAllGrowthModeBriefs>[0],
  viaId: string,
) {
  const now = Date.now();
  const preview = buildAllGrowthModeBriefs({ ...input, now });
  if (!preview.anyAllowWeb) return preview;
  const [blogs, rules] = await Promise.all([
    requestFacebookViaApi<FacebookPost[]>(
      FB_VIA_ROUTES.posts(viaId, input.page.folderName, FB_VIA_SCAN.SCOPE_BLOG),
    ),
    requestFacebookViaApi<FacebookWebWritingRules>(FB_VIA_ROUTES.WEB_WRITING_RULES),
  ]);
  return buildAllGrowthModeBriefs({ ...input, blogs, rules: rules.rulesText, now });
}

function FacebookPostLinkHijackModal({
  page, previous,
  post,
  weaponTag,
  freshnessLabels,
  nowMs,
  currentLang,
  copiedKey,
  t,
  onCopyText,
  onPostUpdated,
  onClose,
}: {
  page: FacebookPage;
  previous?: PageDevelopment;
  post: FacebookPost | null;
  weaponTag: string;
  freshnessLabels: AiPlanFreshnessLabels;
  nowMs: number;
  currentLang: Lang;
  copiedKey: string | null;
  t: FbViaTextSet;
  onCopyText: (value: string, key: string, toastMsg?: string) => Promise<boolean> | void;
  onPostUpdated: (updated: FacebookPost) => void;
  onClose: () => void;
}) {
  const isEn = currentLang === FB_VIA_UI.LANG_EN;
  const [fbUrlDraft, setFbUrlDraft] = useState(post?.postUrl ?? "");
  const postScope = post ? strategyScope(post.viaId, post.pageFolder) + ":link:" + post.id : "closed";
  const [rescanBeforeCopy, setRescanBeforeCopy] = useState(false);
  const [notice, setNotice] = useState("");
  const [rescanning, setRescanning] = useState(false);
  const copyLockRef = useRef(false);
  if (!post) return null;

  const codeStr = String(post.order).padStart(FB_VIA_SCAN.REORDER_PAD_DIGITS, "0");
  const pubInfo = describePostPublishedTime(post, { labels: freshnessLabels, nowMs });
  const scanInfo = describeMetricsScannedAgo(post.metrics.fetchedAt, { labels: freshnessLabels, nowMs });
  const fanComments = post.metrics.insights?.sampleComments ?? [];
  const hasFbUrl = Boolean(fbUrlDraft.trim());
  const openableFbUrl = resolveHttpUrl(fbUrlDraft);
  const effectiveRescan = rescanBeforeCopy && hasFbUrl;
  const isBusy = rescanning;
  const isCopied = copiedKey === postScope;

  const publishedBadgeText = pubInfo.hasTimestamp
    ? pubInfo.isPosted
      ? pubInfo.relativeFull
        ? FB_VIA_UI.withTimeAndAgoTokens(t.syncPublishedAtWithAgo, pubInfo.fullDateTime, pubInfo.relativeFull)
        : FB_VIA_UI.withTimeToken(t.syncPublishedAtTag, pubInfo.fullDateTime)
      : FB_VIA_UI.withTimeToken(t.syncScheduledAtTag, pubInfo.fullDateTime)
    : FB_VIA_UI.DASH;

  const copyLinkPrompt = async () => {
    if (copyLockRef.current || isBusy) return;
    copyLockRef.current = true;
    setNotice("");
    const shouldShowScanLoading = effectiveRescan;
    if (shouldShowScanLoading) {
      setRescanning(true);
    }
    try {
      if (fbUrlDraft.trim() !== post.postUrl.trim() && !effectiveRescan) {
        throw new Error(isEn ? "Rescan to use the changed URL." : "Bật quét mới để dùng URL vừa sửa.");
      }
      if (effectiveRescan) {
        if (!scanKey(fbUrlDraft)) throw new Error(isEn ? "Invalid Facebook URL" : "URL Facebook không hợp lệ");
        const result = await requestFacebookViaApi<FacebookFetchPostMetricsResult>(
          FB_VIA_ROUTES.postFetchMetrics(post.viaId, post.id),
          FB_VIA_ROUTES.METHOD_POST,
          { postUrl: fbUrlDraft.trim() },
        );
        onPostUpdated(result.post);
        setRescanBeforeCopy(false);
      }
      const data = await loadBriefData(page, post.viaId);
      const target = data.posts.find((p) => p.id === post.id);
      if (!target) throw new Error(t.loadError);
      if (isLink(target)) throw new Error(isEn ? "Already linked" : "Bài đã có link");
      const brief = await completeBrief({ ...data, target, previous }, post.viaId);
      await onCopyText(
        brief.text,
        postScope,
        isEn ? "Link prompt copied. Paste into your AI." : "Đã chép lệnh gắn link. Hãy dán vào AI.",
      );
    } catch (error) {
      const message = getErrorMessage(error, t.loadError);
      setNotice(message);
      toast.error(message);
    } finally {
      copyLockRef.current = false;
      if (shouldShowScanLoading) {
        setRescanning(false);
      }
    }
  };

  const primaryActionLabel = rescanning
    ? isEn
      ? "Scanning…"
      : "Đang quét…"
    : effectiveRescan
      ? isEn
        ? "Rescan & copy"
        : "Quét và chép lệnh"
      : isEn
        ? "Copy link prompt"
        : "Chép lệnh gắn link";

  return (
    <Modal
      isOpen={Boolean(post)}
      onClose={() => !isBusy && onClose()}
      maxWidth={FB_VIA_UI.MODAL_3XL}
      bodyClassName="!p-4 sm:!p-5"
      title={
        <div className="flex min-w-0 items-center gap-2.5">
          <div className={S.MODAL_TITLE_ICON}>
            <Link2 className={S.ICON_4} />
          </div>
          <span className="truncate text-sm font-extrabold text-[var(--studio-text)]">
            {FB_VIA_UI.withCodeToken(t.hijackModalTitle, codeStr)}
          </span>
        </div>
      }
      footer={
        <>
          <div className="mr-auto flex flex-wrap items-center gap-2 min-w-0 text-[11px] text-[var(--studio-text-muted)]">
            <span className="inline-flex min-w-0 items-center gap-1">
              <ShieldCheck className={PS.ICON_3_5_EMERALD_SHRINK} />
              <span className="truncate">
                {isEn ? "Copy only · Isolated scan · No automatic posting" : "Chỉ sao chép · Quét cô lập · Không tự đăng"}
              </span>
            </span>
          </div>
          <Button
            variant={FB_VIA_UI.UNSTYLED}
            type={FB_VIA_UI.TYPE_BUTTON}
            disabled={isBusy}
            title={t.strategyGuideCloseBtn}
            onClick={onClose}
            className={cn(S.BTN, S.BTN_PRIMARY, "!h-10 !min-h-[40px] !max-h-[40px]")}>
            <Check className={S.ICON_3_5} />
            <span className={S.TRUNCATE}>{t.strategyGuideCloseBtn}</span>
          </Button>
        </>
      }>
      <div className="space-y-2.5">
        <div className="rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-3 space-y-2.5">
          <div className={SS.HIJACK_HERO_TOP}>
            <div className={SS.HIJACK_HERO_BADGES}>
              <span className={SS.SYNC_POST_CODE}>{`#${codeStr}`}</span>
              <span className={SS.SYNC_WEAPON_TAG} title={weaponTag}>
                <span className={S.TRUNCATE}>{weaponTag}</span>
              </span>
              <span className={cn(SS.SYNC_TIME_TAG, "min-w-0 !shrink")} title={publishedBadgeText}>
                <Clock className={PS.ICON_3_5_CYAN} />
                <span className="truncate">{publishedBadgeText}</span>
              </span>
              {scanInfo.hasScanned ? (
                <span className={SS.SOURCE_TAG_CDP} title={scanInfo.fullDateTime}>
                  {FB_VIA_UI.withTimeAndAgoTokens(t.syncScannedAgoTag, scanInfo.fullDateTime, scanInfo.relativeFull)}
                </span>
              ) : (
                <span className={PS.BLOG_BADGE_NOT_UPLOADED}>{t.syncUnscannedTag}</span>
              )}
            </div>

            <div className={SS.HIJACK_HERO_METRICS}>
              <span className={SS.METRIC_CHIP_LIKE} title={t.metricReactions}>
                <Heart className={PS.ICON_3} />
                <span>{post.metrics.missing?.includes("reactions") ? "—" : post.metrics.reactions.toLocaleString("en-US")}</span>
              </span>
              <span className={SS.METRIC_CHIP_CMT} title={t.metricComments}>
                <MessageCircle className={PS.ICON_3} />
                <span>{post.metrics.missing?.includes("comments") ? "—" : post.metrics.comments.toLocaleString("en-US")}</span>
              </span>
              <span className={SS.METRIC_CHIP_SHARE} title={t.metricShares}>
                <Share2 className={PS.ICON_3} />
                <span>{post.metrics.missing?.includes("shares") ? "—" : post.metrics.shares.toLocaleString("en-US")}</span>
              </span>
              {openableFbUrl && (
                <Button
                  variant={FB_VIA_UI.UNSTYLED}
                  type={FB_VIA_UI.TYPE_BUTTON}
                  title={t.openLiveFbPostTitle}
                  aria-label={t.openLiveFbPostTitle}
                  onClick={() => window.open(openableFbUrl, FB_VIA_UI.TARGET_BLANK, FB_VIA_UI.REL_NOOPENER)}
                  className={PS.INLINE_ROW_ICON_BTN}>
                  <ArrowUpRight className={PS.ICON_3_5} />
                </Button>
              )}
            </div>
          </div>

          {post.caption.trim() && (
            <div className="custom-scrollbar min-h-[104px] max-h-[182px] overflow-y-auto overscroll-contain rounded-xl border border-[var(--studio-border)] bg-[var(--studio-page)] px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap break-words text-[var(--studio-text-secondary)]">
              {post.caption.trim()}
            </div>
          )}

          {fanComments.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-1.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[var(--studio-accent)] mr-1">
                <MessageCircle className={PS.ICON_3} aria-hidden="true" />
                <span>{isEn ? "Signals:" : "Tín hiệu:"}</span>
              </span>
              {fanComments.slice(0, 5).map((cmt, idx) => (
                <span
                  key={`${cmt}-${idx}`}
                  className="inline-flex items-center rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-2 py-0.5 text-[11px] font-bold text-[var(--studio-text)]">
                  {localizeCommentSignal(cmt, isEn)}
                </span>
              ))}
            </div>
          )}

          <div className={SS.HIJACK_TOOLBAR_SINGLE}>
            <StudioInput
              value={fbUrlDraft}
              disabled={isBusy}
              spellCheck={false}
              autoComplete={FB_VIA_UI.AUTO_COMPLETE_OFF}
              onChange={(event) => setFbUrlDraft(event.target.value)}
              onKeyDown={(event) => (event.key === FB_VIA_UI.KEY_ENTER ? void copyLinkPrompt() : undefined)}
              placeholder={FB_VIA_UI.withCodeToken(t.scanRowUrlPlaceholder, codeStr)}
              className={SS.HIJACK_URL_INPUT}
            />

            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              role="switch"
              aria-checked={effectiveRescan}
              disabled={isBusy || !hasFbUrl}
              title={isEn ? "Refresh Facebook metrics before copying" : "Quét lại số liệu Facebook trước khi chép"}
              onClick={() => setRescanBeforeCopy(!rescanBeforeCopy)}
              className={cn(SS.HIJACK_TOGGLE_PILL, effectiveRescan ? SS.HIJACK_TOGGLE_ON : SS.HIJACK_TOGGLE_OFF)}>
              <RefreshCw className={PS.ICON_3_5} aria-hidden="true" />
              <span>{t.hijackRescanToggleLabel}</span>
              <span className={effectiveRescan ? SS.HIJACK_SWITCH_TRACK_ON : SS.HIJACK_SWITCH_TRACK_OFF}>
                <span className={cn(SS.HIJACK_SWITCH_THUMB, effectiveRescan ? SS.HIJACK_SWITCH_THUMB_ON : SS.HIJACK_SWITCH_THUMB_OFF)} />
              </span>
            </Button>

            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              disabled={isBusy}
              title={primaryActionLabel}
              onClick={() => void copyLinkPrompt()}
              className={cn(SS.HIJACK_PRIMARY_BTN, (rescanning || isCopied) && S.BTN_ACTIVE)}>
              {rescanning ? (
                <LoadingIcon className={PS.ICON_3_5_SPIN} />
              ) : effectiveRescan ? (
                <RefreshCw className={PS.ICON_3_5} />
              ) : isCopied ? (
                <CheckCircle2 className={PS.ICON_3_5_COPIED} />
              ) : (
                <Copy className={PS.ICON_3_5} />
              )}
              <span>{primaryActionLabel}</span>
            </Button>
          </div>



          {notice && (
            <div role="status" className="border-l-2 border-amber-400 pl-2.5 text-xs leading-snug text-amber-400 break-words">
              {notice}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3.5 py-2 text-xs text-[var(--studio-text-muted)]">
          {isEn
            ? "Paste into your AI to wait, skip, reuse an existing web article, or draft a new article with images."
            : "Dán lệnh vào AI để chọn chờ, bỏ qua, dùng bài Web có sẵn hoặc tạo bài Web mới kèm ảnh."}
        </div>
      </div>
    </Modal>
  );
}

function PostSyncCompactRow({
  en,
  post,
  weaponTag,
  weaponName,
  freshnessLabels,
  nowMs,
  syncLayout,
  t,
  onPostUpdated,
  onOpenHijackModal,
  onOpenReplyModal,
}: {
  post: FacebookPost;
  en: boolean;
  weaponTag: string;
  weaponName: string;
  freshnessLabels: AiPlanFreshnessLabels;
  nowMs: number;
  syncLayout: SyncListColumnLayout;
  t: FbViaTextSet;
  onPostUpdated: (updated: FacebookPost) => void;
  onOpenHijackModal: (target: FacebookPost) => void;
  onOpenReplyModal: (target: FacebookPost) => void;
}) {
  const [urlDraft, setUrlDraft] = useState(post.postUrl);
  const [saving, setSaving] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [linkTimeOpen, setLinkTimeOpen] = useState(false);
  const isAiTagged = post.isAiImage === true;

  useEffect(() => {
    setUrlDraft(post.postUrl);
  }, [post.postUrl]);

  const handleAutoSaveUrlOnBlur = async () => {
    const cleanUrl = urlDraft.trim();
    if (saving || fetching || cleanUrl === post.postUrl.trim()) return;
    setSaving(true);
    try {
      const updated = await requestFacebookViaApi<FacebookPost>(FB_VIA_ROUTES.postItem(post.viaId, post.id), FB_VIA_ROUTES.METHOD_PUT, {
        postUrl: cleanUrl,
      });
      onPostUpdated(updated);
      if (cleanUrl) toast.success(t.linkAutoSavedToast);
    } catch (error) {
      toast.error(getErrorMessage(error, t.loadError));
    } finally {
      setSaving(false);
    }
  };

  const handleFetchFromLink = async () => {
    if (fetching || saving) return;
    if (!urlDraft.trim()) {
      toast.error(t.strategyPostUrlPlaceholder);
      return;
    }
    setFetching(true);
    try {
      const result = await requestFacebookViaApi<FacebookFetchPostMetricsResult>(FB_VIA_ROUTES.postFetchMetrics(post.viaId, post.id), FB_VIA_ROUTES.METHOD_POST, {
        postUrl: urlDraft.trim(),
      });
      onPostUpdated(result.post);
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
      setFetching(false);
    }
  };

  const postCodeLabel = post.order > 0 && post.order < 100000
    ? `#${String(post.order).padStart(FB_VIA_SCAN.REORDER_PAD_DIGITS, "0")}`
    : post.folderName;
  const isPosted = post.status === FB_VIA_UI.STATUS_POSTED;
  const openableUrl = resolveHttpUrl(urlDraft);
  const hasStats = hasAnyPostMetric(post.metrics);
  const pubTime = describePostPublishedTime(post, { labels: freshnessLabels, nowMs });
  const isZeroLinkCandidate = isPosted && !isLink(post);
  const isHotHijack = isZeroLinkCandidate && post.metrics.reactions >= FB_STRATEGY_CONSTANTS.HIJACK_REACTION_MIN;
  const timeChipLabel = pubTime.hasTimestamp
    ? isPosted
      ? pubTime.shortTimeDate
      : FB_VIA_UI.withTimeToken(t.syncScheduledAtTag, pubTime.shortTimeDate)
    : "";
  const timeChipTooltip = pubTime.hasTimestamp
    ? isPosted
      ? FB_VIA_UI.withTimeAndAgoTokens(
          pubTime.isFromLiveFb ? t.syncPublishedTooltipFb : t.syncPublishedTooltipLocal,
          pubTime.fullDateTime,
          pubTime.relativeFull || pubTime.shortTimeDate,
        )
      : FB_VIA_UI.withTimeToken(t.syncScheduledAtTag, pubTime.fullDateTime)
    : "";
  const sourceBadge =
    post.metrics.source === FB_VIA_UI.METRICS_SOURCE_GRAPH_API
      ? { label: t.metricSourceGraphApi, cls: SS.SOURCE_TAG_CDP }
      : post.metrics.source === FB_VIA_UI.METRICS_SOURCE_SCANNER_CHROME || post.metrics.source === FB_VIA_UI.METRICS_SOURCE_CDP
        ? { label: t.metricSourceScannerChrome, cls: SS.SOURCE_TAG_CDP }
        : post.metrics.source === FB_VIA_UI.METRICS_SOURCE_PUBLIC
          ? { label: t.metricSourcePublic, cls: SS.SOURCE_TAG_PUBLIC }
          : post.metrics.source === FB_VIA_UI.METRICS_SOURCE_MANUAL
            ? { label: t.metricSourceManual, cls: SS.SOURCE_TAG_MANUAL }
            : null;

  const hasOriginBadge = hasPostOriginBadge(post);
  const rowViewsValue = post.metrics.views || post.metrics.reach || 0;
  const hasRowViews = rowViewsValue > 0;
  const badgeGridStyle = useMemo(
    () => ({ "--sync-badge-cols": syncLayout.badgeGridTemplate }) as CSSProperties,
    [syncLayout.badgeGridTemplate],
  );

  return (
    <div className={SS.SYNC_ROW}>
      <div className={SS.SYNC_MAIN_LINE}>
        <div className={SS.SYNC_POST_COL}>
          <div className={SS.SYNC_POST_BADGES} style={badgeGridStyle}>
            <span className={cn(SS.SYNC_POST_CODE, SS.SYNC_BADGE_CELL_FILL)}>{postCodeLabel}</span>
            <span
              className={cn(
                isPosted ? PS.BLOG_BADGE_UPLOADED : PS.BLOG_BADGE_NOT_UPLOADED,
                SS.SYNC_BADGE_CELL_FILL,
                "!px-2 !gap-1 !text-[10.5px] tabular-nums",
              )}
              title={timeChipTooltip || (isPosted ? t.statusPosted : t.statusUnposted)}>
              {isPosted ? <CheckCircle2 className={PS.ICON_3} /> : <Clock className={PS.ICON_3} />}
              <span className={S.TRUNCATE}>{timeChipLabel || (isPosted ? t.statusPosted : t.statusUnposted)}</span>
            </span>
            <span className={cn(SS.SYNC_WEAPON_TAG, SS.SYNC_BADGE_CELL_FILL)} title={weaponName || weaponTag}>
              <span className={S.TRUNCATE}>{weaponTag}</span>
            </span>
            {syncLayout.showOriginSlot &&
              (hasOriginBadge ? (
                isAiTagged ? (
                  <span
                    className={cn(SS.SYNC_ORIGIN_BADGE_AI, SS.SYNC_BADGE_CELL_FILL)}
                    title={post.imageSourceMode === "REAL_HD" ? t.postOriginEnhancedBadge : t.postOriginAiHint}>
                    <Sparkles className={PS.ICON_3_FUCHSIA} />
                    <span className={S.TRUNCATE}>
                      {post.imageSourceMode === "REAL_HD" ? t.postOriginEnhancedBadge : t.postOriginAiBadge}
                    </span>
                  </span>
                ) : (
                  <span className={cn(SS.SYNC_ORIGIN_BADGE_REAL, SS.SYNC_BADGE_CELL_FILL)} title={t.postOriginRealHint}>
                    <ImageIcon className={PS.ICON_3_EMERALD} />
                    <span className={S.TRUNCATE}>{t.postOriginRealBadge}</span>
                  </span>
                )
              ) : (
                <span aria-hidden="true" className={SS.SYNC_CELL_PLACEHOLDER} />
              ))}
            {syncLayout.showSourceSlot &&
              (sourceBadge ? (
                <span className={cn(sourceBadge.cls, SS.SYNC_BADGE_CELL_FILL)} title={sourceBadge.label}>
                  <span className={S.TRUNCATE}>{sourceBadge.label}</span>
                </span>
              ) : (
                <span aria-hidden="true" className={SS.SYNC_CELL_PLACEHOLDER} />
              ))}
            {syncLayout.showLinkTimeSlot &&
              (isPosted ? (
                <LinkTimeTrigger
                  post={post}
                  en={en}
                  active={linkTimeOpen}
                  disabled={saving || fetching}
                  className="xl:justify-self-start xl:w-fit xl:min-w-[114px] xl:max-w-full xl:justify-center"
                  onToggle={() => setLinkTimeOpen((prev) => !prev)}
                />
              ) : (
                <span aria-hidden="true" className={SS.SYNC_CELL_PLACEHOLDER} />
              ))}
          </div>
          <span className={SS.SYNC_CAPTION} title={post.caption || post.blogTitle}>
            {(post.caption.split(/\r?\n/)[0] || post.blogTitle || FB_VIA_UI.DASH).trim()}
          </span>
        </div>

        <div className={SS.SYNC_URL_COL}>
          <StudioInput
            value={urlDraft}
            spellCheck={false}
            autoComplete={FB_VIA_UI.AUTO_COMPLETE_OFF}
            onChange={(event) => setUrlDraft(event.target.value)}
            onBlur={() => void handleAutoSaveUrlOnBlur()}
            onKeyDown={(event) => (event.key === FB_VIA_UI.KEY_ENTER && urlDraft.trim() ? void handleFetchFromLink() : undefined)}
            placeholder={t.strategyPostUrlPlaceholder}
            className={SS.SYNC_URL_INPUT}
          />
          <Button
            variant={FB_VIA_UI.UNSTYLED}
            type={FB_VIA_UI.TYPE_BUTTON}
            title={t.fetchMetricsTitle}
            disabled={fetching || saving || !urlDraft.trim()}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => void handleFetchFromLink()}
            className={cn(PS.BTN, SS.SYNC_SCAN_BTN)}>
            {fetching ? <LoadingIcon className={PS.ICON_3_5_SPIN} /> : <RefreshCw className={PS.ICON_3_5} />}
            <span className={S.TRUNCATE}>{t.fetchMetricsBtn}</span>
          </Button>
          {openableUrl ? (
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              title={t.openLiveFbPostTitle}
              aria-label={t.openLiveFbPostTitle}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => window.open(openableUrl, FB_VIA_UI.TARGET_BLANK, FB_VIA_UI.REL_NOOPENER)}
              className={cn(S.BTN, S.BTN_HEADER_ICON)}>
              <ArrowUpRight className={PS.ICON_3_5} />
            </Button>
          ) : (
            <span aria-hidden="true" className={SS.SYNC_OPEN_SLOT_SPACER} />
          )}
        </div>

        <div className={SS.SYNC_METRICS_COL}>
          {hasStats || hasRowViews ? (
            <div
              className={cn(
                SS.SYNC_METRICS_GROUP_40,
                syncLayout.showViewsSlot ? SS.SYNC_METRICS_GRID_4 : SS.SYNC_METRICS_GRID_3,
              )}>
              {syncLayout.showViewsSlot && (
                <span
                  className={cn(
                    SS.SYNC_METRIC_CELL,
                    hasRowViews ? "text-emerald-500" : "text-[var(--studio-text-muted)]",
                  )}
                  title={`${post.metrics.views ? t.postViews : t.metricReach}: ${
                    hasRowViews ? rowViewsValue.toLocaleString("en-US") : "—"
                  }`}>
                  <Eye className="h-3 w-3 shrink-0" />
                  <span
                    className={cn(
                      SS.SYNC_METRIC_NUM,
                      !hasRowViews && "!text-[var(--studio-text-muted)]",
                    )}>
                    {hasRowViews ? formatCompactMetricCount(rowViewsValue) : "—"}
                  </span>
                </span>
              )}
              <span
                className={cn(SS.SYNC_METRIC_CELL, "text-pink-500")}
                title={`${t.metricReactions}: ${
                  hasStats && !post.metrics.missing?.includes("reactions")
                    ? post.metrics.reactions.toLocaleString("en-US")
                    : "—"
                }`}>
                <Heart className="h-3 w-3 shrink-0" />
                <span className={SS.SYNC_METRIC_NUM}>
                  {hasStats && !post.metrics.missing?.includes("reactions")
                    ? formatCompactMetricCount(post.metrics.reactions)
                    : "—"}
                </span>
              </span>
              <span
                className={cn(SS.SYNC_METRIC_CELL, "text-purple-500")}
                title={`${t.metricComments}: ${
                  hasStats && !post.metrics.missing?.includes("comments")
                    ? post.metrics.comments.toLocaleString("en-US")
                    : "—"
                }`}>
                <MessageCircle className="h-3 w-3 shrink-0" />
                <span className={SS.SYNC_METRIC_NUM}>
                  {hasStats && !post.metrics.missing?.includes("comments")
                    ? formatCompactMetricCount(post.metrics.comments)
                    : "—"}
                </span>
              </span>
              <span
                className={cn(SS.SYNC_METRIC_CELL, "text-cyan-500")}
                title={`${t.metricShares}: ${
                  hasStats && !post.metrics.missing?.includes("shares")
                    ? post.metrics.shares.toLocaleString("en-US")
                    : "—"
                }`}>
                <Share2 className="h-3 w-3 shrink-0" />
                <span className={SS.SYNC_METRIC_NUM}>
                  {hasStats && !post.metrics.missing?.includes("shares")
                    ? formatCompactMetricCount(post.metrics.shares)
                    : "—"}
                </span>
              </span>
            </div>
          ) : (
            <span
              className={cn(
                SS.SYNC_EMPTY_PILL_40,
                syncLayout.showViewsSlot ? SS.SYNC_EMPTY_WIDTH_4 : SS.SYNC_EMPTY_WIDTH_3,
              )}>
              {t.strategyNoMetricsYet}
            </span>
          )}
          <Button
            variant={FB_VIA_UI.UNSTYLED}
            type={FB_VIA_UI.TYPE_BUTTON}
            title={t.commentReplyOpenTitle}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onOpenReplyModal(post)}
            className={cn(SS.SYNC_HIJACK_BTN, SS.SYNC_REPLY_BTN)}>
            <MessageSquareReply className={PS.ICON_3_5} />
            <span className={S.TRUNCATE}>{t.commentReplyBtn}</span>
          </Button>
          {syncLayout.showHijackSlot &&
            (isZeroLinkCandidate ? (
              <Button
                variant={FB_VIA_UI.UNSTYLED}
                type={FB_VIA_UI.TYPE_BUTTON}
                title={t.hijackRowHotTitle}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onOpenHijackModal(post)}
                className={cn(isHotHijack ? SS.SYNC_HIJACK_HOT_BTN : SS.SYNC_HIJACK_BTN, SS.SYNC_HIJACK_SLOT_BTN)}>
                <Link2 className={PS.ICON_3_5} />
                <span className={S.TRUNCATE}>{t.hijackRowBtn}</span>
              </Button>
            ) : (
              <span aria-hidden="true" className={SS.SYNC_HIJACK_SLOT_SPACER} />
            ))}
        </div>
      </div>
      {isPosted && linkTimeOpen && (
        <div className="mt-2 pt-2 border-t border-[var(--studio-border)]">
          <LinkTime
            compact
            post={post}
            en={en}
            onUpdate={(updated) => {
              onPostUpdated(updated);
              setLinkTimeOpen(false);
            }}
            onCancel={() => setLinkTimeOpen(false)}
            disabled={saving || fetching}
          />
        </div>
      )}
    </div>
  );
}

export function FacebookStrategyTab({
  viaId,
  page,
  currentLang,
  t,
  onPageUpdated,
}: {
  viaId: string;
  page: FacebookPage;
  currentLang: Lang;
  t: FbViaTextSet;
  onPageUpdated?: (updatedPage: FacebookPage) => void;
}) {
  const initialBundle = getCachedStrategyBundle(viaId, page.folderName);
  const [posts, setPosts] = useState<FacebookPost[]>(() => initialBundle?.posts ?? []);
  const [loading, setLoading] = useState(() => !initialBundle);
  const [loadError, setLoadError] = useState("");
  const [stageGuideModalOpen, setStageGuideModalOpen] = useState(false);
  const scope = strategyScope(viaId, page.folderName);
  const [activeSubview, setActiveSubview] = useStrategyPreference<StrategySubview>(
    scope, "view", FB_STRATEGY_CONSTANTS.SUBVIEW_METRICS, v => ["metrics","insights","overview"].includes(String(v)));
  const [syncFilter, setSyncFilter] = useStrategyPreference<MetricsSyncFilter>(
    scope, "metricsFilter", posts.some(item => item.status === FB_VIA_UI.STATUS_POSTED)
      ? FB_STRATEGY_CONSTANTS.SYNC_FILTER_POSTED : FB_STRATEGY_CONSTANTS.SYNC_FILTER_ALL,
    v => ["all","posted","missing"].includes(String(v)));
  const [shortcut,setShortcut]=useState<ScanFilter>();
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [legacy, setLegacy] = useState(()=>initialBundle?.development??null);
  const [launchStart,saveLaunchStart] = useStrategyPreference(scope,"briefLaunchStart",legacy?.startDate??"",v=>typeof v==="string" && /^\d{4}-\d{2}-\d{2}$/.test(v));
  const [briefMode, saveBriefMode] = useStrategyPreference<PageGrowthMode>(scope,"briefMode",legacy?.mode && Object.hasOwn(growthModes,legacy.mode) ? legacy.mode : "auto",v=>typeof v==="string" && Object.hasOwn(growthModes,v));
  const [recoveryStart, saveRecoveryStart] = useStrategyPreference(scope,"briefRecoveryStart","",v=>typeof v==="string" && /^\d{4}-\d{2}-\d{2}$/.test(v));
  const previousDevelopment: PageDevelopment = {recoveryStart: recoveryStart || undefined,phase:1,summary:"",history:[],checkpoints:[],mode:briefMode,startDate:launchStart || undefined};
  const [optionsPage,setOptionsPage] = useState("");
  const [hijackModalPostId, setHijackModalPostId] = useState<string | null>(null);
  const [replyModalPostId, setReplyModalPostId] = useState<string | null>(
    () => readOpenCommentReplyModal(viaId, page.folderName)?.postId ?? null,
  );
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [scanningFollowers, setScanningFollowers] = useState(false);
  const [followerLinkModalOpen, setFollowerLinkModalOpen] = useState(false);
  const [followerPageUrlDraft, setFollowerPageUrlDraft] = useState<string>(() => page.facebookPageUrl || "");
  const [graphModalOpen, setGraphModalOpen] = useState(false);
  const [graphTokenInput, setGraphTokenInput] = useState("");
  const [savingGraphToken, setSavingGraphToken] = useState(false);
  const [metricsPage, setMetricsPage] = useStrategyPreference<number>(
    scope, "metricsPage", FB_VIA_PAGINATION.FIRST_PAGE, v => Number.isSafeInteger(v) && Number(v) > 0);
  const [metricsPageSize, setMetricsPageSize] = useStrategyPreference<number>(
    scope, "metricsPageSize", FB_VIA_PAGINATION.DEFAULT_PAGE_SIZE, v => FB_VIA_PAGINATION.PAGE_SIZE_OPTIONS.some(size => size === v));
  const seqRef = useRef(0);
  const activePageKeyRef = useRef(`${viaId}::${page.folderName}`);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const { copiedKey, copyText } = useClipboardFeedback({ duration: CLIPBOARD_FEEDBACK.SHORT_DURATION_MS, language: currentLang });

  useEffect(() => {
    setOptionsPage("");
    activePageKeyRef.current = `${viaId}::${page.folderName}`;
    return () => {
      activePageKeyRef.current = "";
    };
  }, [viaId, page.folderName]);

  useEffect(() => {
    setFollowerPageUrlDraft(page.facebookPageUrl || "");
  }, [page.folderName, page.facebookPageUrl]);

  const loadPosts = useCallback(
    async (silent = false) => {
      const seq = ++seqRef.current;
      const cached = getCachedStrategyBundle(viaId, page.folderName);
      if (!silent && cached) {
        setPosts(cached.posts);
        setLegacy(cached.development);
        setLoading(false);
      } else if (!silent) {
        setLoading(true);
      }
      setLoadError("");
      try {
        const [list, savedPlan] = await Promise.all([
          requestFacebookViaApi<FacebookPost[]>(FB_VIA_ROUTES.posts(viaId, page.folderName, FB_VIA_SCAN.SCOPE_POST)),
          loadDevelopment(viaId,page.folderName),
        ]);
        if (seq === seqRef.current) {
          setCachedStrategyBundle(viaId, page.folderName, { posts: list, development: savedPlan });
          setPosts(list);
          setLegacy(savedPlan);
        }
      } catch (error) {
        if (seq === seqRef.current) setLoadError(getErrorMessage(error, t.loadError));
      } finally {
        if (seq === seqRef.current && !silent) setLoading(false);
      }
    },
    [viaId, page.folderName, t.loadError],
  );

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  const isEn = currentLang === FB_VIA_UI.LANG_EN;
  const report = useMemo(() => analyzeFacebookPageStrategy(page, posts, nowTick, currentLang), [page, posts, nowTick, currentLang]);
  const dueScanCount = useMemo(() => scanGroups(posts, nowTick).due.length, [posts, nowTick]);

  useEffect(() => {
    setNowTick(Date.now());
    const intervalId = window.setInterval(() => setNowTick(Date.now()), 30000);
    return () => window.clearInterval(intervalId);
  }, []);

  const freshnessLabels = useMemo<AiPlanFreshnessLabels>(
    () => ({
      justNow: t.aiTimeJustNow,
      minutesAgo: t.aiTimeMinutesAgo,
      hoursAgo: t.aiTimeHoursAgo,
      daysAgo: t.aiTimeDaysAgo,
      minutesShort: t.aiTimeMinutesShort,
      hoursShort: t.aiTimeHoursShort,
      daysShort: t.aiTimeDaysShort,
    }),
    [
      t.aiTimeJustNow,
      t.aiTimeMinutesAgo,
      t.aiTimeHoursAgo,
      t.aiTimeDaysAgo,
      t.aiTimeMinutesShort,
      t.aiTimeHoursShort,
      t.aiTimeDaysShort,
    ],
  );

  const activeHijackPost = useMemo(
    () => (hijackModalPostId ? posts.find((item) => item.id === hijackModalPostId) ?? null : null),
    [hijackModalPostId, posts],
  );

  const currentKey = viaId+"::"+page.folderName;
  const handleScanFollowers = async (explicitPageUrl?: string) => {
    if (scanningFollowers) return;
    const cleanUrl = typeof explicitPageUrl === "string" ? explicitPageUrl.trim() : "";
    setScanningFollowers(true);
    try {
      const result = await requestFacebookViaApi<FacebookFetchPageFollowersResult>(
        FB_VIA_ROUTES.pageFetchFollowers(viaId, page.folderName),
        FB_VIA_ROUTES.METHOD_POST,
        cleanUrl ? { pageUrl: cleanUrl } : {},
      );
      setFollowerPageUrlDraft(result.resolvedPageUrl || result.page.facebookPageUrl || cleanUrl);
      setFollowerLinkModalOpen(false);
      onPageUpdated?.(result.page);
      toast.success(FB_VIA_UI.withCountToken(t.followersScannedToast, result.followersCount.toLocaleString(FB_VIA_UI.LOCALE_EN)));
    } catch (error) {
      if (!cleanUrl && !page.facebookPageUrl && report.linkedUrlPostsCount === 0) {
        setFollowerLinkModalOpen(true);
      } else {
        toast.error(getErrorMessage(error, t.loadError));
      }
    } finally {
      setScanningFollowers(false);
    }
  };

  const handleSaveGraphToken = async (clear = false) => {
    if (savingGraphToken) return;
    setSavingGraphToken(true);
    try {
      const updatedPage = await requestFacebookViaApi<FacebookPage>(
        FB_VIA_ROUTES.pageMeta(viaId, page.folderName),
        FB_VIA_ROUTES.METHOD_PUT,
        clear ? { clearGraphToken: true } : { graphAccessToken: graphTokenInput.trim() },
      );
      onPageUpdated?.(updatedPage);
      setGraphTokenInput("");
      setGraphModalOpen(false);
      toast.success(clear || !updatedPage.hasGraphToken ? t.graphTokenClearedToast : t.graphTokenSavedToast);
    } catch (error) {
      toast.error(getErrorMessage(error, t.loadError));
    } finally {
      setSavingGraphToken(false);
    }
  };

  const handleExecuteBatchScan = async (input: FacebookBatchFetchMetricsInput) => {
    if (syncingAll) return;
    setSyncingAll(true);
    try {
      const result = await requestFacebookViaApi<FacebookBatchFetchMetricsResult>(
        FB_VIA_ROUTES.pageFetchAllMetrics(viaId, page.folderName),
        FB_VIA_ROUTES.METHOD_POST,
        input,
      );
      await loadPosts(true);
      const latestPages = await requestFacebookViaApi<FacebookPage[]>(FB_VIA_ROUTES.pages(viaId)).catch(() => null);
      const refreshedPage = latestPages?.find((item) => item.folderName === page.folderName);
      if (refreshedPage) onPageUpdated?.(refreshedPage);
      setScanModalOpen(false);
      if (result.updatedCount > 0) {
        toast.success(FB_VIA_UI.withCountToken(t.fetchAllMetricsDoneToast, result.updatedCount));
      } else if (!result.failedCount) {
        toast.error(t.loadError);
      }
      if(result.failedCount) toast.error((isEn?"Scan failed · ":"Quét lỗi · ")+result.failedCount+(result.loginRequired?(isEn?" · Facebook requires login":" · Facebook yêu cầu đăng nhập"):""));
      if (result.warning) toast.message(result.warning);
    } catch (error) {
      toast.error(getErrorMessage(error, t.loadError));
    } finally {
      setSyncingAll(false);
    }
  };

  const handlePostUpdated = useCallback((updated: FacebookPost) => {
    updateCachedPagePostItem(updated);
    const cached=getCachedStrategyBundle(updated.viaId,updated.pageFolder);
    if(cached) setCachedStrategyBundle(updated.viaId,updated.pageFolder,{...cached,posts:cached.posts.map(p=>p.id===updated.id?updated:p)});
    setPosts((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    if (replyModalPostId === updated.id) {
      writeOpenCommentReplyModal(updated.viaId, updated.pageFolder, updated);
    }
  }, [replyModalPostId]);

  useEffect(() => {
    if (loading || !replyModalPostId) return;
    if (!posts.some((item) => item.id === replyModalPostId)) {
      setReplyModalPostId(null);
      writeOpenCommentReplyModal(viaId, page.folderName, null);
    }
  }, [loading, page.folderName, posts, replyModalPostId, viaId]);

  const filteredSyncPosts = useMemo(() => {
    const sorted = [...posts].sort((a, b) => b.order - a.order);
    if (syncFilter === FB_STRATEGY_CONSTANTS.SYNC_FILTER_POSTED) {
      return sorted.filter((post) => post.status === FB_VIA_UI.STATUS_POSTED);
    }
    if (syncFilter === FB_STRATEGY_CONSTANTS.SYNC_FILTER_MISSING) {
      return sorted.filter((post) => post.status === FB_VIA_UI.STATUS_POSTED && scanKey(post.postUrl) && !hasAnyPostMetric(post.metrics));
    }
    return sorted;
  }, [posts, syncFilter]);

  const { page: safeMetricsPage, start: rowStart, end: rowEnd } = getPagination(filteredSyncPosts.length, metricsPage, metricsPageSize);
  const visibleSyncRows = useMemo(
    () => filteredSyncPosts.slice(rowStart, rowEnd),
    [filteredSyncPosts, rowStart, rowEnd],
  );
  const syncListLayout = useMemo(
    () => buildSyncListColumnLayout(visibleSyncRows, isEn),
    [visibleSyncRows, isEn],
  );

  const visibleFormatRows = useMemo(
    () => report.weaponRows.filter((row) => row.totalPosts > 0),
    [report.weaponRows],
  );
  const maxFormatAvgLikes = useMemo(
    () => Math.max(1, ...visibleFormatRows.map((row) => row.avgReactions)),
    [visibleFormatRows],
  );
  const alertFindingsCount = useMemo(
    () => report.auditFindings.filter((item) => item.severity !== "ok").length,
    [report.auditFindings],
  );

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
        <Button variant={FB_VIA_UI.UNSTYLED} title={t.retry} className={PS.BTN} onClick={() => void loadPosts()}>
          <span className={S.TRUNCATE}>{t.retry}</span>
        </Button>
      </div>
    );
  }

  const policy = decision(posts, nowTick, currentLang);
  const pageTopic = pageAudience(page, posts, nowTick).topic;
  const budget = linkBudget(posts, vnPlanDate(nowTick), nowTick, briefMode, previousDevelopment, policy, false, pageTopic);
  const activeModeLabel = growthModes[briefMode][isEn ? 1 : 0];
  const ActiveModeIcon = STRATEGY_MODE_ICONS[briefMode];
  const summaryReason =
    budget.limit > policy.quota
      ? isEn
        ? "Enough coverage & 24h samples to trial links by mode."
        : "Đủ độ phủ và mẫu 24h để thử link theo chế độ."
      : policy.reason;
  const budgetTooltip = `${activeModeLabel} · ${budgetLabel(budget, isEn)} · ${summaryReason}`;
  const isReady = budget.remaining > 0;
  const isWarming = report.linkReadiness === FB_STRATEGY_CONSTANTS.READINESS_WARMING;
  const verdictIconClass = isReady ? SS.VERDICT_ICON_READY : isWarming ? SS.VERDICT_ICON_WARMING : SS.VERDICT_ICON_LOCKED;
  const quotaBadgeClass = isReady ? SS.SUMMARY_QUOTA_READY : isWarming ? SS.SUMMARY_QUOTA_WARMING : SS.SUMMARY_QUOTA_LOCKED;
  const stageNames = isEn
    ? (["Foundation", "Link Trial", "Validation", "Expansion", "Sustain"] as const)
    : (["Xây nền", "Thử link", "Xác nhận", "Mở rộng", "Duy trì"] as const);
  const stageDescriptions = isEn
    ? ([
        "0-Link focus. Measure ≥ 75% of published posts.",
        "At ≥ 75% coverage, trial 1 link after 2 standout posts (in ≥ 5 measured) or 3 proven 24h link posts.",
        "Up to 2 links/day at ≥ 75% coverage and ≥ 5 posts with positive Clicks & Reach (≥ 3 this week).",
        "Up to 3 links/day once ≥ 10 posts record positive Clicks & Reach plus GA4 sessions this week.",
        "Maintain up to 3 links/day once ≥ 16 proven posts accumulate with steady revenue over 2 weeks.",
      ] as const)
    : ([
        "Tập trung 0-Link. Đo tối thiểu 75% số bài đã đăng.",
        "Đo ≥ 75%, thử 1 link khi có 2 bài nổi bật (trong ≥ 5 bài đo) hoặc 3 bài có Click & Reach sau 24h.",
        "Tối đa 2 link/ngày khi đo ≥ 75% và có ≥ 5 bài Click & Reach dương (≥ 3 bài tuần này).",
        "Tối đa 3 link/ngày khi có ≥ 10 bài Click & Reach dương và ghi nhận phiên GA4 tuần này.",
        "Duy trì tối đa 3 link/ngày khi có ≥ 16 bài hiệu quả và doanh thu ổn định 2 tuần liên tiếp.",
      ] as const);
  const milestones = [1, 2, 3, 4, 5].map((step) => ({
    step,
    phaseName: stageNames[step - 1],
    ratio: (isEn ? "max " : "tối đa ") + stageLimit(step),
    label: stageNames[step - 1],
    desc: stageDescriptions[step - 1],
    tooltip: stageDescriptions[step - 1],
    done: step < policy.stage,
    active: step === policy.stage,
  }));
  const stageHeadline = isEn
    ? `Stage ${policy.stage}/5 · ${stageNames[policy.stage - 1]}`
    : `Mức ${policy.stage}/5 · ${stageNames[policy.stage - 1]}`;
  const quotaBadgeLabel = isEn ? `Today · ${budget.remaining}/${budget.limit} links left` : `Hôm nay · Còn ${budget.remaining}/${budget.limit} link`;

  return (
    <div className={SS.ROOT}>
      <div className={SS.SUMMARY_STRIP}>
        <div className={SS.SUMMARY_STAGE_LEFT}>
          <div className={verdictIconClass}>
            {isReady ? <Unlock className={S.ICON_4} /> : isWarming ? <Flame className={S.ICON_4} /> : <Lock className={S.ICON_4} />}
          </div>
          <div className={SS.SUMMARY_STAGE_TEXT_COL}>
            <div className={SS.SUMMARY_STAGE_HEAD}>
              <h3 className={SS.SUMMARY_STAGE_TITLE}>{stageHeadline}</h3>
              <span
                className="box-border inline-flex h-6 min-h-[24px] max-h-[24px] items-center gap-1 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-2 text-[11px] font-bold text-[var(--studio-text-secondary)] leading-none shrink-0"
                title={budgetTooltip}>
                <ActiveModeIcon className="h-3 w-3 text-[var(--studio-accent)] shrink-0" aria-hidden="true" />
                <span>{activeModeLabel}</span>
              </span>
              <span className={quotaBadgeClass} title={budgetTooltip}>
                <Link2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{quotaBadgeLabel}</span>
              </span>
              {(budget.placed > 0 || budget.reserved > 0) && (
                <span
                  className="box-border inline-flex h-6 min-h-[24px] max-h-[24px] items-center gap-1 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-2 font-mono text-[11px] font-bold text-[var(--studio-text-secondary)] leading-none shrink-0"
                  title={budgetTooltip}>
                  <span>{isEn ? `Linked ${budget.placed} · Booked ${budget.reserved}` : `Đã gắn ${budget.placed} · Đã hẹn ${budget.reserved}`}</span>
                </span>
              )}
              {budget.unknown > 0 && (
                <span
                  className="box-border inline-flex h-6 min-h-[24px] max-h-[24px] items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/12 px-2 text-[11px] font-bold text-amber-500 leading-none shrink-0"
                  title={budgetTooltip}>
                  <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{isEn ? `Provisional ${budget.unknown}` : `Tạm tính ${budget.unknown}`}</span>
                </span>
              )}
            </div>
            <p className={SS.SUMMARY_REASON_LINE} title={budgetTooltip}>
              {summaryReason}
            </p>
          </div>
        </div>

        <div className={SS.SUMMARY_KPIS_RIGHT}>
          <Button
            variant={FB_VIA_UI.UNSTYLED}
            type={FB_VIA_UI.TYPE_BUTTON}
            disabled={scanningFollowers}
            title={isEn ? "Followers · Click to scan latest count" : "Người theo dõi · Nhấn để quét cập nhật"}
            onClick={() => void handleScanFollowers()}
            className={SS.SUMMARY_KPI_BTN}>
            {scanningFollowers ? <LoadingIcon className={PS.ICON_3_5_SPIN} /> : <Users className="h-3.5 w-3.5 text-[var(--studio-accent)] shrink-0" />}
            <span>{t.followersLabel}</span>
            <span className={SS.SUMMARY_KPI_VALUE}>
              {Math.max(0, page.followersCount ?? 0).toLocaleString(FB_VIA_UI.LOCALE_EN)}
            </span>
            {!scanningFollowers && <RefreshCw className="h-3 w-3 text-[var(--studio-text-muted)] shrink-0" aria-hidden="true" />}
          </Button>

          {report.trackedPostsCount < report.postedCount ? (
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              title={isEn ? "Click to filter unmeasured posts" : "Nhấn để xem các bài chưa đo số liệu"}
              onClick={() => {
                if (report.untrackedPostedCount > 0) {
                  setActiveSubview(FB_STRATEGY_CONSTANTS.SUBVIEW_METRICS);
                  setSyncFilter(FB_STRATEGY_CONSTANTS.SYNC_FILTER_MISSING);
                  setMetricsPage(FB_VIA_PAGINATION.FIRST_PAGE);
                } else {
                  setShortcut("missingUrl");
                  setScanModalOpen(true);
                }
              }}
              className={SS.SUMMARY_KPI_BTN}>
              <BarChart3 className="h-3.5 w-3.5 text-cyan-500 shrink-0" />
              <span>{t.strategyStatTracked}</span>
              <span className={SS.SUMMARY_KPI_VALUE}>{`${report.trackedPostsCount}/${report.postedCount}`}</span>
            </Button>
          ) : (
            <span className={SS.SUMMARY_KPI_PILL}>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              <span>{t.strategyStatTracked}</span>
              <span className={SS.SUMMARY_KPI_VALUE}>{`${report.trackedPostsCount}/${report.postedCount}`}</span>
            </span>
          )}

          <span
            className={SS.SUMMARY_KPI_PILL}
            title={FB_VIA_UI.withCountToken(t.strategyStatPeakLikes, report.maxReactions)}>
            <Heart className="h-3.5 w-3.5 text-pink-500 shrink-0" />
            <span>{t.strategyStatAvgLikes}</span>
            <span className={SS.SUMMARY_KPI_VALUE}>{report.avgReactions.toLocaleString("en-US")}</span>
          </span>

          <span className={SS.SUMMARY_KPI_PILL} title={t.strategyStatBreakoutGoal}>
            <Flame className="h-3.5 w-3.5 text-amber-500 shrink-0" />
            <span>{t.strategyStatBreakout}</span>
            <span className={SS.SUMMARY_KPI_VALUE}>{report.breakoutPostsCount}</span>
          </span>

          <Button
            variant={FB_VIA_UI.UNSTYLED}
            type={FB_VIA_UI.TYPE_BUTTON}
            title={isEn ? "View 5-stage link unlock rules" : "Xem quy tắc 5 mức mở link"}
            onClick={() => setStageGuideModalOpen(true)}
            className={SS.SUMMARY_KPI_BTN}>
            <HelpCircle className="h-3.5 w-3.5 text-cyan-500 shrink-0" />
            <span>{isEn ? "5-Stage Rules" : "Quy tắc 5 mức"}</span>
          </Button>
        </div>
      </div>

      <div className={SS.SUBNAV_BAR}>
        <div className={SS.SUBNAV_LEFT}>
          <div className={PS.FILTER_GROUP}>
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              aria-pressed={activeSubview === FB_STRATEGY_CONSTANTS.SUBVIEW_METRICS}
              title={t.strategySubviewMetrics}
              onClick={() => setActiveSubview(FB_STRATEGY_CONSTANTS.SUBVIEW_METRICS)}
              className={cn(PS.FILTER_SEG_BASE, activeSubview === FB_STRATEGY_CONSTANTS.SUBVIEW_METRICS ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE)}>
              <Link2 className={PS.ICON_3_5} />
              <span className={S.TRUNCATE}>{t.strategySubviewMetrics}</span>
              <span className={PS.FILTER_COUNT}>{FB_VIA_UI.filterCount(report.postedCount)}</span>
            </Button>

            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              aria-pressed={activeSubview === FB_STRATEGY_CONSTANTS.SUBVIEW_INSIGHTS}
              title={t.strategySubviewInsights}
              onClick={() => setActiveSubview(FB_STRATEGY_CONSTANTS.SUBVIEW_INSIGHTS)}
              className={cn(PS.FILTER_SEG_BASE, activeSubview === FB_STRATEGY_CONSTANTS.SUBVIEW_INSIGHTS ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE)}>
              <BarChart3 className={PS.ICON_3_5} />
              <span className={S.TRUNCATE}>{t.strategySubviewInsights}</span>
              {alertFindingsCount > 0 && <span className={SS.SUBNAV_ALERT_COUNT}>{alertFindingsCount}</span>}
            </Button>

            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              aria-pressed={activeSubview === FB_STRATEGY_CONSTANTS.SUBVIEW_OVERVIEW}
              title={t.strategySubviewOverview}
              onClick={() => setActiveSubview(FB_STRATEGY_CONSTANTS.SUBVIEW_OVERVIEW)}
              className={cn(
                PS.FILTER_SEG_BASE,
                activeSubview === FB_STRATEGY_CONSTANTS.SUBVIEW_OVERVIEW ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE,
              )}>
              <Activity className={PS.ICON_3_5} />
              <span className={S.TRUNCATE}>{t.strategySubviewOverview}</span>
            </Button>
          </div>
        </div>

        <div className={SS.SUBNAV_RIGHT}>
          {activeSubview === FB_STRATEGY_CONSTANTS.SUBVIEW_METRICS && (
            <>
              <div className={PS.FILTER_GROUP}>
                {(
                  [
                    { key: FB_STRATEGY_CONSTANTS.SYNC_FILTER_POSTED, label: t.strategyFilterPostedOnly, count: report.postedCount },
                    { key: FB_STRATEGY_CONSTANTS.SYNC_FILTER_MISSING, label: t.strategyFilterMissingMetrics, count: report.untrackedPostedCount },
                    { key: FB_STRATEGY_CONSTANTS.SYNC_FILTER_ALL, label: t.strategyFilterAllPosts, count: report.totalPosts },
                  ] as const
                ).map((tab) => {
                  const active = syncFilter === tab.key;
                  return (
                    <Button
                      key={tab.key}
                      variant={FB_VIA_UI.UNSTYLED}
                      type={FB_VIA_UI.TYPE_BUTTON}
                      aria-pressed={active}
                      title={tab.label}
                      onClick={() => {
                        setSyncFilter(tab.key);
                        setMetricsPage(FB_VIA_PAGINATION.FIRST_PAGE);
                      }}
                      className={cn(PS.FILTER_SEG_BASE, active ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE)}>
                      <span className={S.TRUNCATE}>{tab.label}</span>
                      <span className={PS.FILTER_COUNT}>{FB_VIA_UI.filterCount(tab.count)}</span>
                    </Button>
                  );
                })}
              </div>
              <Button
                variant={FB_VIA_UI.UNSTYLED}
                type={FB_VIA_UI.TYPE_BUTTON}
                title={t.graphModalTitle}
                onClick={() => setGraphModalOpen(true)}
                className={cn(PS.BTN, page.hasGraphToken && PS.BTN_OVERDUE, graphModalOpen && S.BTN_ACTIVE)}>
                <KeyRound className={PS.ICON_3_5} />
                <span className={S.TRUNCATE}>{page.hasGraphToken ? t.graphApiActiveBtn : t.graphApiBtn}</span>
              </Button>
            </>
          )}

          <Button
            variant={FB_VIA_UI.UNSTYLED}
            type={FB_VIA_UI.TYPE_BUTTON}
            title={dueScanCount > 0 ? `${t.fetchAllMetricsTitle}\n${t.dueScanToolbarTitle}` : t.fetchAllMetricsTitle}
            disabled={syncingAll}
            onClick={() => {
              // Posts at a checkpoint open pre-filtered; the modal still lets the user pick any group.
              setShortcut(dueScanCount > 0 ? "due" : undefined);
              setScanModalOpen(true);
            }}
            className={cn(PS.BTN, scanModalOpen && S.BTN_ACTIVE)}>
            {syncingAll ? <LoadingIcon className={PS.ICON_3_5_SPIN} /> : <RefreshCw className={PS.ICON_3_5} />}
            <span className={S.TRUNCATE}>
              {report.linkedUrlPostsCount > 0 ? `${t.fetchAllMetricsBtn} (${report.linkedUrlPostsCount})` : t.fetchAllMetricsBtn}
              {dueScanCount > 0 && <span className={SS.DUE_SCAN_COUNT}>{dueScanCount}</span>}
            </span>
          </Button>

          <LayoutLibrary posts={posts} buttonClass={PS.BTN} lang={currentLang} />
          <Button
            variant={FB_VIA_UI.UNSTYLED}
            type={FB_VIA_UI.TYPE_BUTTON}
            title={t.aiAnalyzeTitle}
            disabled={syncingAll}
            onClick={() => setOptionsPage(currentKey)}
            className={SS.BTN_AI_ANALYZE}>
            {copiedKey === scope+"-brief" ? <CheckCircle2 className={S.ICON_3_5_COPIED} /> : <Copy className={PS.ICON_3_5} />}
            <span className={S.TRUNCATE}>{t.aiAnalyzeBtn}</span>
          </Button>

          <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.refresh} aria-label={t.refresh} onClick={() => void loadPosts()} className={cn(S.BTN, S.BTN_HEADER_ICON)}>
            <RefreshCw className={S.ICON_3_5} />
          </Button>
        </div>
      </div>

      {activeSubview === FB_STRATEGY_CONSTANTS.SUBVIEW_OVERVIEW && (
        <MarketingDashboard
          openScan={filter=>{setShortcut(filter);setScanModalOpen(true);}}
          key={`${viaId}:${page.folderName}`}
          page={page}
          posts={posts}
          lang={currentLang}
          onUpdate={handlePostUpdated}
        />
      )}
      {activeSubview === FB_STRATEGY_CONSTANTS.SUBVIEW_METRICS && (
        <>
          <div ref={scrollRef} className={SS.SCROLL}>
            {visibleSyncRows.length === 0 ? (
              <div className={PS.EMPTY_BOX}>
                <div className={PS.EMPTY_ICON_WRAP}>
                  <FileText className={PS.EMPTY_ICON} />
                </div>
                <p className={PS.EMPTY_TEXT}>{t.noPostsOnDate}</p>
              </div>
            ) : (
              <div className={SS.SYNC_LIST}>
                {visibleSyncRows.map((post) => {
                  const weapon = report.postWeaponsByFolder[post.folderName];
                  return (
                    <PostSyncCompactRow
                      key={post.id}
                      post={post}
                      en={isEn}
                      weaponTag={weapon?.shortTag || t.mediaPhoto}
                      weaponName={weapon?.name || ""}
                      freshnessLabels={freshnessLabels}
                      nowMs={nowTick}
                      syncLayout={syncListLayout}
                      t={t}
                      onPostUpdated={handlePostUpdated}
                      onOpenHijackModal={(target) => setHijackModalPostId(target.id)}
                      onOpenReplyModal={(target) => {
                        setReplyModalPostId(target.id);
                        writeOpenCommentReplyModal(viaId, page.folderName, target);
                      }}
                    />
                  );
                })}
              </div>
            )}
          </div>

          <FacebookPaginationBar
            page={safeMetricsPage}
            pageSize={metricsPageSize}
            totalCount={filteredSyncPosts.length}
            t={t}
            onPageChange={(nextPage) => {
              setMetricsPage(nextPage);
              scrollRef.current?.scrollTo({ top: 0 });
            }}
            onPageSizeChange={(nextSize) => {
              setMetricsPageSize(nextSize);
              setMetricsPage(FB_VIA_PAGINATION.FIRST_PAGE);
              scrollRef.current?.scrollTo({ top: 0 });
            }}
          />
        </>
      )}

      {activeSubview === FB_STRATEGY_CONSTANTS.SUBVIEW_INSIGHTS && (
        <div className={SS.INSIGHTS_GRID}>
          <div className={SS.SECTION_CARD}>
            <div className={SS.SECTION_HEAD}>
              <div>
                <h4 className={SS.SECTION_TITLE}>
                  <BarChart3 className="h-4 w-4 text-[var(--studio-accent)] shrink-0" />
                  <span>{t.strategyWeaponsTitle}</span>
                </h4>
                <p className={SS.SECTION_SUB}>{t.strategyWeaponsSub}</p>
              </div>
            </div>
            <div className={SS.ORIGIN_DUEL_GRID}>
              <div className={SS.ORIGIN_DUEL_CARD_AI}>
                <span className={SS.ORIGIN_DUEL_LABEL_AI}>
                  <Sparkles className={PS.ICON_3_FUCHSIA} />
                  <span>{t.originDuelAiTitle}</span>
                </span>
                <div className={SS.ORIGIN_DUEL_STATS}>
                  <span className={SS.FORMAT_COUNT_TAG}>
                    {`${report.imageOriginDuel.aiTrackedPosts}/${report.imageOriginDuel.aiTotalPosts} ${isEn ? "measured" : "đã đo"}`}
                  </span>
                  <span className={SS.FORMAT_AVG_TAG}>
                    {report.imageOriginDuel.aiTrackedPosts ? FB_VIA_UI.withCountToken(t.strategyWeaponAvgReact, report.imageOriginDuel.aiAvgReactions) : (isEn ? "Unmeasured" : "Chưa đo")}
                  </span>
                </div>
              </div>
              <div className={SS.ORIGIN_DUEL_CARD_REAL}>
                <span className={SS.ORIGIN_DUEL_LABEL_REAL}>
                  <ImageIcon className={PS.ICON_3_EMERALD} />
                  <span>{t.originDuelRealTitle}</span>
                </span>
                <div className={SS.ORIGIN_DUEL_STATS}>
                  <span className={SS.FORMAT_COUNT_TAG}>
                    {`${report.imageOriginDuel.realTrackedPosts}/${report.imageOriginDuel.realTotalPosts} ${isEn ? "measured" : "đã đo"}`}
                  </span>
                  <span className={SS.FORMAT_AVG_TAG}>
                    {report.imageOriginDuel.realTrackedPosts ? FB_VIA_UI.withCountToken(t.strategyWeaponAvgReact, report.imageOriginDuel.realAvgReactions) : (isEn ? "Unmeasured" : "Chưa đo")}
                  </span>
                </div>
              </div>
            </div>
            <div className={cn(SS.FORMAT_LIST, !visibleFormatRows.length && "flex flex-col")}>
              {!visibleFormatRows.length && (
                <div className="flex-1 h-full min-h-[200px] w-full rounded-xl border border-dashed border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-6 flex flex-col items-center justify-center text-center">
                  <p className={SS.FORMAT_HINT}>{isEn ? "No published posts yet" : "Chưa có bài đã đăng"}</p>
                </div>
              )}
              {visibleFormatRows.map((row, idx) => {
                const isTopPerformer = idx === 0 && row.reactionCount >= 5 && row.avgReactions > 0 &&
                  visibleFormatRows.some(other=>other.reactionCount>=5 && other.avgReactions<row.avgReactions) &&
                  row.avgReactions !== visibleFormatRows[1]?.avgReactions;
                const barWidth = row.avgReactions > 0 ? Math.max(8, Math.round((row.avgReactions / maxFormatAvgLikes) * 100)) : 0;
                return (
                  <div key={row.code} className={cn(SS.FORMAT_CARD, isTopPerformer && SS.FORMAT_CARD_BEST)}>
                    <div className={SS.FORMAT_TOP}>
                      <div className={SS.FORMAT_TITLE_GROUP}>
                        <span className={SS.FORMAT_TITLE} title={row.name}>
                          {row.name}
                        </span>
                        {isTopPerformer && <span className={SS.FORMAT_BEST_BADGE}>{t.strategyBestFormatBadge}</span>}
                      </div>
                      <div className={SS.FORMAT_NUMS}>
                        <span className={SS.FORMAT_COUNT_TAG}>{`${row.trackedPosts}/${row.totalPosts} ${isEn ? "measured" : "đã đo"}`}</span>
                        <span className={SS.FORMAT_AVG_TAG}>{row.reactionCount ? FB_VIA_UI.withCountToken(t.strategyWeaponAvgReact, row.avgReactions) : (isEn ? "Unmeasured" : "Chưa đo")}</span>
                      </div>
                    </div>
                    <div className={SS.FORMAT_BAR_TRACK}>
                      <div className={isTopPerformer ? SS.FORMAT_BAR_FILL_BEST : SS.FORMAT_BAR_FILL} style={{ width: `${barWidth}%` }} />
                    </div>
                    <p className={SS.FORMAT_HINT}>
                      {row.trackedPosts > 0
                        ? (isEn ? "Avg comments / shares · " : "TB bình luận / chia sẻ · ") + (row.avgComments ?? "—") + " / " + (row.avgShares ?? "—")
                        : (isEn ? "No measured posts yet" : "Chưa có bài đã đo")}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className={SS.SECTION_CARD}>
            <div className={SS.SECTION_HEAD}>
              <div>
                <h4 className={SS.SECTION_TITLE}>
                  <ShieldAlert className={S.ICON_4_ROSE} />
                  <span>{t.strategyAuditTitle}</span>
                </h4>
                <p className={SS.SECTION_SUB}>{t.strategyAuditSub}</p>
              </div>
            </div>
            <div className={cn(SS.AUDIT_LIST, !report.auditFindings.length && "flex flex-col")}>
              {!report.auditFindings.length && (
                <div className="flex-1 h-full min-h-[200px] w-full rounded-xl border border-dashed border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-6 flex flex-col items-center justify-center text-center">
                  <p className={SS.FORMAT_HINT}>{t.noPostsOnDate}</p>
                </div>
              )}
              {report.auditFindings.map((finding) => {
                const severityConfig = {
                  critical: { itemCls: SS.AUDIT_ITEM_CRITICAL, iconBoxCls: SS.AUDIT_ICON_BOX_CRITICAL, Icon: ShieldAlert },
                  warn: { itemCls: SS.AUDIT_ITEM_WARN, iconBoxCls: SS.AUDIT_ICON_BOX_WARN, Icon: AlertTriangle },
                  ok: { itemCls: SS.AUDIT_ITEM_OK, iconBoxCls: SS.AUDIT_ICON_BOX_OK, Icon: CheckCircle2 },
                }[finding.severity];
                const FindingIcon = severityConfig.Icon;
                const findingCopyKey = FB_VIA_UI.strategyCopyKey(page.folderName, `audit-${finding.id}`);
                const findingOpenUrl = finding.actionPostUrl ? resolveHttpUrl(finding.actionPostUrl) : "";
                const actionCode = finding.actionCodeLabel || "";
                return (
                  <div key={finding.id} className={severityConfig.itemCls}>
                    <span className={severityConfig.iconBoxCls} aria-hidden="true">
                      <FindingIcon className="h-4 w-4 shrink-0" />
                    </span>
                    <div className={S.MIN_W_0_FLEX_1}>
                      <p className={cn(S.CLEAR_TITLE_BASE, "mb-0.5 leading-snug")}>{finding.title}</p>
                      <p className={S.HUB_STEP_DESC}>{finding.detail}</p>
                      {(finding.actionPostId || finding.actionCopyText || findingOpenUrl) && actionCode && (
                        <div className={SS.AUDIT_ACTION_ROW}>
                          {finding.actionPostId && (
                            <Button
                              variant={FB_VIA_UI.UNSTYLED}
                              type={FB_VIA_UI.TYPE_BUTTON}
                              title={FB_VIA_UI.withCodeToken(t.aiHijackOpenMatcherBtn, actionCode)}
                              onClick={() => setHijackModalPostId(finding.actionPostId!)}
                              className={SS.AUDIT_ACTION_BTN}>
                              <Link2 className={PS.ICON_3_5} />
                              <span className={S.TRUNCATE}>{FB_VIA_UI.withCodeToken(t.aiHijackOpenMatcherBtn, actionCode)}</span>
                            </Button>
                          )}
                          {finding.actionCopyText && (
                            <Button
                              variant={FB_VIA_UI.UNSTYLED}
                              type={FB_VIA_UI.TYPE_BUTTON}
                              title={FB_VIA_UI.withCodeToken(t.aiHijackCopyBtn, actionCode)}
                              onClick={() => void copyText(finding.actionCopyText || "", findingCopyKey, t.copied)}
                              className={cn(SS.AUDIT_ACTION_BTN, copiedKey === findingCopyKey && S.BTN_ACTIVE)}>
                              {copiedKey === findingCopyKey ? <CheckCircle2 className={PS.ICON_3_5_COPIED} /> : <Copy className={PS.ICON_3_5} />}
                              <span className={S.TRUNCATE}>{FB_VIA_UI.withCodeToken(t.aiHijackCopyBtn, actionCode)}</span>
                            </Button>
                          )}
                          {findingOpenUrl && (
                            <Button
                              variant={FB_VIA_UI.UNSTYLED}
                              type={FB_VIA_UI.TYPE_BUTTON}
                              title={FB_VIA_UI.withCodeToken(t.aiHijackOpenPostBtn, actionCode)}
                              onClick={() => window.open(findingOpenUrl, FB_VIA_UI.TARGET_BLANK, FB_VIA_UI.REL_NOOPENER)}
                              className={SS.AUDIT_ACTION_BTN}>
                              <ArrowUpRight className={PS.ICON_3_5} />
                              <span className={S.TRUNCATE}>{FB_VIA_UI.withCodeToken(t.aiHijackOpenPostBtn, actionCode)}</span>
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <Modal
        isOpen={graphModalOpen}
        onClose={() => !savingGraphToken && setGraphModalOpen(false)}
        maxWidth={FB_VIA_UI.MODAL_XL}
        title={
          <div className={S.MODAL_TITLE_WRAP}>
            <div className={S.MODAL_TITLE_ICON}>
              <KeyRound className={S.ICON_4} />
            </div>
            <div className={S.MIN_W_0_LEFT}>
              <div className={S.MODAL_TITLE_TEXT}>{t.graphModalTitle}</div>
            </div>
          </div>
        }
        footer={
          <>
            {page.hasGraphToken && (
              <Button
                variant={FB_VIA_UI.UNSTYLED}
                type={FB_VIA_UI.TYPE_BUTTON}
                title={t.graphTokenClearBtn}
                disabled={savingGraphToken}
                onClick={() => void handleSaveGraphToken(true)}
                className={cn(S.BTN, S.BTN_DANGER)}>
                <Trash2 className={S.ICON_3_5} />
                <span className={S.TRUNCATE}>{t.graphTokenClearBtn}</span>
              </Button>
            )}
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              title={t.cancel}
              disabled={savingGraphToken}
              onClick={() => setGraphModalOpen(false)}
              className={S.BTN}>
              <X className={S.ICON_3_5} />
              <span className={S.TRUNCATE}>{t.cancel}</span>
            </Button>
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              title={t.graphTokenSaveBtn}
              disabled={savingGraphToken || !graphTokenInput.trim()}
              onClick={() => void handleSaveGraphToken(false)}
              className={cn(S.BTN, S.BTN_PRIMARY)}>
              {savingGraphToken ? <LoadingIcon className={S.ICON_3_5_SPIN} /> : <Check className={S.ICON_3_5} />}
              <span className={S.TRUNCATE}>{t.graphTokenSaveBtn}</span>
            </Button>
          </>
        }>
        <div className={S.SPACE_Y_4}>
          <div className={S.DELETE_HINT}>{t.graphModalDesc}</div>
          {page.hasGraphToken && (
            <div className={PS.BLOG_BADGE_UPLOADED}>
              <ShieldCheck className={PS.ICON_3_5} />
              <span>{t.graphTokenSavedBadge}</span>
            </div>
          )}
          <label className={S.FIELD}>
            <span className={S.FIELD_HEAD}>{t.graphTokenFieldLabel}</span>
            <StudioInput
              type={FB_VIA_UI.TYPE_PASSWORD}
              value={graphTokenInput}
              onChange={(event) => setGraphTokenInput(event.target.value)}
              placeholder={t.graphTokenPlaceholder}
              autoComplete={FB_VIA_UI.AUTO_COMPLETE_OFF}
              className={cn(S.CONTROL, S.CONTROL_MONO)}
            />
          </label>
        </div>
      </Modal>

      <Modal
        isOpen={followerLinkModalOpen}
        onClose={() => !scanningFollowers && setFollowerLinkModalOpen(false)}
        maxWidth={FB_VIA_UI.MODAL_XL}
        title={
          <div className={S.MODAL_TITLE_WRAP}>
            <div className={S.MODAL_TITLE_ICON}>
              <Users className={S.ICON_4} />
            </div>
            <div className={S.MIN_W_0_LEFT}>
              <div className={S.MODAL_TITLE_TEXT}>{t.followersModalTitle}</div>
            </div>
          </div>
        }
        footer={
          <>
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              title={t.cancel}
              disabled={scanningFollowers}
              onClick={() => setFollowerLinkModalOpen(false)}
              className={S.BTN}>
              <X className={S.ICON_3_5} />
              <span className={S.TRUNCATE}>{t.cancel}</span>
            </Button>
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              title={t.followersModalConfirmBtn}
              disabled={scanningFollowers || !followerPageUrlDraft.trim()}
              onClick={() => void handleScanFollowers(followerPageUrlDraft)}
              className={cn(S.BTN, S.BTN_PRIMARY)}>
              {scanningFollowers ? <LoadingIcon className={S.ICON_3_5_SPIN} /> : <RefreshCw className={S.ICON_3_5} />}
              <span className={S.TRUNCATE}>{scanningFollowers ? t.followersScanningBtn : t.followersModalConfirmBtn}</span>
            </Button>
          </>
        }>
        <div className={S.SPACE_Y_4}>
          <div className={S.DELETE_HINT}>{t.followersModalDesc}</div>
          <label className={S.FIELD}>
            <span className={S.FIELD_HEAD}>{t.followersPageUrlLabel}</span>
            <StudioInput
              type={FB_VIA_UI.TYPE_TEXT}
              value={followerPageUrlDraft}
              onChange={(event) => setFollowerPageUrlDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === FB_VIA_UI.KEY_ENTER && followerPageUrlDraft.trim()) {
                  void handleScanFollowers(followerPageUrlDraft);
                }
              }}
              placeholder={t.followersPageUrlPlaceholder}
              autoComplete={FB_VIA_UI.AUTO_COMPLETE_OFF}
              className={cn(S.CONTROL, S.CONTROL_MONO)}
            />
          </label>
        </div>
      </Modal>

      <Modal
        isOpen={stageGuideModalOpen}
        onClose={() => setStageGuideModalOpen(false)}
        maxWidth={FB_VIA_UI.MODAL_4XL}
        title={
          <div className={S.MODAL_TITLE_WRAP}>
            <div className={S.MODAL_TITLE_ICON}>
              <HelpCircle className={S.ICON_4} />
            </div>
            <div className={S.MIN_W_0_LEFT}>
              <div className={S.MODAL_TITLE_TEXT}>{isEn ? "5-Stage Link Unlock Rules" : "Quy tắc 5 mức mở Link"}</div>
              <p className={S.MODAL_TITLE_SUB}>
                {isEn
                  ? `Stage ${policy.stage}/5 (${stageNames[policy.stage - 1]}) · ${policy.proof} proven 24h link posts · ${policy.strong} ≥500 (7d)`
                  : `Mức ${policy.stage}/5 (${stageNames[policy.stage - 1]}) · ${policy.proof} bài có Reach & Click 24h · ${policy.strong} bài ≥500 (7 ngày)`}
              </p>
            </div>
          </div>
        }
        footer={
          <Button
            variant="primary"
            type={FB_VIA_UI.TYPE_BUTTON}
            onClick={() => setStageGuideModalOpen(false)}>
            <Check className={S.ICON_3_5} />
            <span>{t.strategyGuideCloseBtn}</span>
          </Button>
        }>
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {milestones.map((m) => (
              <div
                key={m.step}
                className={
                  m.done
                    ? SS.GUIDE_CARD_DONE
                    : m.active
                      ? SS.GUIDE_CARD_CURRENT
                      : SS.GUIDE_CARD_IDLE
                }>
                <div className={SS.GUIDE_CARD_TOP}>
                  <div className={SS.GUIDE_CARD_HEAD}>
                    <span
                      className={
                        m.done
                          ? SS.GUIDE_STEP_BADGE_DONE
                          : m.active
                            ? SS.GUIDE_STEP_BADGE_CURRENT
                            : SS.GUIDE_STEP_BADGE
                      }
                      title={isEn ? `Stage ${m.step} · ${m.ratio} link` : `Mức ${m.step} · ${m.ratio} link`}>
                      {isEn ? `Stage ${m.step} · ${m.ratio} link` : `Mức ${m.step} · ${m.ratio} link`}
                    </span>
                    {m.done ? (
                      <span className={SS.GUIDE_STAGE_STATUS_DONE}>{isEn ? "Done" : "Đã qua"}</span>
                    ) : m.active ? (
                      <span className={SS.GUIDE_STAGE_STATUS_NEXT}>{isEn ? "Current" : "Hiện tại"}</span>
                    ) : (
                      <span className={SS.GUIDE_STAGE_STATUS_IDLE}>{isEn ? "Locked" : "Chưa mở"}</span>
                    )}
                  </div>
                  <div
                    className={
                      m.done
                        ? SS.GUIDE_METRIC_HERO_DONE
                        : m.active
                          ? SS.GUIDE_METRIC_HERO_CURRENT
                          : SS.GUIDE_METRIC_HERO
                    }>
                    {m.phaseName}
                  </div>
                  <div
                    className={
                      m.done
                        ? SS.GUIDE_MEANING_TEXT_DONE
                        : m.active
                          ? SS.GUIDE_MEANING_TEXT_CURRENT
                          : SS.GUIDE_MEANING_TEXT
                    }>
                    {m.desc}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className={SS.GUIDE_RULE_TILE}>
            <div className={SS.GUIDE_RULE_HEAD}>
              <ShieldAlert className={PS.ICON_3_5_AMBER} />
              <span>{isEn ? "Automatic Reach Guardrail" : "Bảo vệ Reach tự động"}</span>
            </div>
            <div className={SS.GUIDE_RULE_DESC}>
              {isEn
                ? "Steps back 1 stage if median Reach or Clicks/post drops > 25% week-over-week (≥ 3 measured posts/week). Recommends safe ratios only; never auto-publishes."
                : "Tự lùi 1 mức khi trung vị Reach hoặc Click/bài giảm trên 25% so với tuần trước (≥ 3 bài/tuần). Chỉ đề xuất tỷ lệ an toàn, không tự đăng."}
            </div>
          </div>
        </div>
      </Modal>

      <FacebookBatchMetricsScanModal
        en={isEn} shortcut={shortcut} now={nowTick}
        key={scope}
        scope={scope}
        isOpen={scanModalOpen}
        posts={posts}
        postWeaponsByFolder={report.postWeaponsByFolder}
        hasGraphToken={Boolean(page.hasGraphToken)}
        scanning={syncingAll}
        t={t}
        onClose={() => setScanModalOpen(false)}
        onPostUpdated={handlePostUpdated}
        onConfirmScan={(input) => void handleExecuteBatchScan(input)}
      />



      {optionsPage === currentKey && (
        <FacebookAnalysisOptionsModal scope={scope} lastOptions={{mode:briefMode}} previous={previousDevelopment} posts={posts} pageName={page.name} topic={pageAudience(page, posts).topic} en={isEn}
          onClose={()=>setOptionsPage("")}
          onStart={async options=>{
            try {
              const data=await loadBriefData(page,viaId);
              if(activePageKeyRef.current!==currentKey) return;
              const peerHistory = await relatedHistory(page, data.posts, options.targetDate || vnPlanDate(Date.now(),1),
                () => requestFacebookViaApi<FacebookPage[]>(FB_VIA_ROUTES.pages(viaId)),
                folder => requestFacebookViaApi<FacebookPost[]>(FB_VIA_ROUTES.posts(viaId,folder,FB_VIA_SCAN.SCOPE_POST)));
              if(activePageKeyRef.current!==currentKey) return;
              const brief=await completeBrief({...data,options,peerHistory,previous:previousDevelopment},viaId);
              if(activePageKeyRef.current!==currentKey) return;
              if(await copyText(brief.text,scope+"-brief",isEn?"Production prompt copied. Paste into your AI.":"Đã chép lệnh phân tích và tạo bài nháp. Hãy dán vào AI.")){
                saveBriefMode(options.mode??"auto");
                if(brief.recoveryStart) saveRecoveryStart(brief.recoveryStart);
                if(options.mode==="launch" && brief.startDate) saveLaunchStart(brief.startDate);
                setOptionsPage("");
              }
            } catch(error){ toast.error(getErrorMessage(error,t.loadError)); }
          }}
          onCopyAll={async ({ targetDate, restartLaunch }) => {
            try {
              const data = await loadBriefData(page, viaId);
              if (activePageKeyRef.current !== currentKey) return;
              const peerHistory = await relatedHistory(
                page,
                data.posts,
                targetDate || vnPlanDate(Date.now(), 1),
                () => requestFacebookViaApi<FacebookPage[]>(FB_VIA_ROUTES.pages(viaId)),
                (folder) => requestFacebookViaApi<FacebookPost[]>(FB_VIA_ROUTES.posts(viaId, folder, FB_VIA_SCAN.SCOPE_POST)),
              );
              if (activePageKeyRef.current !== currentKey) return;
              const allBriefs = await completeAllBriefs(
                {
                  ...data,
                  peerHistory,
                  previous: previousDevelopment,
                  targetDate,
                  restartLaunch,
                  en: isEn,
                },
                viaId,
              );
              if (activePageKeyRef.current !== currentKey) return;
              const copied = await copyText(
                allBriefs.text,
                `${scope}-brief`,
                isEn
                  ? `Copied all ${allBriefs.count} growth-mode plans (separated by mode).`
                  : `Đã chép toàn bộ ${allBriefs.count} kế hoạch theo từng chế độ phát triển Page.`,
              );
              if (copied) {
                setOptionsPage("");
              }
            } catch (error) {
              toast.error(getErrorMessage(error, t.loadError));
            }
          }}
        />
      )}
      <FacebookPostLinkHijackModal
        previous={previousDevelopment}
        page={page}
        key={activeHijackPost?.id ?? "closed"}
        post={activeHijackPost}
        weaponTag={
          (activeHijackPost && report.postWeaponsByFolder[activeHijackPost.folderName]?.shortTag) || t.mediaPhoto
        }
        freshnessLabels={freshnessLabels}
        nowMs={nowTick}
        currentLang={currentLang}
        copiedKey={copiedKey}
        t={t}
        onCopyText={copyText}
        onPostUpdated={handlePostUpdated}
        onClose={() => setHijackModalPostId(null)}
      />
      <FacebookCommentReplyModal
        post={posts.find((item) => item.id === replyModalPostId) ?? null}
        pageName={page.name}
        pageNiche={page.niche}
        pageBio={page.bio}
        topic={pageAudience(page, posts).topic}
        currentLang={currentLang}
        t={t}
        onPostUpdated={handlePostUpdated}
        onClose={() => {
          setReplyModalPostId(null);
          writeOpenCommentReplyModal(viaId, page.folderName, null);
        }}
      />
    </div>
  );
}
