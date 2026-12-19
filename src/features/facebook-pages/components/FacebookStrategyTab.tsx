import {LinkTime} from "./ScanEvidence.js";
import {scanGroups,uniqueTargets,dueAt,movement,scanKey,type ScanFilter} from "../lib/smartScan.js";
import { developmentLabel } from "../lib/pageDevelopment.js";
import { cleanPlanCaptions, readyPageCaption } from "../lib/pageCaption.js";
import { FacebookAnalysisOptionsModal } from "./FacebookAnalysisOptionsModal.js";
import { analysisFailure, failureText, isAnalysisFailure, type AnalysisFailure } from "../lib/analysisFailure.js";
import { strategyScope, useStrategyPreference } from "../hooks/useStrategyPreference.js";
import type { PageAnalysisOptions } from "../../../types/facebookVia.js";
import { displayPlanDate, sourceLine, vnPlanDate } from "../lib/pageAnalysisOptions.js";
import { slotWebBrief } from "../lib/webEditorial.js";
import { blogLink, buildLinkDraft } from "../lib/linkDraft.js";
import { LayoutLibrary, LayoutPreview } from "./PhotoLayouts.js";
import { isLayout, layoutBrief } from "../lib/photoLayouts.js";
import { MarketingDashboard } from "./MarketingDashboard";
import { decision } from "../lib/marketingAnalytics";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  FileText,
  Flame,
  Heart,
  HelpCircle,
  Image as ImageIcon,
  KeyRound,
  Link2,
  Lock,
  MessageCircle,
  RefreshCw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  CircleStop,
  Trash2,
  Unlock,
  Users,
} from "lucide-react";
import { LoadingIcon } from "../../../components/common/LoadingIcon.js";
import { Button } from "../../../components/ui/Button.js";
import { Modal } from "../../../components/ui/Modal.js";
import { StudioInput } from "../../../components/ui/Studio.js";
import { CLIPBOARD_FEEDBACK } from "../../../constants/clipboardFeedback.js";
import {
  FB_PAGE_TAB_STYLES as TS,
  FB_POST_STYLES as PS,
  FB_STRATEGY_CONSTANTS,
  FB_STRATEGY_STYLES as SS,
  FB_VIA_PAGINATION,
  FB_VIA_ROUTES,
  FB_VIA_SCAN,
  FB_VIA_STYLES as S,
  FB_VIA_UI,
  type FbViaTextSet,
} from "../../../constants/facebookVia.js";
import { useClipboardFeedback } from "../../../hooks/useClipboardFeedback.js";
import type { Lang } from "../../../lib/lang.js";
import { getPagination } from "../../../lib/pagination.js";
import { cn } from "../../../lib/utils.js";
import type {
  FacebookAiImageSourceMode,
  FacebookAiMarketingPlan,
  FacebookAiMarketingPlanStatusResult,
  FacebookBatchFetchMetricsInput,
  FacebookBatchFetchMetricsResult,
  FacebookFetchPageFollowersResult,
  FacebookFetchPostMetricsResult,
  FacebookGeneratePostLinkHijackResult,
  FacebookLinkHijackMode,
  FacebookMetricsScanRange,
  FacebookPage,
  FacebookPost,
  FacebookPostMetrics,
} from "../../../types/facebookVia";
import { getErrorMessage } from "../../../utils/errorUtils.js";
import {
  type AiPlanFreshnessDescriptor,
  type AiPlanFreshnessLabels,
  analyzeFacebookPageStrategy,
  buildSingleAiSlotBriefMarkdown,
  computeBlogFunnelKpis,
  describeAiPlanFreshness,
  describeMetricsScannedAgo,
  describePostPublishedTime,
  type FacebookBlogFunnelKpis,
  type FacebookHijackCandidate,
  type FacebookWeaponCode,
  filterPeriodPostsForScanModal,
  hasTrackedPostMetrics,
  injectUrlIntoHijackComment,
  isDebateQuestionRedundantInCaption,
  resolveDefaultMetricsScanRange,
  resolveLinkSlotCommentPair,
  resolveWeaponRoleCategory,
  shouldDefaultRescanBeforeAi,
  summarizeDailySlotsMix,
  type FacebookPageStrategyReport,
} from "../lib/facebookPageStrategyEngine.js";
import { requestFacebookViaApi } from "../services/facebookViaApi";
import { getCachedStrategyBundle, setCachedStrategyBundle } from "../services/facebookPagePrefetch.js";
import { FacebookPaginationBar } from "./FacebookPaginationBar.js";

type StrategySubview =
  | typeof FB_STRATEGY_CONSTANTS.SUBVIEW_OVERVIEW
  | typeof FB_STRATEGY_CONSTANTS.SUBVIEW_PLAN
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

const extractOpenableHttpUrl = (rawText: string): string => {
  if (!rawText) return "";
  const match = /https?:\/\/[^\s"'<>[\]]+/i.exec(rawText);
  if (!match?.[0]) return "";
  const cleaned = match[0].replace(/[.,;:!?)]+$/, "");
  if (cleaned.includes("...") || cleaned.includes("…")) return "";
  return resolveHttpUrl(cleaned);
};

const hasAnyPostMetric = (metrics: FacebookPostMetrics): boolean => hasTrackedPostMetrics(metrics);

const SAVED_PLAN_EN_REPLACEMENTS: ReadonlyArray<readonly [string, string]> = [
  ["Chrome Chat · Neon Thấp", "Chrome Chat · Neon Low"],
  ["Chrome Chat · Neon Trung bình", "Chrome Chat · Neon Medium"],
  ["Chrome Chat · Neon Cao", "Chrome Chat · Neon High"],
  ["Bản nháp từ dữ liệu Page", "Instant Page Data Draft"],
  [
    "240–320 từ, 5–7 đoạn. Khoảnh khắc, bối cảnh, chi tiết, lựa chọn, kết quả và câu dẫn đọc thêm tự nhiên.",
    "240–320 words, 5–7 paragraphs. Opening moment, context, turning point, outcome, and natural bridge to full story.",
  ],
  ["22–50 từ, có giá trị độc lập.", "22–50 words with standalone reader value."],
  [
    "Kể chuyện hoặc câu hỏi mở có chiều sâu, không câu tương tác.",
    "Storytelling or thoughtful open discussion question without engagement bait.",
  ],
  ["Thử URL trực tiếp ở bình luận khi đăng.", "Test direct article URL in the first comment at publish."],
  [
    "Thử URL rút gọn sau 15 phút, không bắt buộc bình luận mồi.",
    "Test shortened URL after 15 minutes; seed comment optional.",
  ],
  ["Gợi thảo luận tự nhiên, không link.", "Spark organic reader discussion with 0 links."],
  [
    "Thử nghiệm luân phiên vì chưa đủ 5 bài có số đo phù hợp cho mỗi bố cục khả dụng.",
    "Rotating trial while fewer than 5 eligible measured posts exist per available layout.",
  ],
];

const localizeSavedPlanRuleText = (raw: string | undefined | null, isEn: boolean): string => {
  if (!raw) return "";
  if (!isEn) return raw;
  return SAVED_PLAN_EN_REPLACEMENTS.reduce((acc, [viText, enText]) => acc.replace(viText, enText), raw).replace(
    /·\s*(\d+)\s*từ(?=$|\s|[.,;)])/g,
    "· $1 words",
  );
};

function FacebookAiMarketingDiagnosisModal({
  en,
  isOpen,
  aiPlan,
  funnelKpis,
  topHijackCandidate,
  freshness,
  analyzing,
  syncingAll,
  copiedMain,
  copiedHijack,
  t,
  cancelAction,
  onReanalyze,
  onCopyFullPlan,
  onOpenHijackMatcher,
  onCopyHijackComment,
  onClose,
}: {
  isOpen: boolean;
  en: boolean;
  aiPlan: FacebookAiMarketingPlan | null;
  funnelKpis: FacebookBlogFunnelKpis;
  topHijackCandidate: FacebookHijackCandidate | null;
  freshness: AiPlanFreshnessDescriptor | null;
  analyzing: boolean;
  syncingAll: boolean;
  copiedMain: boolean;
  copiedHijack: boolean;
  t: FbViaTextSet;
  cancelAction: React.ReactNode;
  onReanalyze: () => void;
  onCopyFullPlan: () => void;
  onOpenHijackMatcher: () => void;
  onCopyHijackComment: () => void;
  onClose: () => void;
}) {
  if (!aiPlan || !freshness) return null;
  const winningList = aiPlan.winningPatterns ?? [];
  const weaknessList = aiPlan.weaknessAndFixes ?? [];
  const openableHijackUrl = topHijackCandidate ? resolveHttpUrl(topHijackCandidate.postUrl) : "";
  const mixSummaryLabel = summarizeDailySlotsMix(aiPlan.slots ?? [], {
    engagementUnit: t.aiMixEngageUnit,
    postUnit: t.aiMixPostUnit,
    linkUnit: t.aiMixLinkUnit,
    zeroLinkTag: t.aiMixZeroLinkTag,
  }).label;
  const heatPct = aiPlan.talkingAboutRatioPct ?? funnelKpis.talkingAboutRatioPct;
  const ctrPct = funnelKpis.avgLinkCtrPct;
  const retentionPct = funnelKpis.linkRetentionPct;
  const hasMeasuredLinkStats = funnelKpis.measuredLinkPostsCount > 0 && funnelKpis.zeroLinkAvgReactions>0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth={FB_VIA_UI.MODAL_3XL}
      title={
        <div className={S.MODAL_TITLE_WRAP}>
          <div className={S.MODAL_TITLE_ICON}>
            <Sparkles className={S.ICON_4} />
          </div>
          <div className={S.MIN_W_0_LEFT}>
            <span className={S.MODAL_TITLE_TEXT}>{t.aiDirectorModalTitle}</span>
            <p className={S.MODAL_TITLE_SUB}>{`${t.aiDirectorModalSubtitle} · ${localizeSavedPlanRuleText(aiPlan.providerModel, t.aiMixEngageUnit === "Engagement")}`}</p>
          </div>
        </div>
      }>
      <div className={S.MODAL_FORM_SHELL}>
        <div className={SS.GUIDE_MODAL_BODY}>
          <div className={SS.AI_MODAL_HERO_BOX}>
            <div className={SS.AI_MODAL_HERO_HEAD}>
              <div className={S.FLEX_ITEMS_CENTER_GAP_2}>
                <span className={SS.AI_DIRECTOR_BADGE}>
                  <Sparkles className={PS.ICON_3} />
                  <span>{t.aiDirectorHeroLabel}</span>
                </span>
                <span className={SS.AI_MIX_PILL}>{mixSummaryLabel}</span>
              </div>
              <div className={SS.AI_MODAL_TIME_BADGE}>
                <Clock className={PS.ICON_3_5_CYAN} />
                <span>{FB_VIA_UI.withTimeToken(t.aiModalAnalyzedAt, freshness.fullDateTime)}</span>
                <span className={freshness.isOutdated ? SS.AI_MODAL_AGO_CHIP_STALE : SS.AI_MODAL_AGO_CHIP}>
                  {freshness.relativeFull}
                </span>
              </div>
            </div>
            <p className={SS.AI_MODAL_HERO_TEXT}>{aiPlan.executiveDiagnosis}</p>

            {aiPlan.development && (
              <div className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--studio-text)]">
                    <Sparkles className={PS.ICON_3_5_AMBER} aria-hidden="true" />
                    <span>{developmentLabel(aiPlan.development, en)}</span>
                  </div>
                  <span className="text-xs text-[var(--studio-text-secondary)]">{aiPlan.development.summary}</span>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {aiPlan.development.checkpoints.map((c) => (
                    <div
                      key={c.hours}
                      className="box-border min-h-[40px] rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="inline-flex items-center gap-1.5 font-bold text-[var(--studio-text)]">
                        <Clock className={PS.ICON_3_5_CYAN} aria-hidden="true" />
                        <span>{en ? `${c.hours}h median` : `Trung vị mốc ${c.hours}h`}</span>
                        <span className="text-[11px] font-semibold text-[var(--studio-text-muted)]">
                          {c.count > 0 ? `(${c.count} ${en ? "posts" : "bài"})` : ""}
                        </span>
                      </div>
                      {c.count > 0 ? (
                        <div className="inline-flex items-center gap-1.5 tabular-nums">
                          <span className={SS.METRIC_CHIP_LIKE} title={t.metricReactions}>
                            <Heart className={PS.ICON_3} />
                            <span>{c.reactions ?? FB_VIA_UI.DASH}</span>
                          </span>
                          <span className={SS.METRIC_CHIP_CMT} title={t.metricComments}>
                            <MessageCircle className={PS.ICON_3} />
                            <span>{c.comments ?? FB_VIA_UI.DASH}</span>
                          </span>
                          <span className={SS.METRIC_CHIP_SHARE} title={t.metricShares}>
                            <Share2 className={PS.ICON_3} />
                            <span>{c.shares ?? FB_VIA_UI.DASH}</span>
                          </span>
                        </div>
                      ) : (
                        <span className="text-[11px] font-semibold text-[var(--studio-text-muted)]">
                          {en ? "No samples yet" : "Chưa có mẫu"}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className={SS.AI_MODAL_KPIS_GRID}>
              <div className={SS.AI_MODAL_KPI_TILE}>
                <span className={SS.AI_MODAL_KPI_LABEL}>{t.aiKpiHeatTitle}</span>
                <span className={heatPct >= 100 ? SS.AI_MODAL_KPI_VALUE_HOT : SS.AI_MODAL_KPI_VALUE_AMBER}>
                  {heatPct > 0
                    ? `${heatPct}% (${aiPlan.talkingAboutSnapshot.toLocaleString("en-US")} / ${aiPlan.followersSnapshot.toLocaleString("en-US")})`
                    : FB_VIA_UI.DASH}
                </span>
                <span className={SS.AI_MODAL_KPI_SUB}>
                  {heatPct >= 100 ? t.aiKpiHeatStrongSub : heatPct > 0 ? t.aiKpiHeatNormalSub : t.aiKpiHeatNoDataSub}
                </span>
              </div>

              <div className={SS.AI_MODAL_KPI_TILE}>
                <span className={SS.AI_MODAL_KPI_LABEL}>{t.aiKpiMixTitle}</span>
                <span className={SS.AI_MODAL_KPI_VALUE_CYAN}>{mixSummaryLabel}</span>
                <span className={SS.AI_MODAL_KPI_SUB}>{t.aiKpiMixSub}</span>
              </div>

              <div className={SS.AI_MODAL_KPI_TILE}>
                <span className={SS.AI_MODAL_KPI_LABEL}>{t.aiKpiConversionTitle}</span>
                {funnelKpis.ctrMeasuredPostsCount > 0 ? (
                  <>
                    <span className={ctrPct >= 3 ? SS.AI_MODAL_KPI_VALUE_HOT : SS.AI_MODAL_KPI_VALUE_AMBER}>
                      {FB_VIA_UI.withCountToken(t.aiKpiCtrValue, ctrPct)}
                    </span>
                    <span className={SS.AI_MODAL_KPI_SUB}>{t.aiKpiCtrSub}</span>
                  </>
                ) : hasMeasuredLinkStats ? (
                  <>
                    <span className={retentionPct >= 35 ? SS.AI_MODAL_KPI_VALUE_HOT : SS.AI_MODAL_KPI_VALUE_AMBER}>
                      {FB_VIA_UI.withCountToken(t.aiKpiRetentionValue, retentionPct)}
                    </span>
                    <span className={SS.AI_MODAL_KPI_SUB}>{t.aiKpiRetentionSub}</span>
                  </>
                ) : (
                  <>
                    <span className={SS.AI_MODAL_KPI_VALUE_CYAN}>{t.aiKpiNoLinkStatsValue}</span>
                    <span className={SS.AI_MODAL_KPI_SUB}>{t.aiKpiNoLinkStatsSub}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className={SS.AI_MODAL_GRID_2}>
            <div className={SS.AI_DIRECTOR_MINI_BOX}>
              <div className={SS.AI_DIRECTOR_MINI_TITLE}>
                <Flame className={PS.ICON_3_5} />
                <span>{t.aiDirectorWinningTitle}</span>
              </div>
              <div className={SS.AI_DIRECTOR_LIST}>
                {winningList.length > 0 ? (
                  winningList.map((pattern, idx) => <p key={idx}>{`• ${pattern}`}</p>)
                ) : (
                  <p>{FB_VIA_UI.DASH}</p>
                )}
              </div>
            </div>

            <div className={SS.AI_DIRECTOR_MINI_BOX}>
              <div className={SS.AI_DIRECTOR_MINI_TITLE_WARN}>
                <AlertTriangle className={PS.ICON_3_5_AMBER} />
                <span>{t.aiDirectorWeaknessTitle}</span>
              </div>
              <div className={SS.AI_DIRECTOR_LIST}>
                {weaknessList.length > 0 ? (
                  weaknessList.map((item, idx) => <p key={idx}>{`• ${item}`}</p>)
                ) : (
                  <p>{FB_VIA_UI.DASH}</p>
                )}
              </div>
            </div>

            <div className={SS.AI_DIRECTOR_MINI_BOX}>
              <div className={SS.AI_DIRECTOR_MINI_TITLE_CYAN}>
                <Clock className={PS.ICON_3_5_CYAN} />
                <span>{t.aiDirectorOrderTitle}</span>
              </div>
              {aiPlan.dailyMixRationale && <p className={SS.AI_DIRECTOR_MINI_TEXT}>{`• ${aiPlan.dailyMixRationale}`}</p>}
              <p className={SS.AI_DIRECTOR_MINI_TEXT}>{aiPlan.orderStrategyRationale || FB_VIA_UI.DASH}</p>
            </div>

            <div className={aiPlan.freeTrafficHijackTip || topHijackCandidate ? SS.AI_DIRECTOR_MINI_BOX_HIJACK : SS.AI_DIRECTOR_MINI_BOX}>
              <div className={SS.AI_DIRECTOR_MINI_TITLE_EMERALD}>
                <Link2 className={PS.ICON_3_5} />
                <span>{t.aiDirectorHijackTitle}</span>
              </div>
              {aiPlan.conversionDiagnosis && <p className={SS.AI_DIRECTOR_MINI_TEXT}>{aiPlan.conversionDiagnosis}</p>}
              <p className={SS.AI_DIRECTOR_MINI_TEXT}>{aiPlan.linkStrategyDecision || FB_VIA_UI.DASH}</p>
              {aiPlan.freeTrafficHijackTip && <p className={SS.AI_DIRECTOR_MINI_TEXT}>{`• ${aiPlan.freeTrafficHijackTip}`}</p>}
              {topHijackCandidate && (
                <div className={SS.AUDIT_ACTION_ROW}>
                  <Button
                    variant={FB_VIA_UI.UNSTYLED}
                    type={FB_VIA_UI.TYPE_BUTTON}
                    title={FB_VIA_UI.withCodeToken(t.aiHijackOpenMatcherBtn, topHijackCandidate.codeLabel)}
                    onClick={onOpenHijackMatcher}
                    className={SS.AUDIT_ACTION_BTN}>
                    <Sparkles className={PS.ICON_3_5} />
                    <span className={S.TRUNCATE}>
                      {FB_VIA_UI.withCodeToken(t.aiHijackOpenMatcherBtn, topHijackCandidate.codeLabel)}
                    </span>
                  </Button>
                  {topHijackCandidate.hasVerifiedHijackPlan && topHijackCandidate.suggestedComment && (
                    <Button
                      variant={FB_VIA_UI.UNSTYLED}
                      type={FB_VIA_UI.TYPE_BUTTON}
                      title={FB_VIA_UI.withCodeToken(t.aiHijackCopyBtn, topHijackCandidate.codeLabel)}
                      onClick={onCopyHijackComment}
                      className={cn(SS.AUDIT_ACTION_BTN, copiedHijack && S.BTN_ACTIVE)}>
                      {copiedHijack ? <CheckCircle2 className={PS.ICON_3_5_COPIED} /> : <Copy className={PS.ICON_3_5} />}
                      <span className={S.TRUNCATE}>
                        {FB_VIA_UI.withCodeToken(t.aiHijackCopyBtn, topHijackCandidate.codeLabel)}
                      </span>
                    </Button>
                  )}
                  {openableHijackUrl && (
                    <Button
                      variant={FB_VIA_UI.UNSTYLED}
                      type={FB_VIA_UI.TYPE_BUTTON}
                      title={FB_VIA_UI.withCodeToken(t.aiHijackOpenPostBtn, topHijackCandidate.codeLabel)}
                      onClick={() => window.open(openableHijackUrl, FB_VIA_UI.TARGET_BLANK, FB_VIA_UI.REL_NOOPENER)}
                      className={SS.AUDIT_ACTION_BTN}>
                      <ArrowUpRight className={PS.ICON_3_5} />
                      <span className={S.TRUNCATE}>
                        {FB_VIA_UI.withCodeToken(t.aiHijackOpenPostBtn, topHijackCandidate.codeLabel)}
                      </span>
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className={SS.SCAN_FOOTER_BETWEEN}>
          <div className={SS.SCAN_FOOTER_STATUS}>
            {analyzing ? (
              <span className={SS.AI_ANALYZING_PILL}>
                <LoadingIcon className={PS.ICON_3_5_SPIN} />
                <span>{t.aiBarAnalyzingLive}</span>
              </span>
            ) : freshness.isOutdated ? (
              <span className={SS.AI_SYNC_STALE_TAG}>
                <AlertTriangle className={PS.ICON_3_5_AMBER} />
                <span>{FB_VIA_UI.withTimeToken(t.aiModalOutdatedBadge, freshness.compactTimeLabel)}</span>
              </span>
            ) : (
              <span className={SS.AI_SYNC_OK_TAG}>
                <CheckCircle2 className={PS.ICON_3_5_EMERALD_SHRINK} />
                <span>{FB_VIA_UI.withCountToken(t.aiModalSyncedBadge, aiPlan.basedOnTrackedPosts)}</span>
              </span>
            )}
          </div>
          <div className={SS.SCAN_FOOTER_ACTIONS}>
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              title={t.aiAnalyzeTitle}
              disabled={analyzing || syncingAll}
              onClick={onReanalyze}
              className={cn(SS.BTN_AI_ANALYZE, analyzing && S.BTN_ACTIVE)}>
              {analyzing ? <LoadingIcon className={PS.ICON_3_5_SPIN} /> : <Sparkles className={PS.ICON_3_5} />}
              <span className={S.TRUNCATE}>{analyzing ? t.aiAnalyzingBtn : t.aiReanalyzeBtn}</span>
            </Button>
            {cancelAction}
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              title={t.copyStrategyPromptBtn}
              onClick={onCopyFullPlan}
              className={cn(S.BTN, copiedMain && S.BTN_ACTIVE)}>
              {copiedMain ? <CheckCircle2 className={S.ICON_3_5_COPIED} /> : <Copy className={S.ICON_3_5} />}
              <span className={S.TRUNCATE}>{t.copyStrategyPromptBtn}</span>
            </Button>
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              title={t.strategyGuideCloseBtn}
              onClick={onClose}
              className={cn(S.BTN, S.BTN_PRIMARY)}>
              <Check className={S.ICON_3_5} />
              <span className={S.TRUNCATE}>{t.strategyGuideCloseBtn}</span>
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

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
    { key:"smart",label:en?"Smart scan":"Quét thông minh",tip:en?"Due, unmeasured or growing":"Đến mốc, chưa đo hoặc đang tăng" },
    { key:"due",label:en?"Due":"Đến mốc",tip:"1h · 6h · 24h · 72h · 7d" },
    { key:"growing",label:en?"Growing":"Đang tăng",tip:en?"Growing, last measured 1–24h ago":"Tương tác tăng, lần đo cuối cách 1–24 giờ" },
    { key:"linked",label:en?"Linked":"Có link web",tip:en?"Posts with links":"Bài có link" },
    { key: "all", label: t.scanModeRefreshAllTitle, tip: t.scanModeRefreshAllDesc },
    { key: "unscanned", label: t.scanModeOnlyMissingTitle, tip: t.scanModeOnlyMissingDesc },
    { key: "missingUrl", label: en?"Missing FB URL":"Thiếu URL FB", tip: t.scanNoUrlDesc },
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
                <Sparkles className="h-3.5 w-3.5 text-[var(--studio-accent)] shrink-0" aria-hidden="true" />
                <span className={S.TRUNCATE}>{activeFilterTip}</span>
              </div>
            </div>

            <div role="group" aria-label={en ? "Scan filters" : "Bộ lọc bài quét"} className="flex flex-wrap gap-1.5">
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
                      "box-border !h-10 !min-h-[40px] !max-h-[40px] flex-1 !min-w-[155px] justify-center px-3 !gap-1.5",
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
                <p className={S.DELETE_HINT}>{!allPeriodPosts.length ? t.scanPreviewEmptyRange : scanFilter === "missingUrl" ? t.scanNoUrlEmpty : scanFilter==="unscanned"?t.scanNoUnmeasured:en?"No matching posts":"Không có bài phù hợp"}</p>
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
                        {!hasLiveTag && weapon && <span className={cn(SS.SYNC_WEAPON_TAG, S.TRUNCATE)}>{weapon.shortTag}</span>}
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
                          <span className={SS.METRIC_CHIP_LIKE} title={t.metricReactions}>
                            <Heart className={PS.ICON_3} />
                            <span>{post.metrics.missing?.includes("reactions") ? "—" : post.metrics.reactions.toLocaleString("en-US")}</span>
                          </span>
                        ) : (
                          <span className={SS.METRIC_EMPTY_TEXT}>{hasUrl ? t.scanNoStatsShort : t.scanNoUrlTitle}</span>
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
                        {openableRowUrl && (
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

function FacebookPostLinkHijackModal({
  page,
  post,
  allPosts,
  weaponTag,
  freshnessLabels,
  nowMs,
  copiedKey,
  currentLang,
  t,
  onCopyText,
  onPostUpdated,
  onOpenInWebTab,
  onClose,
}: {
  page: FacebookPage;
  post: FacebookPost | null;
  allPosts: readonly FacebookPost[];
  weaponTag: string;
  freshnessLabels: AiPlanFreshnessLabels;
  nowMs: number;
  copiedKey: string | null;
  currentLang: Lang;
  t: FbViaTextSet;
  onCopyText: (value: string, key: string, toastMsg?: string) => Promise<boolean> | void;
  onPostUpdated: (updated: FacebookPost) => void;
  onOpenInWebTab?: (targetPost: FacebookPost) => void;
  onClose: () => void;
}) {
  const isEn = currentLang === FB_VIA_UI.LANG_EN;
  const [fbUrlDraft, setFbUrlDraft] = useState("");
  const postScope = post ? strategyScope(post.viaId, post.pageFolder) + ":link:" + post.id : "closed";
  const [preferredRescan, saveRescan] = useStrategyPreference<boolean>(
    postScope, "rescan", !!post && shouldDefaultRescanBeforeAi(post, nowMs), v => typeof v === "boolean");
  const [rescanBeforeAi, setRescanBeforeAi] = useState(preferredRescan);
  const [preferredMode, saveMode] = useStrategyPreference<FacebookLinkHijackMode>(
    postScope, "mode", post?.linkHijackPlan?.recommendedMode ?? "matched_existing",
    v => v === "matched_existing" || v === "propose_new");
  const [activeMode, showMode] = useState(preferredMode);
  const setActiveMode = (mode: FacebookLinkHijackMode) => {
    showMode(mode);
    saveMode(mode);
  };
  const [matchedUrlDraft, setMatchedUrlDraft] = useState("");
  const [proposedUrlDraft, setProposedUrlDraft] = useState("");
  const [preview, setPreview] = useState<FacebookGeneratePostLinkHijackResult["plan"] | null>(null);
  const [notice, setNotice] = useState("");
  const [runningAi, setRunningAi] = useState(false);
  const openedPostIdRef = useRef<string>("");

  useEffect(() => {
    if (!post) {
      openedPostIdRef.current = "";
      return;
    }
    if (openedPostIdRef.current !== post.id) {
      openedPostIdRef.current = post.id;
      setFbUrlDraft(post.postUrl);
      const existingPlan = post.linkHijackPlan;
      setMatchedUrlDraft(existingPlan?.matchedBlog?.blogUrl || "");
      setProposedUrlDraft("");
    } else {
      setFbUrlDraft((prev) => (prev.trim() ? prev : post.postUrl));
    }
  }, [post]);

  if (!post) return null;

  const codeStr = String(post.order).padStart(FB_VIA_SCAN.REORDER_PAD_DIGITS, "0");
  const pubInfo = describePostPublishedTime(post, { labels: freshnessLabels, nowMs });
  const scanInfo = describeMetricsScannedAgo(post.metrics.fetchedAt, { labels: freshnessLabels, nowMs });
  const plan = preview ?? post.linkHijackPlan ?? null;
  const planScanInfo = plan ? describeMetricsScannedAgo(plan.generatedAt, { labels: freshnessLabels, nowMs }) : null;
  const fanComments = post.metrics.insights?.sampleComments ?? [];
  const hasFbUrl = Boolean(fbUrlDraft.trim());
  const openableFbUrl = resolveHttpUrl(fbUrlDraft);
  const effectiveRescan = rescanBeforeAi && hasFbUrl;
  const isBusy = runningAi;

  const publishedBadgeText = pubInfo.hasTimestamp
    ? pubInfo.isPosted
      ? pubInfo.relativeFull
        ? FB_VIA_UI.withTimeAndAgoTokens(t.syncPublishedAtWithAgo, pubInfo.fullDateTime, pubInfo.relativeFull)
        : FB_VIA_UI.withTimeToken(t.syncPublishedAtTag, pubInfo.fullDateTime)
      : FB_VIA_UI.withTimeToken(t.syncScheduledAtTag, pubInfo.fullDateTime)
    : FB_VIA_UI.DASH;

  const handleRunHijackAi = async () => {
    if (isBusy) return;
    const draft = buildLinkDraft(post, allPosts, undefined, currentLang, page);
    setPreview(draft);
    setNotice(
      isEn
        ? "Processing… You can use the instant draft from visible Page data while waiting."
        : "Đang xử lý. Bạn có thể dùng bản nháp từ dữ liệu đang hiển thị trong lúc chờ.",
    );
    showMode(draft.recommendedMode);
    setMatchedUrlDraft(draft.matchedBlog?.blogUrl || "");
    setRunningAi(true);
    try {
      const result = await requestFacebookViaApi<FacebookGeneratePostLinkHijackResult>(
        FB_VIA_ROUTES.postLinkHijackPlan(post.viaId, post.id),
        FB_VIA_ROUTES.METHOD_POST,
        {
          postUrl: fbUrlDraft.trim(),
          rescanFirst: effectiveRescan,
        },
      );
      setPreview(result.draftOnly ? result.plan : null);
      setNotice(result.warning || "");
      onPostUpdated(result.post);
      setFbUrlDraft(result.post.postUrl);
      if (result.rescanned) setRescanBeforeAi(false);
      if (result.draftOnly) showMode(result.plan.recommendedMode);
      else setActiveMode(result.plan.recommendedMode);
      setMatchedUrlDraft(result.plan.matchedBlog?.blogUrl || "");
      if (result.warning) {
        toast.warning(result.warning);
      } else if (result.plan.matchedBlog) {
        toast.success(FB_VIA_UI.withCodeToken(t.hijackDoneToastMatched, result.plan.matchedBlog.codeLabel));
      } else {
        toast.success(t.hijackDoneToastProposed);
      }
    } catch (error) {
      const message = getErrorMessage(error, t.loadError);
      setNotice(
        message +
          (isEn
            ? " Showing unsaved draft generated from visible Page data."
            : " Đang hiển thị bản nháp từ dữ liệu trên màn hình. Bản nháp chưa lưu."),
      );
      toast.warning(message);
    } finally {
      setRunningAi(false);
    }
  };

  const matchedPostEntity = plan?.matchedBlog
    ? allPosts.find(
        (item) => item.folderName === plan.matchedBlog?.postFolder || item.order === plan.matchedBlog?.postOrder,
      ) ?? null
    : null;

  const openableMatchedBlogUrl = blogLink(matchedUrlDraft);
  const openableProposedBlogUrl = blogLink(proposedUrlDraft);
  const finalMatchedComment = plan?.matchedBlog
    ? injectUrlIntoHijackComment(plan.matchedCommentTemplateEn, openableMatchedBlogUrl, "<URL>") : "";
  const finalProposedComment = plan
    ? injectUrlIntoHijackComment(plan.proposedCommentTemplateEn, openableProposedBlogUrl, "<URL>") : "";

  const matchedCommentCopyKey = FB_VIA_UI.strategyCopyKey(post.pageFolder, `hijack-${post.folderName}-match-cmt`);
  const proposedPromptCopyKey = FB_VIA_UI.strategyCopyKey(post.pageFolder, `hijack-${post.folderName}-new-prompt`);
  const proposedCommentCopyKey = FB_VIA_UI.strategyCopyKey(post.pageFolder, `hijack-${post.folderName}-new-cmt`);

  const primaryActionLabel = runningAi
    ? effectiveRescan
      ? t.hijackRunningRescanText
      : t.hijackRunningAiText
    : plan
      ? effectiveRescan
        ? t.hijackRerunWithRescanBtn
        : t.hijackRerunAiOnlyBtn
      : effectiveRescan
        ? t.hijackRunWithRescanBtn
        : t.hijackRunAiOnlyBtn;

  return (
    <Modal
      isOpen={Boolean(post)}
      onClose={() => !isBusy && onClose()}
      maxWidth={FB_VIA_UI.MODAL_3XL}
      title={
        <div className="flex min-w-0 items-center gap-2.5">
          <div className={S.MODAL_TITLE_ICON}>
            <Sparkles className={S.ICON_4} />
          </div>
          <span className="truncate text-sm font-extrabold text-[var(--studio-text)]">
            {FB_VIA_UI.withCodeToken(t.hijackModalTitle, codeStr)}
          </span>
        </div>
      }>
      <div className={S.MODAL_FORM_SHELL}>
        <div className="custom-scrollbar flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-3.5">
          <div className="rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-3.5 space-y-2.5">
            <div className={SS.HIJACK_HERO_TOP}>
              <div className={SS.HIJACK_HERO_BADGES}>
                <span className={SS.SYNC_POST_CODE}>{`#${codeStr}`}</span>
                <span className={SS.SYNC_WEAPON_TAG}>{weaponTag}</span>
                <span className={SS.SYNC_TIME_TAG}>
                  <Clock className={PS.ICON_3_5_CYAN} />
                  <span>{publishedBadgeText}</span>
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
              <div className="custom-scrollbar max-h-[68px] overflow-y-auto overscroll-contain rounded-xl border border-[var(--studio-border)] bg-[var(--studio-page)] px-3 py-2">
                <p className="text-xs leading-relaxed whitespace-pre-wrap break-words text-[var(--studio-text-secondary)]">
                  {post.caption.trim()}
                </p>
              </div>
            )}

            {fanComments.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[var(--studio-accent)] mr-1">
                  <MessageCircle className={PS.ICON_3} aria-hidden="true" />
                  <span>{isEn ? "Feedback signals:" : "Tín hiệu bình luận:"}</span>
                </span>
                {fanComments.slice(0, 5).map((cmt, idx) => (
                  <span
                    key={`${cmt}-${idx}`}
                    className="inline-flex items-center rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--studio-text)]">
                    {cmt}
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
                onKeyDown={(event) => (event.key === FB_VIA_UI.KEY_ENTER ? void handleRunHijackAi() : undefined)}
                placeholder={FB_VIA_UI.withCodeToken(t.scanRowUrlPlaceholder, codeStr)}
                className={SS.HIJACK_URL_INPUT}
              />

              <Button
                variant={FB_VIA_UI.UNSTYLED}
                type={FB_VIA_UI.TYPE_BUTTON}
                role="switch"
                aria-checked={effectiveRescan}
                disabled={isBusy || !hasFbUrl}
                title={t.hijackRescanToggleHint}
                onClick={() => {
                  saveRescan(!rescanBeforeAi);
                  setRescanBeforeAi(!rescanBeforeAi);
                }}
                className={cn(SS.HIJACK_TOGGLE_PILL, effectiveRescan ? SS.HIJACK_TOGGLE_ON : SS.HIJACK_TOGGLE_OFF)}>
                <span>{t.hijackRescanToggleLabel}</span>
                <span className={effectiveRescan ? SS.HIJACK_SWITCH_TRACK_ON : SS.HIJACK_SWITCH_TRACK_OFF}>
                  <span className={SS.HIJACK_SWITCH_THUMB} />
                </span>
              </Button>

              <Button
                variant={FB_VIA_UI.UNSTYLED}
                type={FB_VIA_UI.TYPE_BUTTON}
                disabled={isBusy}
                title={primaryActionLabel}
                onClick={() => void handleRunHijackAi()}
                className={cn(SS.HIJACK_PRIMARY_BTN, runningAi && S.BTN_ACTIVE)}>
                {runningAi ? <LoadingIcon className={PS.ICON_3_5_SPIN} /> : <Sparkles className={PS.ICON_3_5} />}
                <span>{primaryActionLabel}</span>
              </Button>
            </div>

            <LinkTime key={post.id} post={post} en={isEn} onUpdate={onPostUpdated} disabled={isBusy} />

            {notice && (
              <p role="status" className="border-l-2 border-amber-400 pl-2.5 text-xs leading-snug text-amber-300 break-words">
                {notice}
              </p>
            )}
          </div>

          {!plan ? (
            <div className={SS.HIJACK_EMPTY_COMPACT}>
              <div className={SS.HIJACK_EMPTY_ICON_WRAP}>
                <Sparkles className={S.ICON_4} />
              </div>
              <div className={SS.HIJACK_EMPTY_TEXT_COL}>
                <p className={S.CLEAR_TITLE_BASE}>{t.hijackEmptyGuideTitle}</p>
                <p className={S.HUB_STEP_DESC}>{t.hijackEmptyGuideDesc}</p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className={PS.FILTER_GROUP}>
                  <Button
                    variant={FB_VIA_UI.UNSTYLED}
                    type={FB_VIA_UI.TYPE_BUTTON}
                    aria-pressed={activeMode === "matched_existing"}
                    onClick={() => setActiveMode("matched_existing")}
                    className={cn(
                      PS.FILTER_SEG_BASE,
                      "px-3.5",
                      activeMode === "matched_existing" ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE,
                    )}>
                    <Link2 className={PS.ICON_3_5} />
                    <span className={S.TRUNCATE}>
                      {plan.matchedBlog
                        ? FB_VIA_UI.withCodeAndCountTokens(
                            t.hijackTabMatched,
                            plan.matchedBlog.codeLabel,
                            plan.matchedBlog.matchScorePct,
                          )
                        : t.hijackTabNoMatch}
                    </span>
                  </Button>

                  <Button
                    variant={FB_VIA_UI.UNSTYLED}
                    type={FB_VIA_UI.TYPE_BUTTON}
                    aria-pressed={activeMode === "propose_new"}
                    onClick={() => setActiveMode("propose_new")}
                    className={cn(
                      PS.FILTER_SEG_BASE,
                      "px-3.5",
                      activeMode === "propose_new" ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE,
                    )}>
                    <Sparkles className={PS.ICON_3_5} />
                    <span className={S.TRUNCATE}>{t.hijackTabProposeNew}</span>
                  </Button>
                </div>

                {planScanInfo?.hasScanned && (
                  <span
                    className="inline-flex h-10 items-center rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-3 text-xs font-semibold text-[var(--studio-text-secondary)]"
                    title={`${planScanInfo.fullDateTime} · ${plan.providerModel}`}>
                    <Clock className={PS.ICON_3_5_CYAN} />
                    <span>{planScanInfo.relativeFull}</span>
                  </span>
                )}
              </div>

              {plan.postInsightSummaryVi && (
                <p className="border-l-2 border-[var(--studio-accent)] pl-3 text-xs leading-relaxed text-[var(--studio-text-secondary)]">
                  <strong className="font-extrabold text-[var(--studio-accent)]">{`${FB_VIA_UI.withCodeToken(t.hijackInsightLabel, codeStr)} `}</strong>
                  <span>{plan.postInsightSummaryVi}</span>
                </p>
              )}

              {activeMode === "matched_existing" ? (
                plan.matchedBlog ? (
                  <div className="space-y-3">
                    <div className="rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className={SS.HIJACK_HERO_BADGES}>
                          <span className="inline-flex h-[26px] items-center rounded-lg border border-[var(--studio-border)] bg-[var(--studio-accent-soft)] px-2.5 text-xs font-extrabold text-[var(--studio-accent)]">
                            {isEn ? "Step 1 · Matched Web Article" : "Bước 1 · Bài Web khớp"}
                          </span>
                          <span className={SS.SYNC_POST_CODE}>{`#${plan.matchedBlog.codeLabel}`}</span>
                          <span
                            className={
                              (matchedPostEntity?.blogStatus ?? plan.matchedBlog.blogStatus) === FB_VIA_SCAN.BLOG_UPLOADED
                                ? PS.BLOG_BADGE_UPLOADED
                                : PS.BLOG_BADGE_NOT_UPLOADED
                            }>
                            {(matchedPostEntity?.blogStatus ?? plan.matchedBlog.blogStatus) === FB_VIA_SCAN.BLOG_UPLOADED
                              ? t.blogToggleUploaded
                              : t.blogToggleNotUploaded}
                          </span>
                          <span className={SS.HIJACK_SCORE_BADGE}>
                            {FB_VIA_UI.withCountToken(t.hijackMatchScoreTag, plan.matchedBlog.matchScorePct)}
                          </span>
                        </div>

                        {matchedPostEntity && onOpenInWebTab && (
                          <Button
                            variant={FB_VIA_UI.UNSTYLED}
                            type={FB_VIA_UI.TYPE_BUTTON}
                            title={t.hijackOpenInWebTabBtn}
                            onClick={() => {
                              onClose();
                              onOpenInWebTab(matchedPostEntity);
                            }}
                            className={PS.BTN}>
                            <ArrowUpRight className={PS.ICON_3_5} />
                            <span className={S.TRUNCATE}>{t.hijackOpenInWebTabBtn}</span>
                          </Button>
                        )}
                      </div>

                      <div className="space-y-1">
                        <p className={SS.HIJACK_TITLE_EN}>{plan.matchedBlog.blogTitle}</p>
                        {plan.matchedBlog.blogSlug && <p className={SS.HIJACK_SLUG_MONO}>{`/${plan.matchedBlog.blogSlug}`}</p>}
                        <p className="text-xs leading-relaxed text-[var(--studio-text-secondary)]">{plan.matchedBlog.matchReasonVi}</p>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex h-[26px] items-center rounded-lg border border-[var(--studio-border)] bg-[var(--studio-accent-soft)] px-2.5 text-xs font-extrabold text-[var(--studio-accent)]">
                          {`${isEn ? "Step 2" : "Bước 2"} · ${FB_VIA_UI.withCodeToken(t.hijackReadyCommentLabel, codeStr).replace(/:\s*$/, "")}`}
                        </span>
                        {openableMatchedBlogUrl && (
                          <Button
                            variant={FB_VIA_UI.UNSTYLED}
                            type={FB_VIA_UI.TYPE_BUTTON}
                            title={t.openWebLinkTitle}
                            aria-label={t.openWebLinkTitle}
                            onClick={() => window.open(openableMatchedBlogUrl, FB_VIA_UI.TARGET_BLANK, FB_VIA_UI.REL_NOOPENER)}
                            className={PS.INLINE_ROW_ICON_BTN}>
                            <ArrowUpRight className={PS.ICON_3_5} />
                          </Button>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <StudioInput
                          value={matchedUrlDraft}
                          spellCheck={false}
                          autoComplete={FB_VIA_UI.AUTO_COMPLETE_OFF}
                          onChange={(event) => setMatchedUrlDraft(event.target.value)}
                          placeholder={t.hijackPasteUrlPlaceholder}
                          className={SS.HIJACK_URL_INPUT}
                        />
                        <Button
                          variant={FB_VIA_UI.UNSTYLED}
                          type={FB_VIA_UI.TYPE_BUTTON}
                          title={openableMatchedBlogUrl ? t.hijackCopyCommentWithLinkBtn : isEn ? "Copy template without URL" : "Chép mẫu chưa có link"}
                          onClick={() => void onCopyText(finalMatchedComment, matchedCommentCopyKey, t.copied)}
                          className={cn(PS.BTN, openableMatchedBlogUrl && PS.BTN_PRIMARY, copiedKey === matchedCommentCopyKey && S.BTN_ACTIVE)}>
                          {copiedKey === matchedCommentCopyKey ? <CheckCircle2 className={PS.ICON_3_5_COPIED} /> : <Copy className={PS.ICON_3_5} />}
                          <span className={S.TRUNCATE}>{openableMatchedBlogUrl ? t.hijackCopyCommentWithLinkBtn : isEn ? "Copy comment template" : "Chép mẫu bình luận"}</span>
                        </Button>
                      </div>

                      <div className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-page)] px-3 py-2.5">
                        <p className={SS.PLAN_STEP_COMMENT}>{finalMatchedComment}</p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-3.5 text-xs text-[var(--studio-text-secondary)]">
                    <span className="inline-flex min-w-0 flex-1 items-center gap-2">
                      <AlertTriangle className={PS.ICON_3_5_AMBER} />
                      <span>{FB_VIA_UI.withCodeToken(t.hijackNoMatchBanner, codeStr)}</span>
                    </span>
                    <Button
                      variant={FB_VIA_UI.UNSTYLED}
                      type={FB_VIA_UI.TYPE_BUTTON}
                      title={t.hijackTabProposeNew}
                      onClick={() => setActiveMode("propose_new")}
                      className={cn(PS.BTN, PS.BTN_PRIMARY)}>
                      <Sparkles className={PS.ICON_3_5} />
                      <span className={S.TRUNCATE}>{t.hijackTabProposeNew}</span>
                    </Button>
                  </div>
                )
              ) : (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="min-w-0 flex-1 space-y-1">
                        <span className="inline-flex h-[26px] items-center rounded-lg border border-[var(--studio-border)] bg-[var(--studio-accent-soft)] px-2.5 text-xs font-extrabold text-[var(--studio-accent)]">
                          {`${isEn ? "Step 1" : "Bước 1"} · ${FB_VIA_UI.withCodeToken(t.hijackProposedHeaderLabel, codeStr)}`}
                        </span>
                        <p className={SS.HIJACK_TITLE_EN}>{plan.proposedNewBlog.proposedTitleEn}</p>
                        <p className={SS.HIJACK_SLUG_MONO}>{`/${plan.proposedNewBlog.proposedSlug}`}</p>
                      </div>

                      <Button
                        variant={FB_VIA_UI.UNSTYLED}
                        type={FB_VIA_UI.TYPE_BUTTON}
                        title={t.hijackCopyBlogPromptBtn}
                        onClick={() =>
                          void onCopyText(
                            plan.proposedNewBlog.productionPromptMarkdown,
                            proposedPromptCopyKey,
                            t.hijackCopyBlogPromptToast,
                          )
                        }
                        className={cn(PS.BTN, PS.BTN_PRIMARY, copiedKey === proposedPromptCopyKey && S.BTN_ACTIVE)}>
                        {copiedKey === proposedPromptCopyKey ? <CheckCircle2 className={S.ICON_3_5_COPIED} /> : <Copy className={PS.ICON_3_5} />}
                        <span className={S.TRUNCATE}>{t.hijackCopyBlogPromptBtn}</span>
                      </Button>
                    </div>

                    <div className="custom-scrollbar max-h-[155px] overflow-y-auto overscroll-contain rounded-xl border border-[var(--studio-border)] bg-[var(--studio-page)] p-3 space-y-1.5">
                      <span className="block text-xs font-extrabold text-[var(--studio-accent)]">{t.hijackProposedHookLabel}</span>
                      {plan.proposedNewBlog.webStyle && <p className={SS.SLOT_TOPIC_TEXT}>{plan.proposedNewBlog.webStyle}</p>}
                      <p className={SS.SLOT_TOPIC_TEXT}>{plan.proposedNewBlog.aboveTheFoldHookVi}</p>
                      <p className="text-xs leading-relaxed whitespace-pre-wrap break-words text-[var(--studio-text-secondary)]">
                        {plan.proposedNewBlog.angleAndOutlineVi}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex h-[26px] items-center rounded-lg border border-[var(--studio-border)] bg-[var(--studio-accent-soft)] px-2.5 text-xs font-extrabold text-[var(--studio-accent)]">
                        {`${isEn ? "Step 2" : "Bước 2"} · ${FB_VIA_UI.withCodeToken(t.hijackReadyCommentLabel, codeStr).replace(/:\s*$/, "")}`}
                      </span>
                      {openableProposedBlogUrl && (
                        <Button
                          variant={FB_VIA_UI.UNSTYLED}
                          type={FB_VIA_UI.TYPE_BUTTON}
                          title={t.openWebLinkTitle}
                          aria-label={t.openWebLinkTitle}
                          onClick={() => window.open(openableProposedBlogUrl, FB_VIA_UI.TARGET_BLANK, FB_VIA_UI.REL_NOOPENER)}
                          className={PS.INLINE_ROW_ICON_BTN}>
                          <ArrowUpRight className={PS.ICON_3_5} />
                        </Button>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <StudioInput
                        value={proposedUrlDraft}
                        spellCheck={false}
                        autoComplete={FB_VIA_UI.AUTO_COMPLETE_OFF}
                        onChange={(event) => setProposedUrlDraft(event.target.value)}
                        placeholder={t.hijackPasteUrlPlaceholder}
                        className={SS.HIJACK_URL_INPUT}
                      />
                      <Button
                        variant={FB_VIA_UI.UNSTYLED}
                        type={FB_VIA_UI.TYPE_BUTTON}
                        title={openableProposedBlogUrl ? t.hijackCopyCommentWithLinkBtn : isEn ? "Copy template without URL" : "Chép mẫu chưa có link"}
                        onClick={() => void onCopyText(finalProposedComment, proposedCommentCopyKey, t.copied)}
                        className={cn(PS.BTN, openableProposedBlogUrl && PS.BTN_PRIMARY, copiedKey === proposedCommentCopyKey && S.BTN_ACTIVE)}>
                        {copiedKey === proposedCommentCopyKey ? <CheckCircle2 className={PS.ICON_3_5_COPIED} /> : <Copy className={PS.ICON_3_5} />}
                        <span className={S.TRUNCATE}>{openableProposedBlogUrl ? t.hijackCopyCommentWithLinkBtn : isEn ? "Copy comment template" : "Chép mẫu bình luận"}</span>
                      </Button>
                    </div>

                    <div className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-page)] px-3 py-2.5">
                      <p className={SS.PLAN_STEP_COMMENT}>{finalProposedComment}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className={SS.SCAN_FOOTER_BETWEEN}>
          <div className={SS.SCAN_FOOTER_STATUS}>
            <span className="inline-flex min-w-0 items-center gap-1">
              <ShieldCheck className={PS.ICON_3_5_EMERALD_SHRINK} />
              <span className={SS.SCAN_FOOTER_ENGINE_TEXT}>{t.scanEngineIsolatedNote}</span>
            </span>
            <span className={SS.HIJACK_ENGINE_BADGE} title={t.aiEngineChromeNeonHint}>
              <Sparkles className={PS.ICON_3_5} />
              <span>{localizeSavedPlanRuleText(plan?.providerModel, isEn) || t.aiEngineChromeNeonBadge}</span>
            </span>
          </div>
          <div className={SS.SCAN_FOOTER_ACTIONS}>
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              disabled={isBusy}
              title={t.strategyGuideCloseBtn}
              onClick={onClose}
              className={cn(S.BTN, S.BTN_PRIMARY)}>
              <Check className={S.ICON_3_5} />
              <span className={S.TRUNCATE}>{t.strategyGuideCloseBtn}</span>
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function PostSyncCompactRow({
  post,
  weaponCode,
  weaponTag,
  weaponName,
  freshnessLabels,
  nowMs,
  t,
  onPostUpdated,
  onOpenHijackModal,
}: {
  post: FacebookPost;
  weaponCode?: FacebookWeaponCode;
  weaponTag: string;
  weaponName: string;
  freshnessLabels: AiPlanFreshnessLabels;
  nowMs: number;
  t: FbViaTextSet;
  onPostUpdated: (updated: FacebookPost) => void;
  onOpenHijackModal: (target: FacebookPost) => void;
}) {
  const [urlDraft, setUrlDraft] = useState(post.postUrl);
  const [saving, setSaving] = useState(false);
  const [fetching, setFetching] = useState(false);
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

  const postLabel = FB_VIA_UI.postDisplayTitle(t.postUnitPrefix, post.order, post.folderName);
  const isPosted = post.status === FB_VIA_UI.STATUS_POSTED;
  const openableUrl = resolveHttpUrl(urlDraft);
  const hasStats = hasAnyPostMetric(post.metrics);
  const pubTime = describePostPublishedTime(post, { labels: freshnessLabels, nowMs });
  const isZeroLinkCandidate = weaponCode !== FB_STRATEGY_CONSTANTS.WEAPON_BLOG_LINK;
  const isHotHijack = isZeroLinkCandidate && post.metrics.reactions >= FB_STRATEGY_CONSTANTS.HIJACK_REACTION_MIN;
  const hasSavedHijackPlan = Boolean(post.linkHijackPlan);
  const timeChipLabel = pubTime.hasTimestamp
    ? isPosted
      ? pubTime.relativeShort
        ? FB_VIA_UI.withTimeAndAgoTokens(t.syncPublishedAtWithAgo, pubTime.shortTimeDate, pubTime.relativeShort)
        : FB_VIA_UI.withTimeToken(t.syncPublishedAtTag, pubTime.shortTimeDate)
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

  return (
    <div className={SS.SYNC_ROW}>
      <div className={SS.SYNC_MAIN_LINE}>
        <div className={SS.SYNC_POST_COL}>
          <div className={SS.SYNC_POST_BADGES}>
            <span className={SS.SYNC_POST_CODE}>{postLabel}</span>
            <span className={isPosted ? PS.BLOG_BADGE_UPLOADED : PS.BLOG_BADGE_NOT_UPLOADED}>
              {isPosted ? <CheckCircle2 className={PS.ICON_3} /> : <Clock className={PS.ICON_3} />}
              <span>{isPosted ? t.statusPosted : t.statusUnposted}</span>
            </span>
            {timeChipLabel && (
              <span className={SS.SYNC_TIME_TAG} title={timeChipTooltip}>
                <Clock className={PS.ICON_3} />
                <span>{timeChipLabel}</span>
              </span>
            )}
            <span className={SS.SYNC_WEAPON_TAG} title={weaponName}>
              {weaponTag}
            </span>
            {post.contentKind !== FB_VIA_SCAN.CONTENT_VIDEO &&
              (weaponCode === FB_STRATEGY_CONSTANTS.WEAPON_W4 ? (
                <span className={SS.SYNC_ORIGIN_BADGE_COLOR} title={t.postOriginColorHint}>
                  <FileText className={PS.ICON_3_AMBER} />
                  <span>{t.postOriginColorBadge}</span>
                </span>
              ) : isAiTagged ? (
                <span className={SS.SYNC_ORIGIN_BADGE_AI} title={t.postOriginAiHint}>
                  <Sparkles className={PS.ICON_3_FUCHSIA} />
                  <span>{t.postOriginAiBadge}</span>
                </span>
              ) : (
                <span className={SS.SYNC_ORIGIN_BADGE_REAL} title={t.postOriginRealHint}>
                  <ImageIcon className={PS.ICON_3_EMERALD} />
                  <span>{t.postOriginRealBadge}</span>
                </span>
              ))}
            {sourceBadge && <span className={sourceBadge.cls}>{sourceBadge.label}</span>}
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
            className={cn(PS.BTN, Boolean(urlDraft.trim()) && PS.BTN_PRIMARY)}>
            {fetching ? <LoadingIcon className={PS.ICON_3_5_SPIN} /> : <RefreshCw className={PS.ICON_3_5} />}
            <span className={S.TRUNCATE}>{t.fetchMetricsBtn}</span>
          </Button>
          {openableUrl && (
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              title={t.openLiveFbPostTitle}
              aria-label={t.openLiveFbPostTitle}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => window.open(openableUrl, FB_VIA_UI.TARGET_BLANK, FB_VIA_UI.REL_NOOPENER)}
              className={TS.BLOG_URL_ICON_BTN}>
              <ArrowUpRight className={PS.ICON_3_5} />
            </Button>
          )}
        </div>

        <div className={SS.SYNC_METRICS_COL}>
          {hasStats ? (
            <>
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
              {post.metrics.reach > 0 && (
                <span className={SS.METRIC_CHIP_REACH} title={t.metricReach}>
                  <Eye className={PS.ICON_3} />
                  <span>{post.metrics.reach.toLocaleString("en-US")}</span>
                </span>
              )}
            </>
          ) : (
            <span className={SS.METRIC_EMPTY_TEXT}>{t.strategyNoMetricsYet}</span>
          )}
          {isZeroLinkCandidate && (
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              title={hasSavedHijackPlan ? t.hijackRowReadyTitle : t.hijackRowHotTitle}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onOpenHijackModal(post)}
              className={
                isHotHijack
                  ? SS.SYNC_HIJACK_HOT_BTN
                  : hasSavedHijackPlan
                    ? SS.SYNC_HIJACK_CACHED_BTN
                    : SS.SYNC_HIJACK_BTN
              }>
              {isHotHijack ? <Sparkles className={PS.ICON_3_5} /> : <Link2 className={PS.ICON_3_5} />}
              <span>{t.hijackRowBtn}</span>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export function FacebookStrategyTab({
  viaId,
  page,
  currentLang,
  t,
  onPageUpdated,
  onOpenInWebTab,
}: {
  viaId: string;
  page: FacebookPage;
  currentLang: Lang;
  t: FbViaTextSet;
  onPageUpdated?: (updatedPage: FacebookPage) => void;
  onOpenInWebTab?: (targetPost: FacebookPost) => void;
}) {
  const initialBundle = getCachedStrategyBundle(viaId, page.folderName);
  const [posts, setPosts] = useState<FacebookPost[]>(() => initialBundle?.posts ?? []);
  const [loading, setLoading] = useState(() => !initialBundle);
  const [loadError, setLoadError] = useState("");
  const [overviewKey, setOverviewKey] = useState(0);
  const [stageGuideModalOpen, setStageGuideModalOpen] = useState(false);
  const scope = strategyScope(viaId, page.folderName);
  const [activeSubview, setActiveSubview] = useStrategyPreference<StrategySubview>(
    scope, "view", FB_STRATEGY_CONSTANTS.SUBVIEW_PLAN, v => ["plan","metrics","insights","overview"].includes(String(v)));
  const [syncFilter, setSyncFilter] = useStrategyPreference<MetricsSyncFilter>(
    scope, "metricsFilter", posts.some(item => item.status === FB_VIA_UI.STATUS_POSTED)
      ? FB_STRATEGY_CONSTANTS.SYNC_FILTER_POSTED : FB_STRATEGY_CONSTANTS.SYNC_FILTER_ALL,
    v => ["all","posted","missing"].includes(String(v)));
  const [shortcut,setShortcut]=useState<ScanFilter>();
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [aiPlan, setAiPlan] = useState<FacebookAiMarketingPlan | null>(() => initialBundle?.aiPlan ?? null);
  const [optionsPage,setOptionsPage] = useState("");
  const [analyzingAiPlan, setAnalyzingAiPlan] = useState(false);
  const [lastFailure, saveFailure] = useStrategyPreference<AnalysisFailure | null>(
    scope, "lastFailure", initialBundle?.statusRes?.lastFailure ?? null, isAnalysisFailure);
  const [errorDetail, setErrorDetail] = useState<{scope: string; at: number; message: string} | null>(null);
  const [aiDiagnosisModalOpen, setAiDiagnosisModalOpen] = useState(false);
  const [hijackModalPostId, setHijackModalPostId] = useState<string | null>(null);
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
  const flights = useRef(new Map<string,string>());
  const [cancellingId,setCancellingId] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const { copiedKey, copyText } = useClipboardFeedback({ duration: CLIPBOARD_FEEDBACK.SHORT_DURATION_MS, language: currentLang });

  useEffect(() => {
    setOptionsPage("");
    activePageKeyRef.current = `${viaId}::${page.folderName}`;
    setAnalyzingAiPlan(flights.current.has(activePageKeyRef.current));
    return () => {
      activePageKeyRef.current = "";
    };
  }, [viaId, page.folderName]);

  useEffect(() => {
    setFollowerPageUrlDraft(page.facebookPageUrl || "");
  }, [page.folderName, page.facebookPageUrl]);

  const executeOrAttachAiMarketingPlan = useCallback(
    async (focusPlanTabOnSuccess: boolean, existingId?: string, analysisOptions?: PageAnalysisOptions) => {
      const targetKey = `${viaId}::${page.folderName}`;
      setAnalyzingAiPlan(true);
      if (flights.current.has(targetKey)) return;
      const runId = existingId || crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
      flights.current.set(targetKey,runId);
      try {
        const generated = await requestFacebookViaApi<FacebookAiMarketingPlan>(
          FB_VIA_ROUTES.pageAiMarketingPlan(viaId, page.folderName),
          FB_VIA_ROUTES.METHOD_POST,
          {runId,attachOnly: !focusPlanTabOnSuccess,analysisOptions},
        );
        saveFailure(null);
        const cached = getCachedStrategyBundle(viaId, page.folderName);
        if (cached) setCachedStrategyBundle(viaId, page.folderName, {...cached, aiPlan: generated, statusRes: null});
        if (activePageKeyRef.current === targetKey) {
          setNowTick(Date.now());
          setAiPlan(generated);
          if (focusPlanTabOnSuccess) {
            setActiveSubview(FB_STRATEGY_CONSTANTS.SUBVIEW_PLAN);
          }
          toast.success(t.aiAnalyzeSuccessToast);
        }
      } catch (error) {
        const message = getErrorMessage(error,t.loadError);
        const cancelled = message === FB_STRATEGY_CONSTANTS.CANCELLED_PLAN;
        if (!cancelled) {
          const failure = analysisFailure(message);
          saveFailure(failure);
          setErrorDetail({scope, at: failure.at, message});
        }
        if (activePageKeyRef.current === targetKey) {
          if (cancelled) toast.info(t.aiCancelled);
          else toast.error(message);
        }
      } finally {
        flights.current.delete(targetKey);
        setCancellingId(id => id === runId ? "" : id);
        if (activePageKeyRef.current === targetKey) {
          setAnalyzingAiPlan(false);
        }
      }
    },
    [viaId, page.folderName, t.aiAnalyzeSuccessToast, t.aiCancelled, t.loadError, setActiveSubview, scope, saveFailure],
  );

  const loadPosts = useCallback(
    async (silent = false) => {
      const seq = ++seqRef.current;
      const cached = getCachedStrategyBundle(viaId, page.folderName);
      if (!silent && cached) {
        setPosts(cached.posts);
        setAiPlan(cached.aiPlan);
        setLoading(false);
      } else if (!silent) {
        setLoading(true);
      }
      setLoadError("");
      try {
        const [list, savedPlan, statusRes] = await Promise.all([
          requestFacebookViaApi<FacebookPost[]>(FB_VIA_ROUTES.posts(viaId, page.folderName, FB_VIA_SCAN.SCOPE_POST)),
          requestFacebookViaApi<FacebookAiMarketingPlan | null>(FB_VIA_ROUTES.pageAiMarketingPlan(viaId, page.folderName)).catch(() => cached?.aiPlan ?? null),
          requestFacebookViaApi<FacebookAiMarketingPlanStatusResult>(FB_VIA_ROUTES.pageAiMarketingPlanStatus(viaId, page.folderName)).catch(
            () => null,
          ),
        ]);
        if (seq === seqRef.current) {
          const latest = getCachedStrategyBundle(viaId, page.folderName)?.aiPlan;
          const fresh = latest && (!savedPlan || Date.parse(latest.generatedAt) > Date.parse(savedPlan.generatedAt)) ? latest : savedPlan;
          setCachedStrategyBundle(viaId, page.folderName, { posts: list, aiPlan: fresh, statusRes });
          setPosts(list);
          setAiPlan(current => current && (!fresh || Date.parse(current.generatedAt)>Date.parse(fresh.generatedAt)) ? current : fresh);
          if (isAnalysisFailure(statusRes?.lastFailure) && !flights.current.has(`${viaId}::${page.folderName}`)) {
            saveFailure(statusRes.lastFailure);
          }
          if (statusRes?.analyzing && !(fresh && Date.parse(fresh.generatedAt) >= Date.parse(statusRes.startedAt || ""))) {
            void executeOrAttachAiMarketingPlan(false,statusRes.runId);
          } else if (!flights.current.has(`${viaId}::${page.folderName}`)) {
            setAnalyzingAiPlan(false);
          }
        }
      } catch (error) {
        if (seq === seqRef.current) setLoadError(getErrorMessage(error, t.loadError));
      } finally {
        if (seq === seqRef.current && !silent) setLoading(false);
      }
    },
    [viaId, page.folderName, t.loadError, executeOrAttachAiMarketingPlan, saveFailure],
  );

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  const isEn = currentLang === FB_VIA_UI.LANG_EN;
  const report = useMemo(() => analyzeFacebookPageStrategy(page, posts, undefined, currentLang), [page, posts, currentLang]);
  const funnelKpis = useMemo(() => computeBlogFunnelKpis(page, posts), [page, posts]);
  const uploadedBlogUrlSet = useMemo(() => {
    const set = new Set<string>();
    posts.forEach((item) => {
      if (item.blogStatus !== FB_VIA_SCAN.BLOG_UPLOADED) return;
      const resolved = resolveHttpUrl(item.blogUrl);
      if (resolved) set.add(resolved.replace(/\/+$/, "").toLowerCase());
    });
    return set;
  }, [posts]);
  const effectiveHeatPct = aiPlan?.talkingAboutRatioPct ?? funnelKpis.talkingAboutRatioPct;
  const resolvedPlanTargetDate = aiPlan
    ? aiPlan.analysisOptions?.targetDate ||
      aiPlan.slots?.[0]?.targetDate ||
      (Number.isFinite(Date.parse(aiPlan.generatedAt)) ? vnPlanDate(Date.parse(aiPlan.generatedAt), 1) : "")
    : "";
  const activePlanMarkdown = useMemo(() => {
    const raw = cleanPlanCaptions(aiPlan?.productionBriefMarkdown || "", aiPlan?.slots || []);
    if (!raw || !resolvedPlanTargetDate || raw.includes("Ngày đăng dự kiến (VN) · ")) return raw;
    const displayDate = displayPlanDate(resolvedPlanTargetDate);
    const dateLine = `Ngày đăng dự kiến (VN) · ${displayDate}`;
    const withTopDate = raw.startsWith("# ") ? raw.replace(/^([^\r\n]+)/, `$1\n\n${dateLine}`) : `${dateLine}\n\n${raw}`;
    return withTopDate.replace(/\n\n(\d{2}:\d{2} VN)\n\n/g, `\n\n${displayDate}\n\n$1\n\n`);
  }, [aiPlan?.productionBriefMarkdown, aiPlan?.slots, resolvedPlanTargetDate]);

  useEffect(() => {
    setNowTick(Date.now());
    const intervalId = window.setInterval(() => setNowTick(Date.now()), 30000);
    return () => window.clearInterval(intervalId);
  }, [aiPlan]);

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

  const aiFreshness = useMemo(
    () =>
      aiPlan
        ? describeAiPlanFreshness({
            generatedAt: aiPlan.generatedAt,
            basedOnTrackedPosts: aiPlan.basedOnTrackedPosts,
            trackedPostsCount: report.trackedPostsCount,
            posts,
            followersFetchedAt: page.followersFetchedAt,
            labels: freshnessLabels,
            nowMs: nowTick,
          })
        : null,
    [aiPlan, report.trackedPostsCount, posts, page.followersFetchedAt, freshnessLabels, nowTick],
  );

  const currentKey = viaId+"::"+page.folderName;
  const failure = lastFailure && lastFailure.at > (Date.parse(aiPlan?.generatedAt ?? "") || 0)
    ? failureText(lastFailure, isEn) : null;
  const analysisError = failure && errorDetail?.scope === scope && errorDetail.at === lastFailure?.at
    ? errorDetail.message : failure?.title;
  const errorLabel = failure?.label;
  const cancelAnalysis = async () => {
    const runId = flights.current.get(currentKey);
    if (!runId || cancellingId === runId) return;
    setCancellingId(runId);
    try {
      // A fast click can reach the server before the start request finishes resolving the Page.
      for (const delay of [0,150,400,900]) {
        if (delay) await new Promise(resolve=>setTimeout(resolve,delay));
        if (flights.current.get(currentKey)!==runId) return;
        const result = await requestFacebookViaApi<{cancelled:boolean}>(
          FB_VIA_ROUTES.pageAiMarketingPlanCancel(viaId,page.folderName), FB_VIA_ROUTES.METHOD_POST, {runId});
        if (result.cancelled) return;
      }
      if (flights.current.get(currentKey)===runId) throw new Error(t.loadError);
    } catch (error) {
      if (flights.current.get(currentKey)===runId && activePageKeyRef.current===currentKey) toast.error(getErrorMessage(error,t.loadError));
      setCancellingId(id=>id===runId?"":id);
    }
  };
  const cancelling = !!cancellingId && cancellingId===flights.current.get(currentKey);
  const cancelAction = analyzingAiPlan && (
    <Button type="button" variant={FB_VIA_UI.UNSTYLED} disabled={cancelling}
      className={cn(S.BTN,S.BTN_DANGER,"shrink-0 whitespace-nowrap")} onClick={()=>void cancelAnalysis()}>
      <CircleStop className={PS.ICON_3_5} />
      <span>{cancelling?t.aiCancelling:t.aiCancelBtn}</span>
    </Button>
  );

  const handleRunAiMarketingPlan = async () => {
    if (analyzingAiPlan) return;
    setAiDiagnosisModalOpen(false);
    setOptionsPage(currentKey);
  };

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
    const cached=getCachedStrategyBundle(updated.viaId,updated.pageFolder);
    if(cached) setCachedStrategyBundle(updated.viaId,updated.pageFolder,{...cached,posts:cached.posts.map(p=>p.id===updated.id?updated:p)});
    setPosts((current) => current.map((item) => (item.id === updated.id ? updated : item)));
  }, []);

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
  const visibleSyncRows = filteredSyncPosts.slice(rowStart, rowEnd);

  const visibleFormatRows = useMemo(
    () => report.weaponRows.filter((row) => row.isEngagementWeapon || row.totalPosts > 0),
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
  const planned = aiPlan && (aiPlan.analysisOptions?.mix || (aiPlan.development && aiPlan.development.mode !== "auto")) ? aiPlan : null;
  const plannedLinks = planned?.slots.filter(s=>s.isLinkSlot).length ?? 0;
  const isReady = (planned ? plannedLinks : policy.quota)>0;
  const isWarming = report.linkReadiness === FB_STRATEGY_CONSTANTS.READINESS_WARMING;
  const verdictCardClass = isReady ? SS.VERDICT_CARD_READY : isWarming ? SS.VERDICT_CARD_WARMING : SS.VERDICT_CARD_LOCKED;
  const verdictIconClass = isReady ? SS.VERDICT_ICON_READY : isWarming ? SS.VERDICT_ICON_WARMING : SS.VERDICT_ICON_LOCKED;
  const verdictBadgeClass = isReady ? SS.VERDICT_BADGE_READY : isWarming ? SS.VERDICT_BADGE_WARMING : SS.VERDICT_BADGE_LOCKED;
  const verdictBadgeLabel = isEn ? `Stage ${policy.stage}/5` : "Giai đoạn "+policy.stage+"/5";
  const verdictTitle = planned ? (isEn ? "Saved plan · " : "Lịch đã lưu · ") + plannedLinks + "/" + planned.slots.length + (isEn ? " with links" : " bài có link") : isEn
    ? `Recommend ${policy.quota} link post${policy.quota === 1 ? "" : "s"} out of ${policy.count} posts`
    : "Đề xuất "+policy.quota+" bài có link trên "+policy.count+" bài";
  const strategyPromptCopyKey = FB_VIA_UI.strategyCopyKey(page.folderName, "full-prompt");
  const hijackCommentCopyKey = FB_VIA_UI.strategyCopyKey(page.folderName, "hijack-comment");
  const fallbackDomainHint = page.websiteUrl ? `${page.websiteUrl.replace(/\/+$/, "")}/<slug>` : "https://feji.in/<slug>";

  const stageNames = isEn
    ? (["Foundation", "Link Trial", "Validation", "Expansion", "Sustain"] as const)
    : (["Xây nền", "Thử link", "Xác nhận", "Mở rộng", "Duy trì"] as const);
  const stageDescriptions = isEn
    ? ([
        "Run 100% 0-Link (3 posts/day) to unlock organic recommendations and raise tracking coverage ≥ 75%.",
        "Trial 1 Link post/day once ≥ 2 posts hit ≥ 500 reactions (7d) or ≥ 3 posts record 24h Reach & Clicks.",
        "Scale to 2 Link posts/4 posts once ≥ 75% are measured and ≥ 5 posts record positive Clicks & Reach (≥ 3 this week).",
        "Expand to 3 Link posts/4 posts once ≥ 10 posts record positive Clicks & Reach and GA4 sessions register this week.",
        "Sustain 4/4 Link posts once ≥ 16 proven posts accumulate with consistent revenue across 2 consecutive weeks.",
      ] as const)
    : ([
        "Chạy 100% 0-Link (3 bài/ngày) để mở đề xuất tự nhiên và kéo độ phủ đo lường ≥ 75%.",
        "Mở thử 1 bài gắn Link/ngày khi có ≥ 2 bài ≥ 500 cảm xúc (7 ngày) hoặc ≥ 3 bài có Reach & Click sau 24h.",
        "Tăng lên 2 bài Link/4 bài khi đo ≥ 75% bài và tích lũy ≥ 5 bài có Click & Reach dương (≥ 3 bài tuần này).",
        "Mở rộng 3 bài Link/4 bài khi tích lũy ≥ 10 bài có Click & Reach dương và ghi nhận phiên GA4 tuần này.",
        "Duy trì 4/4 bài khi tích lũy ≥ 16 bài hiệu quả và có doanh thu ổn định ở cả 2 tuần liên tiếp.",
      ] as const);
  const milestones = [1, 2, 3, 4, 5].map((step) => ({
    step,
    phaseName: stageNames[step - 1],
    ratio: `${step - 1}/${step <= 2 ? 3 : 4}`,
    label: `${stageNames[step - 1]} ${step - 1}/${step <= 2 ? 3 : 4}`,
    desc: stageDescriptions[step - 1],
    tooltip: isEn
      ? `${stageNames[step - 1]} (${step - 1}/${step <= 2 ? 3 : 4} link posts) — ${stageDescriptions[step - 1]}`
      : `${stageNames[step - 1]} (${step - 1}/${step <= 2 ? 3 : 4} bài có link) — ${stageDescriptions[step - 1]}`,
    done: step < policy.stage,
    active: step === policy.stage,
  }));

  return (
    <div className={SS.ROOT}>
      <div className={SS.SUMMARY_GRID}>
        <div className={verdictCardClass}>
          <div className={SS.VERDICT_HEAD_ROW}>
            <div className={SS.VERDICT_HEAD_LEFT}>
              <div className={verdictIconClass}>
                {isReady ? <Unlock className={S.ICON_5} /> : isWarming ? <Flame className={S.ICON_5} /> : <Lock className={S.ICON_5} />}
              </div>
              <h3 className={SS.VERDICT_TITLE} title={verdictTitle}>
                {verdictTitle}
              </h3>
            </div>
            <div className={SS.VERDICT_HEAD_RIGHT}>
              <Button
                variant={FB_VIA_UI.UNSTYLED}
                type={FB_VIA_UI.TYPE_BUTTON}
                title={isEn ? "View detailed 5-stage link unlock rules" : "Xem chi tiết quy tắc 5 giai đoạn mở link"}
                onClick={() => setStageGuideModalOpen(true)}
                className={SS.VERDICT_GUIDE_TRIGGER}>
                <HelpCircle className={PS.ICON_3_5_CYAN} />
                <span className={S.TRUNCATE}>{isEn ? "5-Stage Rules" : "Quy tắc 5 mức"}</span>
              </Button>
              <span className={verdictBadgeClass}>{verdictBadgeLabel}</span>
            </div>
          </div>
          <p className={SS.VERDICT_DESC}>{planned && (isEn ? "Automatic benchmark · " : "Mốc tự động · ")}{planned && (policy.quota + "/" + policy.count + " · ")}{policy.reason}</p>
          <div className={SS.MILESTONE_GRID}>
            {milestones.map((m) => (
              <Button
                key={m.step}
                variant={FB_VIA_UI.UNSTYLED}
                type={FB_VIA_UI.TYPE_BUTTON}
                title={m.tooltip}
                onClick={() => {
                  setActiveSubview(FB_STRATEGY_CONSTANTS.SUBVIEW_OVERVIEW);
                  setOverviewKey((k) => k + 1);
                }}
                className={m.done ? SS.MILESTONE_DONE : m.active ? SS.MILESTONE_ACTIVE : SS.MILESTONE_IDLE}>
                {m.done ? (
                  <CheckCircle2 className={PS.ICON_3_5_EMERALD_SHRINK} />
                ) : (
                  <Clock className={m.active ? PS.ICON_3_5_AMBER : PS.ICON_3_5_SLATE} />
                )}
                <span className={S.TRUNCATE}>{m.label}</span>
              </Button>
            ))}
          </div>
        </div>

        <div className={SS.STATS_CARD}>
          <div className={SS.STAT_BOX}>
            <span className={SS.STAT_BOX_HEAD}>
              <span className={S.TRUNCATE}>{t.followersLabel}</span>
              {scanningFollowers ? <LoadingIcon className={PS.ICON_3_5_SPIN} /> : <Users className={PS.ICON_3_PURPLE} />}
            </span>
            <p className={SS.STAT_BOX_VALUE}>{Math.max(0, page.followersCount ?? 0).toLocaleString(FB_VIA_UI.LOCALE_EN)}</p>
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              disabled={scanningFollowers}
              title={t.followersScanBtn}
              onClick={() => void handleScanFollowers()}
              className={SS.STAT_JUMP_BTN}>
              <span>{scanningFollowers ? t.followersScanningBtn : t.followersScanBtn}</span>
            </Button>
          </div>

          <div className={SS.STAT_BOX}>
            <span className={SS.STAT_BOX_HEAD}>
              <span className={S.TRUNCATE}>{t.strategyStatTracked}</span>
              <Link2 className={PS.ICON_3_PURPLE} />
            </span>
            <p className={SS.STAT_BOX_VALUE}>{`${report.trackedPostsCount} / ${report.postedCount}`}</p>
            {report.untrackedPostedCount > 0 ? (
              <Button
                variant={FB_VIA_UI.UNSTYLED}
                type={FB_VIA_UI.TYPE_BUTTON}
                title={t.strategyStatJumpInput}
                onClick={() => {
                  setActiveSubview(FB_STRATEGY_CONSTANTS.SUBVIEW_METRICS);
                  setSyncFilter(FB_STRATEGY_CONSTANTS.SYNC_FILTER_MISSING);
                  setMetricsPage(FB_VIA_PAGINATION.FIRST_PAGE);
                }}
                className={SS.STAT_JUMP_BTN}>
                <span>{t.strategyStatJumpInput}</span>
              </Button>
            ) : (
              <span className={SS.STAT_BOX_SUB}>{FB_VIA_UI.withCountToken(t.strategyStatPostedTotal, report.postedCount)}</span>
            )}
          </div>

          <div className={SS.STAT_BOX}>
            <span className={SS.STAT_BOX_HEAD}>
              <span className={S.TRUNCATE}>{t.strategyStatAvgLikes}</span>
              <Heart className={PS.ICON_3_EMERALD} />
            </span>
            <p className={SS.STAT_BOX_VALUE}>{report.avgReactions.toLocaleString("en-US")}</p>
            <span className={SS.STAT_BOX_SUB}>{FB_VIA_UI.withCountToken(t.strategyStatPeakLikes, report.maxReactions)}</span>
          </div>

          <div className={SS.STAT_BOX}>
            <span className={SS.STAT_BOX_HEAD}>
              <span className={S.TRUNCATE}>{t.strategyStatBreakout}</span>
              <Flame className={PS.ICON_3_PURPLE} />
            </span>
            <p className={SS.STAT_BOX_VALUE}>{report.breakoutPostsCount}</p>
            <span className={SS.STAT_BOX_SUB}>{t.strategyStatBreakoutGoal}</span>
          </div>
        </div>
      </div>

      <div className={SS.SUBNAV_BAR}>
        <div className={SS.SUBNAV_LEFT}>
          <div className={PS.FILTER_GROUP}>
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              aria-pressed={activeSubview === FB_STRATEGY_CONSTANTS.SUBVIEW_PLAN}
              title={t.strategySubviewPlan}
              onClick={() => setActiveSubview(FB_STRATEGY_CONSTANTS.SUBVIEW_PLAN)}
              className={cn(PS.FILTER_SEG_BASE, activeSubview === FB_STRATEGY_CONSTANTS.SUBVIEW_PLAN ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE)}>
              <Sparkles className={PS.ICON_3_5} />
              <span className={S.TRUNCATE}>{t.strategySubviewPlan}</span>
            </Button>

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
            title={t.fetchAllMetricsTitle}
            disabled={syncingAll}
            onClick={() => {setShortcut(undefined);setScanModalOpen(true);}}
            className={cn(PS.BTN, report.linkedUrlPostsCount > 0 && PS.BTN_PRIMARY, scanModalOpen && S.BTN_ACTIVE)}>
            {syncingAll ? <LoadingIcon className={PS.ICON_3_5_SPIN} /> : <RefreshCw className={PS.ICON_3_5} />}
            <span className={S.TRUNCATE}>
              {report.linkedUrlPostsCount > 0 ? `${t.fetchAllMetricsBtn} (${report.linkedUrlPostsCount})` : t.fetchAllMetricsBtn}
            </span>
          </Button>

          <LayoutLibrary posts={posts} buttonClass={PS.BTN} lang={currentLang} />
          <Button
            variant={FB_VIA_UI.UNSTYLED}
            type={FB_VIA_UI.TYPE_BUTTON}
            title={t.aiAnalyzeTitle}
            disabled={analyzingAiPlan || syncingAll}
            onClick={() => void handleRunAiMarketingPlan()}
            className={cn(SS.BTN_AI_ANALYZE, analyzingAiPlan && S.BTN_ACTIVE)}>
            {analyzingAiPlan ? <LoadingIcon className={PS.ICON_3_5_SPIN} /> : <Sparkles className={PS.ICON_3_5} />}
            <span className={S.TRUNCATE}>{analyzingAiPlan ? t.aiAnalyzingBtn : aiPlan ? t.aiReanalyzeBtn : t.aiAnalyzeBtn}</span>
          </Button>
          {cancelAction}

          <Button
            variant={FB_VIA_UI.UNSTYLED}
            type={FB_VIA_UI.TYPE_BUTTON}
            disabled={!aiPlan || analyzingAiPlan}
            title={!aiPlan ? t.copyStrategyNeedAnalyzeHint : t.copyStrategyPromptBtn}
            onClick={() => aiPlan && void copyText(activePlanMarkdown, strategyPromptCopyKey, t.copyStrategyPromptToast)}
            className={cn(PS.BTN, Boolean(aiPlan) && PS.BTN_PRIMARY, copiedKey === strategyPromptCopyKey && S.BTN_ACTIVE)}>
            {copiedKey === strategyPromptCopyKey ? <CheckCircle2 className={S.ICON_3_5_COPIED} /> : <Copy className={PS.ICON_3_5} />}
            <span className={S.TRUNCATE}>{t.copyStrategyPromptBtn}</span>
          </Button>

          <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.refresh} aria-label={t.refresh} onClick={() => void loadPosts()} className={cn(S.BTN, S.BTN_HEADER_ICON)}>
            <RefreshCw className={S.ICON_3_5} />
          </Button>
        </div>
      </div>

      {activeSubview === FB_STRATEGY_CONSTANTS.SUBVIEW_OVERVIEW && (
        <MarketingDashboard
          openScan={filter=>{setShortcut(filter);setScanModalOpen(true);}}
          key={`${viaId}:${page.folderName}:${overviewKey}`}
          page={page}
          posts={posts}
          plan={aiPlan}
          lang={currentLang}
          onUpdate={handlePostUpdated}
        />
      )}
      {activeSubview === FB_STRATEGY_CONSTANTS.SUBVIEW_PLAN && (
        aiPlan ? (
          <div className={SS.PLAN_WORKSPACE_FIXED_SHELL}>
            {aiPlan.slots.some((s) => s.imageSourceMode === "REAL_HD" && !s.layoutId) && (
              <div className="box-border min-h-[40px] shrink-0 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 flex items-center gap-2 text-xs font-bold text-amber-500">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {isEn
                    ? "Legacy plan preserved. Click AI Re-analyze to apply the latest layout rules."
                    : "Kế hoạch cũ được giữ nguyên. Chọn AI Phân tích lại để áp dụng quy tắc bố cục mới."}
                </span>
              </div>
            )}
            <div className={SS.AI_DIRECTOR_BAR}>
              <div className={SS.AI_DIRECTOR_BAR_LEFT}>
                <span className={SS.AI_DIRECTOR_BADGE}>
                  <Sparkles className={PS.ICON_3} />
                  <span title={aiPlan.development?.summary}>{aiPlan.development ? developmentLabel(aiPlan.development, isEn) : t.aiDirectorBadge}</span>
                </span>
                <span
                  className={SS.AI_MIX_PILL}
                  title={aiPlan.dailyMixRationale || aiPlan.orderStrategyRationale}>
                  {summarizeDailySlotsMix(aiPlan.slots ?? [], {
                    engagementUnit: t.aiMixEngageUnit,
                    postUnit: t.aiMixPostUnit,
                    linkUnit: t.aiMixLinkUnit,
                    zeroLinkTag: t.aiMixZeroLinkTag,
                  }).label}
                </span>
                {effectiveHeatPct > 0 && (
                  <span
                    className={effectiveHeatPct >= 100 ? SS.AI_HEAT_PILL_HOT : SS.AI_HEAT_PILL_WARM}
                    title={FB_VIA_UI.withCountToken(t.aiBarHeatTooltip, effectiveHeatPct)}>
                    <Flame className={PS.ICON_3} />
                    <span>{FB_VIA_UI.withCountToken(t.aiBarHeatLabel, effectiveHeatPct)}</span>
                  </span>
                )}
                {report.topHijackCandidate && (
                  <Button
                    variant={FB_VIA_UI.UNSTYLED}
                    type={FB_VIA_UI.TYPE_BUTTON}
                    title={FB_VIA_UI.withCodeAndCountTokens(
                      t.aiHijackQuickTooltip,
                      report.topHijackCandidate.codeLabel,
                      report.topHijackCandidate.reactions.toLocaleString("en-US"),
                    )}
                    onClick={() => {
                      const target = posts.find((item) => item.order === report.topHijackCandidate?.order);
                      if (target) {
                        setHijackModalPostId(target.id);
                      } else {
                        setAiDiagnosisModalOpen(true);
                      }
                    }}
                    className={SS.AI_HIJACK_PILL_BTN}>
                    <Link2 className={PS.ICON_3} />
                    <span>
                      {FB_VIA_UI.withCodeAndCountTokens(
                        t.aiHijackQuickPill,
                        report.topHijackCandidate.codeLabel,
                        report.topHijackCandidate.reactions.toLocaleString("en-US"),
                      )}
                    </span>
                  </Button>
                )}
                <p className={SS.AI_DIRECTOR_BAR_SUMMARY} title={aiPlan.executiveDiagnosis}>
                  {aiPlan.executiveDiagnosis}
                </p>
              </div>
              <div className={SS.AI_DIRECTOR_BAR_RIGHT}>
                {!analyzingAiPlan && aiPlan.providerModel && (
                  <span
                    className={
                      aiPlan.providerModel.includes(FB_STRATEGY_CONSTANTS.CHROME_CHAT_DETECT_TOKEN)
                        ? SS.AI_PROVIDER_MODEL_PILL
                        : SS.AI_PROVIDER_FALLBACK_PILL
                    }
                    title={t.aiEngineChromeNeonHint}>
                    <Sparkles className={PS.ICON_3} />
                    <span>{localizeSavedPlanRuleText(aiPlan.providerModel, isEn)}</span>
                  </span>
                )}
                {analyzingAiPlan ? (
                  <span className={SS.AI_ANALYZING_PILL}>
                    <LoadingIcon className={PS.ICON_3_5_SPIN} />
                    <span>{t.aiBarAnalyzingLive}</span>
                  </span>
                ) : analysisError || aiFreshness?.isOutdated ? (
                  <Button
                    variant={FB_VIA_UI.UNSTYLED}
                    type={FB_VIA_UI.TYPE_BUTTON}
                    disabled={syncingAll}
                    title={analysisError || FB_VIA_UI.withTimeAndAgoTokens(
                      t.aiBarStaleTooltip,
                      aiFreshness.fullDateTime,
                      aiFreshness.relativeFull,
                    )}
                    onClick={() => void handleRunAiMarketingPlan()}
                    className={SS.AI_STALE_PILL_BTN}>
                    <AlertTriangle className={PS.ICON_3_5_AMBER} />
                    <span>
                      {analysisError ? errorLabel : FB_VIA_UI.withTimeAndAgoTokens(
                        t.aiBarStaleTime,
                        aiFreshness.compactTimeLabel,
                        aiFreshness.relativeShort,
                      )}
                    </span>
                  </Button>
                ) : aiFreshness ? (
                  <span
                    className={SS.AI_FRESH_PILL}
                    title={`${FB_VIA_UI.withCountToken(
                      FB_VIA_UI.withTimeAndAgoTokens(
                        t.aiBarFreshTooltip,
                        aiFreshness.fullDateTime,
                        aiFreshness.relativeFull,
                      ),
                      aiPlan.basedOnTrackedPosts,
                    )} · ${aiPlan.providerModel}`}>
                    <span className={aiFreshness.isJustNow ? SS.AI_JUST_NOW_DOT : SS.AI_FRESH_DOT} />
                    <span>
                      {FB_VIA_UI.withTimeAndAgoTokens(
                        t.aiBarFreshTime,
                        aiFreshness.compactTimeLabel,
                        aiFreshness.relativeFull,
                      )}
                    </span>
                  </span>
                ) : null}
                <Button
                  variant={FB_VIA_UI.UNSTYLED}
                  type={FB_VIA_UI.TYPE_BUTTON}
                  title={t.aiDirectorModalTitle}
                  onClick={() => setAiDiagnosisModalOpen(true)}
                  className={SS.AI_DIRECTOR_DETAIL_BTN}>
                  <Eye className={PS.ICON_3_5} />
                  <span>{t.aiDirectorViewDetailBtn}</span>
                </Button>
              </div>
            </div>

            <div className={cn(SS.PLAN_GRID,aiPlan.slots.length===4 && "lg:!grid-cols-4")}>
              {(aiPlan.slots ?? []).map((slot) => {
                const fallbackPlanDate = Number.isFinite(Date.parse(aiPlan.generatedAt))
                  ? vnPlanDate(Date.parse(aiPlan.generatedAt), 1)
                  : "";
                const slotDateIso = slot.targetDate || aiPlan.analysisOptions?.targetDate || fallbackPlanDate;
                const slotDateSuffix = slotDateIso ? ` · ${displayPlanDate(slotDateIso)}` : "";
                const slotLabel = isEn
                  ? `Post ${slot.slotNumber} · ${slot.timeVn} VN${slotDateSuffix}`
                  : `Bài ${slot.slotNumber} · ${slot.timeVn} VN${slotDateSuffix}`;
                const label = slot.strategy || slot.postSequenceRole;
                const slotSub = currentLang === "vi"
                  ? ({"Engagement":"Tương tác","Golden Storytelling":"Kể chuyện cảm xúc","Hybrid":"Kết hợp","Storytelling":"Bài thường"} as Record<string,string>)[label] || label
                  : label;
                const slotTitle = currentLang === "vi" && slot.weaponTitle === label
                  ? slot.topicAndHookAngle.split(/[:：]/)[0]?.trim() || slotSub
                  : slot.weaponTitle;
                const slotCapCopyKey = FB_VIA_UI.strategyCopyKey(page.folderName, `ai-slot-${slot.slotNumber}-cap`);
                const slotCmtCopyKey = FB_VIA_UI.strategyCopyKey(page.folderName, `ai-slot-${slot.slotNumber}-cmt`);
                const slotCmt2CopyKey = FB_VIA_UI.strategyCopyKey(page.folderName, `ai-slot-${slot.slotNumber}-cmt2`);
                const slotBlogCopyKey = FB_VIA_UI.strategyCopyKey(page.folderName, `ai-slot-${slot.slotNumber}-blog`);
                const slotCardCopyKey = FB_VIA_UI.strategyCopyKey(page.folderName, `ai-slot-${slot.slotNumber}-full`);
                const slotWithDate = slotDateIso && !slot.targetDate ? { ...slot, targetDate: slotDateIso } : slot;
                const slotMarkdown = buildSingleAiSlotBriefMarkdown(page, slotWithDate);
                const captionForPage = readyPageCaption(slot.sampleEnglishCaption || "", slot);
                const fullBlogBriefText = [slotDateIso && displayPlanDate(slotDateIso)+" · "+slot.timeVn+" VN", captionForPage, slot.visualDirection, slotWebBrief(slot)].filter(Boolean).join("\n\n");
                const isMultiPhotoSlot =
                  slot.imageSourceMode === "REAL_HD" && (slot.photoCountSuggestion ?? 1) >= 3;
                const imgBadgeMap: Record<FacebookAiImageSourceMode, { cls: string; label: string }> = {
                  REAL_HD: isMultiPhotoSlot
                    ? {
                        cls: SS.AI_IMG_MODE_ALBUM,
                        label: FB_VIA_UI.withCountToken(t.aiImgModeAlbumBadge, slot.photoCountSuggestion ?? 4),
                      }
                    : { cls: SS.AI_IMG_MODE_REAL, label: t.aiImgModeRealBadge },
                  AI_RESTORED_REAL: { cls: SS.AI_IMG_MODE_AI, label: t.aiImgModeRestoredBadge },
                  AI_EXTENDED_REAL: { cls: SS.AI_IMG_MODE_AI, label: t.aiImgModeExtendedBadge },
                  AI_GENERATED: { cls: SS.AI_IMG_MODE_AI, label: t.aiImgModeAiBadge },
                  FB_NATIVE_COLOR: { cls: SS.AI_IMG_MODE_COLOR, label: t.aiImgModeColorBadge },
                };
                const imgBadge = imgBadgeMap[slot.imageSourceMode] ?? imgBadgeMap.REAL_HD;
                const postCategory = slot.postCategory ?? resolveWeaponRoleCategory(slot.weaponCode, slot.isLinkSlot);
                const rolePillCls = slot.isLinkSlot
                  ? SS.PLAN_LINK_PILL
                  : postCategory === "POST"
                    ? SS.PLAN_POST_NOLINK_PILL
                    : SS.PLAN_NOLINK_PILL;
                const rolePillLabel = slot.isLinkSlot
                  ? t.strategyBadgePostLink
                  : postCategory === "POST"
                    ? t.strategyBadgePostNoLink
                    : t.strategyBadgeEngageNoLink;
                const resolvedLinkPair = slot.isLinkSlot && !slot.strategy
                  ? resolveLinkSlotCommentPair(slot, {
                      fallbackDomainHint,
                      subjectLabel: report.subjectLabel,
                    })
                  : null;
                const candidateSlotUrl = slot.isLinkSlot
                  ? (resolvedLinkPair?.openableLinkUrl ? resolveHttpUrl(resolvedLinkPair.openableLinkUrl) : "") ||
                    extractOpenableHttpUrl(slot.sampleFirstComment)
                  : "";
                const openableSlotLinkUrl =
                  candidateSlotUrl && uploadedBlogUrlSet.has(candidateSlotUrl.replace(/\/+$/, "").toLowerCase())
                    ? candidateSlotUrl
                    : "";
                return (
                  <div key={slot.slotNumber} className={slot.isLinkSlot ? SS.PLAN_CARD_LINK : SS.PLAN_CARD}>
                    <div className={SS.PLAN_TOP_STACK}>
                      <div className={SS.SLOT_HEAD_ROW}>
                        <div className={SS.SLOT_HEAD_LEFT}>
                          <span className={SS.PLAN_TIME_PILL} title={slotLabel}>
                            <Clock className={PS.ICON_3_5} />
                            <span>{slotLabel}</span>
                          </span>
                          <span className={SS.SLOT_US_TIME_SUB} title={slot.postSequenceRole || slotSub}>
                            {slotSub}
                          </span>
                        </div>
                        <div className={SS.SLOT_HEAD_RIGHT}>
                          <span className={rolePillCls}>
                            {slot.isLinkSlot ? (
                              <Link2 className={PS.ICON_3} />
                            ) : postCategory === "POST" ? (
                              <FileText className={PS.ICON_3} />
                            ) : (
                              <Flame className={PS.ICON_3} />
                            )}
                            <span>{rolePillLabel}</span>
                          </span>
                          {openableSlotLinkUrl && (
                            <Button
                              variant={FB_VIA_UI.UNSTYLED}
                              type={FB_VIA_UI.TYPE_BUTTON}
                              title={t.openWebLinkTitle}
                              aria-label={t.openWebLinkTitle}
                              onClick={() => window.open(openableSlotLinkUrl, FB_VIA_UI.TARGET_BLANK, FB_VIA_UI.REL_NOOPENER)}
                              className={PS.INLINE_ROW_ICON_BTN}>
                              <ArrowUpRight className={PS.ICON_3_5} />
                            </Button>
                          )}
                          <Button
                            variant={FB_VIA_UI.UNSTYLED}
                            type={FB_VIA_UI.TYPE_BUTTON}
                            title={t.copySlotPlanBtn}
                            aria-label={t.copySlotPlanBtn}
                            onClick={() => void copyText(slotMarkdown, slotCardCopyKey, t.copied)}
                            className={PS.INLINE_ROW_ICON_BTN}>
                            {copiedKey === slotCardCopyKey ? <CheckCircle2 className={PS.ICON_3_5_COPIED} /> : <Copy className={PS.ICON_3_5} />}
                          </Button>
                        </div>
                      </div>

                      <h4 className={SS.PLAN_TITLE} title={slotTitle}>
                        {slotTitle}
                      </h4>
                    </div>

                    <div className={SS.PLAN_STEPS}>
                      {(slot.topicAndHookAngle || slot.whyOrderAndTiming) && (
                        <div className={slot.isLinkSlot ? SS.SLOT_ANGLE_STRIP_LINK : SS.SLOT_ANGLE_STRIP}>
                          {slot.engagementFormat && <strong className="text-[var(--studio-accent)]">{slot.engagementFormat}</strong>}
                          {slot.newsSource && /^https:\/\//i.test(slot.newsSource.url) && <div className="mb-2 text-xs">
                            <a href={slot.newsSource.url} target="_blank" rel="noopener noreferrer" className="underline">{slot.newsSource.title} ↗</a>
                            <p>{sourceLine(slot.newsSource, Date.parse(aiPlan.generatedAt), isEn)}</p>
                          </div>}
                          {slot.topicAndHookAngle && <p className={SS.SLOT_TOPIC_TEXT}>{slot.topicAndHookAngle}</p>}
                          {slot.whyOrderAndTiming && <p className={SS.SLOT_WHY_SUB}>{slot.whyOrderAndTiming}</p>}
                        </div>
                      )}

                      <div className={SS.PLAN_STEP_BOX}>
                        <div className={SS.PLAN_STEP_HEAD}>
                          <span className={SS.PLAN_STEP_HEAD_LEFT}>
                            <ImageIcon className={PS.ICON_3_5_CYAN} />
                            <span>{t.strategyStepImage}</span>
                          </span>
                          <span className={imgBadge.cls}>{imgBadge.label}</span>
                        </div>
                        {isLayout(slot.layoutId) ? (() => {
                          const brief = layoutBrief(slot.layoutId, slot.photoCountSuggestion, currentLang);
                          const isRanked = Boolean(slot.layoutReason && !slot.layoutReason.startsWith("Thử nghiệm"));
                          return (
                            <div className="space-y-2.5 pt-1">
                              <div className="flex items-stretch gap-3.5 !rounded-[10px] border border-[var(--studio-border)] bg-[var(--studio-surface)] p-2.5">
                                <LayoutPreview id={slot.layoutId} count={slot.photoCountSuggestion} lang={currentLang} />
                                <div className="flex min-w-0 flex-1 flex-col justify-between gap-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="inline-flex h-[22px] items-center !rounded-[5px] border border-[var(--studio-border)] bg-[var(--studio-accent-soft)] px-1.5 text-[11px] font-extrabold leading-none text-[var(--studio-accent)]">
                                      {slot.layoutId}
                                    </span>
                                    <span className="text-xs font-extrabold leading-none text-[var(--studio-text)]">
                                      {brief.name}
                                    </span>
                                    {slot.layoutReason && (
                                      <span
                                        title={localizeSavedPlanRuleText(slot.layoutReason, isEn)}
                                        className="ml-auto inline-flex h-[22px] items-center !rounded-[5px] bg-[var(--studio-surface-raised)] px-2 text-[10px] font-semibold leading-none text-[var(--studio-text-muted)]"
                                      >
                                        {isRanked ? (isEn ? "★ High performer" : "★ Hiệu quả cao") : (isEn ? "Rotating" : "Luân phiên")}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] font-semibold leading-snug text-[var(--studio-text-secondary)]">
                                    {slot.layoutId === "L10"
                                      ? isEn
                                        ? `${brief.sources} source photos · ${brief.sources} separate files`
                                        : `${brief.sources} ảnh nguồn · ${brief.sources} tệp rời`
                                      : isEn
                                        ? `${brief.sources} source photo${brief.sources > 1 ? "s" : ""} · 1 file · 4:5 (1080×1350)`
                                        : `${brief.sources} ảnh nguồn · 1 tệp · 4:5 (1080×1350)`}
                                  </p>
                                  <p className="border-t border-[var(--studio-border)]/60 pt-1.5 text-[11px] leading-snug text-[var(--studio-text-muted)]">
                                    {brief.instruction}
                                  </p>
                                </div>
                              </div>
                              {slot.photoSubject && (
                                <p className="border-l-2 border-[var(--studio-accent)] pl-2.5 text-xs leading-relaxed text-[var(--studio-text)]">
                                  {slot.photoSubject}
                                </p>
                              )}
                            </div>
                          );
                        })() : <p className={SS.PLAN_STEP_BODY}>{slot.visualDirection}</p>}
                      </div>

                      <div className={SS.PLAN_STEP_BOX}>
                        <div className={SS.PLAN_STEP_HEAD}>
                          <span className={SS.PLAN_STEP_HEAD_LEFT}>
                            <FileText className={PS.ICON_3_5_AMBER} />
                            <span>{t.strategyStepCaption}</span>
                          </span>
                          {captionForPage && (
                            <Button
                              variant={FB_VIA_UI.UNSTYLED}
                              type={FB_VIA_UI.TYPE_BUTTON}
                              title={t.aiStepSampleCaption}
                              aria-label={t.aiStepSampleCaption}
                              onClick={() => void copyText(captionForPage, slotCapCopyKey, t.copied)}
                              className={PS.INLINE_ROW_ICON_BTN}>
                              {copiedKey === slotCapCopyKey ? <CheckCircle2 className={PS.ICON_3_5_COPIED} /> : <Copy className={PS.ICON_3_5} />}
                            </Button>
                          )}
                        </div>
                        {slot.captionDirection && <p className={SS.SLOT_RULE_HINT}>{localizeSavedPlanRuleText(slot.captionDirection, isEn)}</p>}
                        {slot.curiosityGapHook && (
                          <div className={SS.SLOT_CURIOSITY_BOX}>
                            <span className={SS.SLOT_CURIOSITY_LABEL}>{t.aiCuriosityGapLabel}</span>
                            <span>{slot.curiosityGapHook}</span>
                          </div>
                        )}
                        {slot.debateClosingQuestion &&
                          !isDebateQuestionRedundantInCaption(slot.debateClosingQuestion, captionForPage) && (
                            <div className={SS.SLOT_DEBATE_BOX}>
                              <span className={SS.SLOT_DEBATE_LABEL}>{t.aiDebateQuestionLabel}</span>
                              <span>{slot.debateClosingQuestion}</span>
                            </div>
                          )}
                        {captionForPage && (
                          <div className={SS.SLOT_COPY_SURFACE}>
                            <p className={SS.SLOT_ENGLISH_COPY}>{captionForPage}</p>
                          </div>
                        )}
                      </div>

                      <div className={SS.PLAN_STEP_BOX}>
                        <div className={SS.PLAN_STEP_HEAD}>
                          <span className={SS.PLAN_STEP_HEAD_LEFT}>
                            <MessageCircle className={PS.ICON_3_5_EMERALD} />
                            <span>{slot.strategy ? localizeSavedPlanRuleText(slot.firstCommentDirection, isEn) : slot.isLinkSlot ? t.aiCommentTimelineTitle : t.strategyStepComment}</span>
                          </span>
                          {(!slot.isLinkSlot || slot.strategy) && slot.sampleFirstComment && (
                            <Button
                              variant={FB_VIA_UI.UNSTYLED}
                              type={FB_VIA_UI.TYPE_BUTTON}
                              title={t.copy}
                              aria-label={t.copy}
                              onClick={() => void copyText(slot.sampleFirstComment, slotCmtCopyKey, t.copied)}
                              className={PS.INLINE_ROW_ICON_BTN}>
                              {copiedKey === slotCmtCopyKey ? <CheckCircle2 className={PS.ICON_3_5_COPIED} /> : <Copy className={PS.ICON_3_5} />}
                            </Button>
                          )}
                        </div>
                        {slot.firstCommentDirection && <p className={SS.SLOT_RULE_HINT}>{localizeSavedPlanRuleText(slot.firstCommentDirection, isEn)}</p>}
                        {slot.isLinkSlot && resolvedLinkPair ? (
                          <div className={SS.SLOT_CMT_TIMELINE}>
                            <div className={SS.SLOT_CMT_STEP_SEED}>
                              <div className={SS.SLOT_CMT_STEP_HEAD}>
                                <span className={SS.SLOT_CMT_BADGE_SEED}>{t.aiCommentStep1SeedBadge}</span>
                                <Button
                                  variant={FB_VIA_UI.UNSTYLED}
                                  type={FB_VIA_UI.TYPE_BUTTON}
                                  title={t.aiCopyComment2Title}
                                  aria-label={t.aiCopyComment2Title}
                                  onClick={() => void copyText(resolvedLinkPair.minuteZeroSeedComment, slotCmt2CopyKey, t.copied)}
                                  className={PS.INLINE_ROW_ICON_BTN}>
                                  {copiedKey === slotCmt2CopyKey ? <CheckCircle2 className={PS.ICON_3_5_COPIED} /> : <Copy className={PS.ICON_3_5} />}
                                </Button>
                              </div>
                              <p className={SS.SLOT_SECOND_COMMENT_TEXT}>{resolvedLinkPair.minuteZeroSeedComment}</p>
                            </div>

                            <div className={SS.SLOT_CMT_STEP_LINK}>
                              <div className={SS.SLOT_CMT_STEP_HEAD}>
                                <span className={SS.SLOT_CMT_BADGE_LINK}>{t.aiCommentStep2LinkBadge}</span>
                                <span className={SS.SLOT_HEAD_RIGHT}>
                                  {openableSlotLinkUrl && (
                                    <Button
                                      variant={FB_VIA_UI.UNSTYLED}
                                      type={FB_VIA_UI.TYPE_BUTTON}
                                      title={t.openWebLinkTitle}
                                      aria-label={t.openWebLinkTitle}
                                      onClick={() => window.open(openableSlotLinkUrl, FB_VIA_UI.TARGET_BLANK, FB_VIA_UI.REL_NOOPENER)}
                                      className={PS.INLINE_ROW_ICON_BTN}>
                                      <ArrowUpRight className={PS.ICON_3_5} />
                                    </Button>
                                  )}
                                  <Button
                                    variant={FB_VIA_UI.UNSTYLED}
                                    type={FB_VIA_UI.TYPE_BUTTON}
                                    title={t.copy}
                                    aria-label={t.copy}
                                    onClick={() => void copyText(resolvedLinkPair.delayedLinkComment, slotCmtCopyKey, t.copied)}
                                    className={PS.INLINE_ROW_ICON_BTN}>
                                    {copiedKey === slotCmtCopyKey ? <CheckCircle2 className={PS.ICON_3_5_COPIED} /> : <Copy className={PS.ICON_3_5} />}
                                  </Button>
                                </span>
                              </div>
                              <p className={SS.PLAN_STEP_COMMENT}>{resolvedLinkPair.delayedLinkComment}</p>
                            </div>

                            <p className={SS.SLOT_CMT_AUTO_NOTE}>{t.aiCommentAutoScheduleHint}</p>
                          </div>
                        ) : (
                          slot.sampleFirstComment && (
                            <div className={SS.SLOT_COPY_SURFACE}>
                              <p className={SS.PLAN_STEP_COMMENT}>{slot.sampleFirstComment}</p>
                            </div>
                          )
                        )}
                      </div>

                      {slot.isLinkSlot && slot.blogTopicAndAngle && (
                        <div className={SS.PLAN_STEP_BOX}>
                          <div className={SS.PLAN_STEP_HEAD}>
                            <span className={SS.PLAN_STEP_HEAD_LEFT}>
                              <Link2 className={PS.ICON_3_5_CYAN} />
                              <span>{t.aiStepBlogAngle}</span>
                            </span>
                            <Button
                              variant={FB_VIA_UI.UNSTYLED}
                              type={FB_VIA_UI.TYPE_BUTTON}
                              title={t.copy}
                              aria-label={t.copy}
                              onClick={() => void copyText(fullBlogBriefText, slotBlogCopyKey, t.copied)}
                              className={PS.INLINE_ROW_ICON_BTN}>
                              {copiedKey === slotBlogCopyKey ? <CheckCircle2 className={PS.ICON_3_5_COPIED} /> : <Copy className={PS.ICON_3_5} />}
                            </Button>
                          </div>
                          {slot.webStyle && <p className={SS.SLOT_TOPIC_TEXT}>{slot.webStyle}</p>}
                          <p className={SS.PLAN_STEP_BODY}>{slot.blogTopicAndAngle}</p>
                          {slot.blogReadNextSuggestion && (
                            <div className={SS.SLOT_READ_NEXT_BOX}>
                              <span className={SS.SLOT_READ_NEXT_LABEL}>{t.aiReadNextLabel}</span>
                              <span>{slot.blogReadNextSuggestion}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : analyzingAiPlan ? (
          <div className={SS.AI_EMPTY_PANEL}>
            <div className={SS.AI_EMPTY_ICON_BOX}>
              <LoadingIcon className={S.ICON_6_SPIN_PURPLE} />
            </div>
            <h4 className={SS.AI_EMPTY_TITLE}>{t.aiAnalyzingFirstTitle}</h4>
            <p className={SS.AI_EMPTY_DESC}>{t.aiAnalyzingFirstDesc}</p>
          </div>
        ) : (
          <div className={SS.AI_EMPTY_PANEL}>
            <div className={SS.AI_EMPTY_ICON_BOX}>
              {analyzingAiPlan ? <LoadingIcon className={S.ICON_5} /> : <Sparkles className={S.ICON_5} />}
            </div>
            <div className={SS.HIJACK_HERO_BADGES}>
              <span className={SS.AI_UNANALYZED_BADGE}>
                <Clock className={PS.ICON_3_5_AMBER} />
                <span title={analysisError || undefined}>{analyzingAiPlan ? t.aiBarAnalyzingLive : analysisError ? errorLabel : t.aiUnanalyzedBadge}</span>
              </span>
              <span className={SS.HIJACK_ENGINE_BADGE} title={t.aiEngineChromeNeonHint}>
                <Sparkles className={PS.ICON_3} />
                <span>{t.aiEngineChromeNeonBadge}</span>
              </span>
            </div>
            <h4 className={SS.AI_EMPTY_TITLE}>
              {analyzingAiPlan ? t.aiAnalyzingFirstTitle : t.aiUnanalyzedTitle}
            </h4>
            <p className={SS.AI_EMPTY_DESC}>
              {analyzingAiPlan
                ? t.aiAnalyzingFirstDesc
                : report.trackedPostsCount > 0
                  ? FB_VIA_UI.withCountToken(t.aiUnanalyzedHasStatsDesc, report.trackedPostsCount)
                  : t.aiUnanalyzedNoStatsDesc}
            </p>
            <div className={SS.AI_EMPTY_STEPS_ROW}>
              <span>{t.aiUnanalyzedFlow1}</span>
              <ArrowRight className={PS.ICON_3_5_SLATE} />
              <span>{t.aiUnanalyzedFlow2}</span>
              <ArrowRight className={PS.ICON_3_5_SLATE} />
              <span>{t.aiUnanalyzedFlow3}</span>
            </div>
            <div className={SS.AI_EMPTY_ACTIONS}>
              <Button
                variant={FB_VIA_UI.UNSTYLED}
                type={FB_VIA_UI.TYPE_BUTTON}
                disabled={syncingAll || analyzingAiPlan}
                title={t.fetchAllMetricsTitle}
                onClick={() => {setShortcut(undefined);setScanModalOpen(true);}}
                className={PS.BTN}>
                <RefreshCw className={PS.ICON_3_5} />
                <span className={S.TRUNCATE}>
                  {report.linkedUrlPostsCount > 0
                    ? `${t.fetchAllMetricsBtn} (${report.linkedUrlPostsCount})`
                    : t.fetchAllMetricsBtn}
                </span>
              </Button>
              <Button
                variant={FB_VIA_UI.UNSTYLED}
                type={FB_VIA_UI.TYPE_BUTTON}
                disabled={syncingAll || analyzingAiPlan}
                title={t.aiAnalyzeTitle}
                onClick={() => void handleRunAiMarketingPlan()}
                className={SS.BTN_AI_ANALYZE_HERO}>
                {analyzingAiPlan ? <LoadingIcon className={PS.ICON_3_5_SPIN} /> : <Sparkles className={S.ICON_4} />}
                <span className={S.TRUNCATE}>
                  {analyzingAiPlan
                    ? t.aiAnalyzingBtn
                    : report.trackedPostsCount > 0
                      ? FB_VIA_UI.withCountToken(t.aiAnalyzeWithCountBtn, report.trackedPostsCount)
                      : t.aiAnalyzeBtn}
                </span>
              </Button>
            </div>
          </div>
        )
      )}

      {activeSubview === FB_STRATEGY_CONSTANTS.SUBVIEW_METRICS && (
        <>
          <div className={SS.HOWTO_STRIP}>
            <div className={SS.HOWTO_STEPS}>
              <span className={SS.HOWTO_STEP_CHIP}>
                <span className={SS.HOWTO_NUM}>1</span>
                <span>{t.strategyHowtoStep1}</span>
              </span>
              <ArrowRight className={PS.ICON_3_5_SLATE} />
              <span className={SS.HOWTO_STEP_CHIP}>
                <span className={SS.HOWTO_NUM}>2</span>
                <span>{t.strategyHowtoStep2}</span>
              </span>
              <ArrowRight className={PS.ICON_3_5_SLATE} />
              <span className={SS.HOWTO_STEP_CHIP}>
                <span className={SS.HOWTO_NUM}>3</span>
                <span>{t.strategyHowtoStep3}</span>
              </span>
            </div>
          </div>

          <div ref={scrollRef} className={SS.SCROLL}>
            {visibleSyncRows.length === 0 ? (
              <p className={PS.OLD_CLEANUP_EMPTY}>{t.noPostsOnDate}</p>
            ) : (
              <div className={SS.SYNC_LIST}>
                {visibleSyncRows.map((post) => {
                  const weapon = report.postWeaponsByFolder[post.folderName];
                  return (
                    <PostSyncCompactRow
                      key={post.id}
                      post={post}
                      weaponCode={weapon?.code}
                      weaponTag={weapon?.shortTag || t.mediaPhoto}
                      weaponName={weapon?.name || ""}
                      freshnessLabels={freshnessLabels}
                      nowMs={nowTick}
                      t={t}
                      onPostUpdated={handlePostUpdated}
                      onOpenHijackModal={(target) => setHijackModalPostId(target.id)}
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
                  <Flame className={S.ICON_4_PURPLE} />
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
            <div className={SS.FORMAT_LIST}>
              {visibleFormatRows.map((row, idx) => {
                const isTopPerformer = idx === 0 && row.trackedPosts >= 5 && row.avgReactions > 0;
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
                        <span className={SS.FORMAT_AVG_TAG}>{row.trackedPosts ? FB_VIA_UI.withCountToken(t.strategyWeaponAvgReact, row.avgReactions) : (isEn ? "Unmeasured" : "Chưa đo")}</span>
                      </div>
                    </div>
                    <div className={SS.FORMAT_BAR_TRACK}>
                      <div className={isTopPerformer ? SS.FORMAT_BAR_FILL_BEST : SS.FORMAT_BAR_FILL} style={{ width: `${barWidth}%` }} />
                    </div>
                    <p className={SS.FORMAT_HINT}>{row.benchmarkLabel}</p>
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
            <div className={SS.AUDIT_LIST}>
              {report.auditFindings.map((finding) => {
                const itemCls = finding.severity === "critical" ? SS.AUDIT_ITEM_CRITICAL : finding.severity === "warn" ? SS.AUDIT_ITEM_WARN : SS.AUDIT_ITEM_OK;
                const findingCopyKey = FB_VIA_UI.strategyCopyKey(page.folderName, `audit-${finding.id}`);
                const findingOpenUrl = finding.actionPostUrl ? resolveHttpUrl(finding.actionPostUrl) : "";
                const actionCode = finding.actionCodeLabel || "";
                return (
                  <div key={finding.id} className={itemCls}>
                    {finding.severity === "critical" ? (
                      <ShieldAlert className={PS.ICON_3_5_ROSE_SHRINK} />
                    ) : finding.severity === "warn" ? (
                      <AlertTriangle className={PS.ICON_3_5_AMBER} />
                    ) : (
                      <CheckCircle2 className={PS.ICON_3_5_EMERALD_SHRINK} />
                    )}
                    <div className={S.MIN_W_0_FLEX_1}>
                      <p className={S.CLEAR_TITLE_BASE}>{finding.title}</p>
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
                              <Sparkles className={PS.ICON_3_5} />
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
          <p className={S.DELETE_HINT}>{t.graphModalDesc}</p>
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
          <p className={S.DELETE_HINT}>{t.followersModalDesc}</p>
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
        maxWidth={FB_VIA_UI.MODAL_3XL}
        title={
          <div className={S.MODAL_TITLE_WRAP}>
            <div className={S.MODAL_TITLE_ICON}>
              <HelpCircle className={S.ICON_4} />
            </div>
            <div className={S.MIN_W_0_LEFT}>
              <div className={S.MODAL_TITLE_TEXT}>{isEn ? "5-STAGE LINK UNLOCK RULES" : "QUY TẮC 5 GIAI ĐOẠN MỞ LINK"}</div>
              <p className={S.MODAL_TITLE_SUB}>
                {isEn
                  ? `Current: Stage ${policy.stage}/5 (${stageNames[policy.stage - 1]}) · ${policy.proof} post(s) with 24h Reach & Clicks · ${policy.strong} post(s) ≥ 500 reactions (7d)`
                  : `Hiện tại: Giai đoạn ${policy.stage}/5 (${stageNames[policy.stage - 1]}) · ${policy.proof} bài có Reach & Click sau 24h · ${policy.strong} bài ≥ 500 cảm xúc (7 ngày)`}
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
                    <span className={SS.GUIDE_STEP_BADGE}>{isEn ? `Stage ${m.step} · ${m.ratio} Link` : `Mức ${m.step} · ${m.ratio} Link`}</span>
                    {m.done ? (
                      <span className={SS.GUIDE_STAGE_STATUS_DONE}>{isEn ? "Completed" : "Đã qua"}</span>
                    ) : m.active ? (
                      <span className={SS.GUIDE_STAGE_STATUS_NEXT}>{isEn ? "Current" : "Hiện tại"}</span>
                    ) : null}
                  </div>
                  <p className={SS.GUIDE_METRIC_HERO}>{m.phaseName}</p>
                  <p className={SS.GUIDE_MEANING_TEXT}>{m.desc}</p>
                </div>
              </div>
            ))}
          </div>
          <div className={SS.GUIDE_RULE_TILE}>
            <div className={SS.GUIDE_RULE_HEAD}>
              <ShieldAlert className={PS.ICON_3_5_AMBER} />
              <span>{isEn ? "Automatic Reach Guardrail" : "Cơ chế bảo vệ Reach tự động"}</span>
            </div>
            <p className={SS.GUIDE_RULE_DESC}>
              {isEn
                ? "Automatically steps back 1 stage if median Reach or Clicks/post drops by more than 25% week-over-week (when both weeks have ≥ 3 measured posts). The system only recommends safe Link ratios and never auto-publishes."
                : "Tự động lùi 1 mức khi trung vị Reach hoặc Click/bài giảm trên 25% so với tuần trước (khi hai tuần đủ mẫu ≥ 3 bài). Hệ thống chỉ đề xuất tỷ lệ Link an toàn, không tự động đăng bài."}
            </p>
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



      {optionsPage === currentKey && !analyzingAiPlan && (
        <FacebookAnalysisOptionsModal scope={scope} lastOptions={aiPlan?.analysisOptions} previous={aiPlan?.development} posts={posts} pageName={page.name} slots={report.nextDaySlots} en={isEn}
          onClose={()=>setOptionsPage("")} onStart={options=>{
            setOptionsPage("");
            void executeOrAttachAiMarketingPlan(true,undefined,options);
          }}/>
      )}
      <FacebookAiMarketingDiagnosisModal
        en={isEn}
        isOpen={aiDiagnosisModalOpen}
        aiPlan={aiPlan}
        funnelKpis={funnelKpis}
        topHijackCandidate={report.topHijackCandidate}
        freshness={aiFreshness}
        analyzing={analyzingAiPlan}
        cancelAction={cancelAction}
        syncingAll={syncingAll}
        copiedMain={copiedKey === strategyPromptCopyKey}
        copiedHijack={copiedKey === hijackCommentCopyKey}
        t={t}
        onReanalyze={() => void handleRunAiMarketingPlan()}
        onCopyFullPlan={() => void copyText(activePlanMarkdown, strategyPromptCopyKey, t.copyStrategyPromptToast)}
        onOpenHijackMatcher={() => {
          if (!report.topHijackCandidate) return;
          setAiDiagnosisModalOpen(false);
          setHijackModalPostId(report.topHijackCandidate.postId);
        }}
        onCopyHijackComment={() =>
          report.topHijackCandidate?.suggestedComment &&
          void copyText(report.topHijackCandidate.suggestedComment, hijackCommentCopyKey, t.copied)
        }
        onClose={() => setAiDiagnosisModalOpen(false)}
      />

      <FacebookPostLinkHijackModal
        key={activeHijackPost?.id ?? "closed"}
        post={activeHijackPost}
        page={page}
        allPosts={posts}
        weaponTag={
          (activeHijackPost && report.postWeaponsByFolder[activeHijackPost.folderName]?.shortTag) || t.mediaPhoto
        }
        freshnessLabels={freshnessLabels}
        nowMs={nowTick}
        copiedKey={copiedKey}
        currentLang={currentLang}
        t={t}
        onCopyText={copyText}
        onPostUpdated={handlePostUpdated}
        onOpenInWebTab={onOpenInWebTab}
        onClose={() => setHijackModalPostId(null)}
      />
    </div>
  );
}
