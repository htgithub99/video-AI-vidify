import { LinkTime, ScanQuality } from "./ScanEvidence.js";
import { hashtagKeys } from "../lib/marketingAnalytics.js";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { strategyScope, useStrategyPreference } from "../hooks/useStrategyPreference.js";
import {
  Activity,
  BarChart3,
  Calendar,
  Check,
  Clock,
  DollarSign,
  Eye,
  Flame,
  Globe2,
  Layers,
  MousePointerClick,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, StudioInput, StudioSelect } from "../../../shared/ui/index.js";
import { FB_POST_STYLES as PS, FB_VIA_ROUTES, FB_VIA_STYLES as S, FB_VIA_UI } from "../../../constants/facebookVia.js";
import { cn } from "../../../lib/utils.js";
import type {
  FacebookAiMarketingPlan,
  FacebookPage,
  FacebookPost as Post,
  WebOutcome,
} from "../../../types/facebookVia.js";
import { classifyFacebookPostWeapon, resolveWeaponDisplayMeta } from "../lib/facebookPageStrategyEngine.js";
import {
  clicks,
  day,
  decision,
  impressions,
  isLink,
  linkType,
  median,
  period,
  published,
  samples,
  segment,
  stats,
  strategies,
  style,
} from "../lib/marketingAnalytics.js";
import { requestFacebookViaApi } from "../services/facebookViaApi.js";
import { MarketingImport } from "./MarketingImport.js";

const CARD_SURFACE = "rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface)] p-3.5 space-y-3";
const SUB_SURFACE = "rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-3 py-1.5 space-y-0.5";
const PERIOD_OPTIONS = [7, 14, 30, 90] as const;
const AGE_BUCKETS_HOURS = [0.25, 1, 3, 6, 12, 24, 48, 72] as const;
const PLACEMENT_VALUES = ["0-Link", "Trực tiếp", "Rút gọn", "Tên miền thương hiệu", "Chưa rõ"] as const;

type ChartMetricKey = "median" | "reach" | "clicks" | "sessions" | "revenue";

const DASHBOARD_TEXTS = {
  vi: {
    locale: "vi-VN",
    tabs: ["Tổng quan", "Tăng trưởng", "Nội dung", "Traffic & Doanh thu", "Nhật ký"] as const,
    chartMetrics: [
      { value: "median" as ChartMetricKey, label: "Trung vị cảm xúc" },
      { value: "reach" as ChartMetricKey, label: "Trung vị Reach" },
      { value: "clicks" as ChartMetricKey, label: "Click link" },
      { value: "sessions" as ChartMetricKey, label: "Phiên GA4" },
      { value: "revenue" as ChartMetricKey, label: "Doanh thu USD" },
    ],
    webFields: [
      { key: "clicks" as keyof WebOutcome, label: "Click link" },
      { key: "impressions" as keyof WebOutcome, label: "Lượt hiển thị" },
      { key: "sessions" as keyof WebOutcome, label: "Phiên GA4" },
      { key: "views" as keyof WebOutcome, label: "Lượt xem trang" },
      { key: "revenue" as keyof WebOutcome, label: "Doanh thu USD" },
      { key: "delay" as keyof WebOutcome, label: "Trễ link (phút)" },
      { key: "goal" as keyof WebOutcome, label: "Mục tiêu click" },
    ],
    placementLabels: {
      "0-Link": "0-Link",
      "Trực tiếp": "Trực tiếp",
      "Rút gọn": "Rút gọn",
      "Tên miền thương hiệu": "Tên miền thương hiệu",
      "Chưa rõ": "Chưa rõ",
    } as Record<string, string>,
    tableHeaders: ["Nhóm", "Đã đo", "TB ♥", "Trung vị ♥", "BL¹", "Share¹", "Reach¹", "Click", "CTR", "Phiên", "USD"] as const,
    lowSample: "Ít mẫu",
    tableFootnote:
      "¹ Trung vị trên các bài đã đo. Dấu — biểu thị chưa có số liệu; CTR tính trên các bài có đủ cả Click và Lượt hiển thị.",
    savedPostToast: (code: string) => `Đã lưu số liệu đối soát cho ${code}`,
    savePostError: "Chưa lưu được số liệu. Kiểm tra kết nối và thử lại.",
    fbPostFallback: "Bài đăng Facebook",
    editorHint: "Nhập số tích lũy thực tế từ GA4 / AdSense cho riêng bài này (ưu tiên hơn số quét tự động).",
    saveResultBtn: "Lưu kết quả",
    strategyField: "Chiến lược",
    autoDetect: "Tự nhận diện",
    placementField: "Loại Link đã đăng",
    subjectField: "Chủ đề / Nhân vật",
    subjectPlaceholder: "VD: Dolly Parton",
    utmField: "Mã UTM Content",
    dimStrategy: "Theo Chiến lược",
    dimSubject: "Theo Chủ đề / Nhân vật",
    unassigned: "Chưa gán",
    dimFormat: "Theo Định dạng bài",
    dimHourVn: "Theo Khung giờ VN",
    dimLinkType: "Theo Loại Link",
    dimCaptionLen: "Theo Độ dài Caption",
    wordsShort: "≤ 50 từ",
    wordsMedium: "51–199 từ",
    wordsLong: "≥ 200 từ",
    dimImageOrigin: "Theo Nguồn ảnh",
    originAi: "Ảnh AI",
    originAlbum: "Album nhiều ảnh",
    originSingle: "1 ảnh / Khác",
    dimLinkDelay: "Theo Độ trễ thả Link",
    notMeasured: "Chưa đo",
    minutesSuffix: (m: number) => `${m} phút`,
    kpiCoverage: "Độ phủ đo lường",
    kpiCoverageSub: (pctStr: string) => `${pctStr} bài đã đo`,
    kpiMedianReact: "Trung vị cảm xúc",
    kpiMedianReactSub: (meanStr: string) => `Trung bình ${meanStr} / bài`,
    kpiTop2: "Tỷ trọng Top 2",
    kpiTop2Sub: (strong: number) => `${strong} bài ≥ 500 ♥ (7 ngày)`,
    kpiClicks: "Click Link",
    kpiClicksSub: (ctrStr: string, n: number) => `CTR ${ctrStr} (${n} bài)`,
    kpiSessions: "Phiên GA4",
    kpiSessionsSub: (viewsStr: string) => `${viewsStr} lượt xem trang`,
    kpiRevenue: "Doanh thu USD",
    compareError: "Không tải đủ dữ liệu các Page cùng Via. Vui lòng thử lại.",
    chartMetricAria: "Chỉ số biểu đồ",
    segmentGroupAria: "Nhóm phân tích",
    periodGroupAria: "Khoảng thời gian",
    periodDays: (d: number) => `${d} ngày`,
    postSelectAria: "Chọn bài đăng",
    noPostsInPeriod: (d: number) => `Chưa có bài đã đăng nào trong ${d} ngày gần nhất`,
    undatedPostsBadge: (n: number) => `${n} bài đã đăng thiếu mốc thời gian (chưa tính vào kỳ)`,
    linkGroupTitle: (d: number) => `Hiệu quả theo nhóm Link · ${d} ngày`,
    linkGroupSub: "Đối chiếu trực tiếp sức mạnh tương tác & chuyển đổi giữa nhóm bài 0-Link và bài gắn Link.",
    compareViaBtn: "So sánh Page cùng Via",
    withLinkLabel: "Có link",
    compareViaTitle: (d: number) => `Đối chiếu các Page cùng Via (${d} ngày)`,
    weeklyTitle: "Trọng tâm 7 ngày tới",
    weeklyFallback: "Thử nghiệm 2 góc tiếp cận trên cùng chủ đề thắng, giữ cố định khung giờ vàng và đo lại sau 24h & 72h.",
    monthlyTitle: "Mục tiêu 30 ngày",
    monthlyFallback: "Chuẩn hóa đo lường Click/bài, phiên GA4 và RPM giữa các nhóm nội dung trước khi nâng tỷ lệ bài gắn Link.",
    dailyTrendTitle: (d: number) => `Diễn biến theo ngày đăng (${d} ngày · cũ → mới)`,
    dailyTrendHint: "Mỗi cột tương ứng 24h; rê chuột vào cột để xem chi tiết ngày.",
    barTooltip: (dateStr: string, valStr: string, m: number) => `${dateStr} · ${valStr} · ${m} bài đã đo`,
    currentPeriodRow: (d: number) => `Kỳ này (${d} ngày)`,
    prevPeriodRow: (d: number) => `Kỳ trước (${d} ngày)`,
    followerGrowthTitle: "Tăng trưởng Người theo dõi",
    followersUnit: (v: string) => `${v} follow`,
    followerDeltaSummary: (lastDelta: string, periodDelta: string) =>
      `Chênh lệch lần quét gần nhất: ${lastDelta} · Trong kỳ: ${periodDelta}`,
    needTwoScans: "Cần ≥ 2 lần quét trong kỳ",
    ageMedianTitle: "Trung vị cảm xúc theo tuổi bài (±20%)",
    min15Label: "15p",
    contentAnalysisTitle: (dim: string) => `Phân tích nội dung · ${dim}`,
    contentAnalysisHint: "Nhóm dưới 5 bài đã đo mang tính thăm dò; có thể gán Chủ đề & Chiến lược ở tab Traffic & Doanh thu.",
    scanHistoryTitle: (code: string) => `Lịch sử các lần quét · ${code}`,
    scanHistoryEmpty: "Chưa có bản ghi lịch sử. Hệ thống tự lưu mốc mỗi khi bấm quét số liệu bài viết.",
    scanHistoryMetrics: (r: number, c: number, s: number, reachStr: string, velStr: string) =>
      `${r} ♥ · ${c} BL · ${s} Share · Reach ${reachStr} · ${velStr} ♥/h`,
    clickGoalTitle: "Tiến độ theo mục tiêu Click đã gán",
    clickGoalEmpty: "Gán cột Mục tiêu click ở tab Traffic & Doanh thu để theo dõi kết quả từng bài thử nghiệm.",
    goalPending: "Chờ đo",
    goalPassed: "Đạt",
    goalMissed: "Chưa đạt",
    noPostToReconcile: "Chưa có bài đã đăng nào trong khoảng thời gian đang chọn để nhập số liệu đối soát.",
  },
  en: {
    locale: "en-US",
    tabs: ["Overview", "Growth", "Content", "Traffic & Revenue", "History"] as const,
    chartMetrics: [
      { value: "median" as ChartMetricKey, label: "Median reactions" },
      { value: "reach" as ChartMetricKey, label: "Median Reach" },
      { value: "clicks" as ChartMetricKey, label: "Link clicks" },
      { value: "sessions" as ChartMetricKey, label: "GA4 sessions" },
      { value: "revenue" as ChartMetricKey, label: "Revenue (USD)" },
    ],
    webFields: [
      { key: "clicks" as keyof WebOutcome, label: "Link clicks" },
      { key: "impressions" as keyof WebOutcome, label: "Impressions" },
      { key: "sessions" as keyof WebOutcome, label: "GA4 sessions" },
      { key: "views" as keyof WebOutcome, label: "Page views" },
      { key: "revenue" as keyof WebOutcome, label: "Revenue (USD)" },
      { key: "delay" as keyof WebOutcome, label: "Link delay (min)" },
      { key: "goal" as keyof WebOutcome, label: "Click goal" },
    ],
    placementLabels: {
      "0-Link": "0-Link",
      "Trực tiếp": "Direct link",
      "Rút gọn": "Shortened URL",
      "Tên miền thương hiệu": "Branded domain",
      "Chưa rõ": "Unknown",
    } as Record<string, string>,
    tableHeaders: ["Segment", "Measured", "Avg ♥", "Median ♥", "Cmt¹", "Share¹", "Reach¹", "Clicks", "CTR", "Sessions", "USD"] as const,
    lowSample: "Low sample",
    tableFootnote:
      "¹ Median across measured posts. Dash (—) indicates missing data; CTR is computed across posts with both Clicks and Impressions.",
    savedPostToast: (code: string) => `Saved web reconciliation metrics for ${code}`,
    savePostError: "Could not save metrics. Check your connection and retry.",
    fbPostFallback: "Facebook Post",
    editorHint: "Enter cumulative GA4 / AdSense metrics for this post (overrides automated scan counts).",
    saveResultBtn: "Save metrics",
    strategyField: "Strategy",
    autoDetect: "Auto-detect",
    placementField: "Link placement",
    subjectField: "Topic / Subject",
    subjectPlaceholder: "E.g.: Dolly Parton",
    utmField: "UTM Content ID",
    dimStrategy: "By Strategy",
    dimSubject: "By Topic / Subject",
    unassigned: "Unassigned",
    dimFormat: "By Post Format",
    dimHourVn: "By Publish Hour (VN)",
    dimLinkType: "By Link Type",
    dimCaptionLen: "By Caption Length",
    wordsShort: "≤ 50 words",
    wordsMedium: "51–199 words",
    wordsLong: "≥ 200 words",
    dimImageOrigin: "By Image Source",
    originAi: "AI Image",
    originAlbum: "Multi-photo album",
    originSingle: "Single image / Other",
    dimLinkDelay: "By Link Drop Delay",
    notMeasured: "Unmeasured",
    minutesSuffix: (m: number) => `${m} min`,
    kpiCoverage: "Tracking coverage",
    kpiCoverageSub: (pctStr: string) => `${pctStr} posts measured`,
    kpiMedianReact: "Median reactions",
    kpiMedianReactSub: (meanStr: string) => `Average ${meanStr} / post`,
    kpiTop2: "Top 2 share",
    kpiTop2Sub: (strong: number) => `${strong} posts ≥ 500 ♥ (7d)`,
    kpiClicks: "Link Clicks",
    kpiClicksSub: (ctrStr: string, n: number) => `CTR ${ctrStr} (${n} posts)`,
    kpiSessions: "GA4 Sessions",
    kpiSessionsSub: (viewsStr: string) => `${viewsStr} page views`,
    kpiRevenue: "Revenue (USD)",
    compareError: "Could not load all Pages in this Via. Please try again.",
    chartMetricAria: "Chart metric",
    segmentGroupAria: "Segment dimension",
    periodGroupAria: "Time period",
    periodDays: (d: number) => `${d}d`,
    postSelectAria: "Select post",
    noPostsInPeriod: (d: number) => `No published posts in the last ${d} days`,
    undatedPostsBadge: (n: number) => `${n} published post${n === 1 ? "" : "s"} missing timestamp (excluded from window)`,
    linkGroupTitle: (d: number) => `Performance by Link Group · ${d} days`,
    linkGroupSub: "Direct engagement & conversion comparison between 0-Link posts and Link posts.",
    compareViaBtn: "Compare Via Pages",
    withLinkLabel: "With link",
    compareViaTitle: (d: number) => `Cross-Page Comparison in Via (${d} days)`,
    weeklyTitle: "Next 7-Day Focus",
    weeklyFallback: "Test 2 angles around winning subjects, lock peak publish hours, and re-measure at 24h & 72h.",
    monthlyTitle: "30-Day Objective",
    monthlyFallback: "Standardize Clicks/post, GA4 sessions, and RPM tracking across formats before raising Link ratio.",
    dailyTrendTitle: (d: number) => `Daily Performance Trend (${d} days · oldest → newest)`,
    dailyTrendHint: "Each bar represents 24h; hover a bar to inspect daily details.",
    barTooltip: (dateStr: string, valStr: string, m: number) => `${dateStr} · ${valStr} · ${m} measured posts`,
    currentPeriodRow: (d: number) => `Current (${d}d)`,
    prevPeriodRow: (d: number) => `Previous (${d}d)`,
    followerGrowthTitle: "Follower Growth",
    followersUnit: (v: string) => `${v} followers`,
    followerDeltaSummary: (lastDelta: string, periodDelta: string) =>
      `Last scan delta: ${lastDelta} · Window delta: ${periodDelta}`,
    needTwoScans: "Requires ≥ 2 scans in window",
    ageMedianTitle: "Median Reactions by Post Age (±20%)",
    min15Label: "15m",
    contentAnalysisTitle: (dim: string) => `Content Breakdown · ${dim}`,
    contentAnalysisHint: "Segments under 5 measured posts are exploratory; assign Topic & Strategy under Traffic & Revenue.",
    scanHistoryTitle: (code: string) => `Metric Scan History · ${code}`,
    scanHistoryEmpty: "No scan history yet. Snapshots are recorded automatically each time post metrics are scanned.",
    scanHistoryMetrics: (r: number, c: number, s: number, reachStr: string, velStr: string) =>
      `${r} ♥ · ${c} Cmt · ${s} Share · Reach ${reachStr} · ${velStr} ♥/h`,
    clickGoalTitle: "Assigned Click Goal Progress",
    clickGoalEmpty: "Assign a Click goal under Traffic & Revenue to track individual post experiments.",
    goalPending: "Pending",
    goalPassed: "Met",
    goalMissed: "Below goal",
    noPostToReconcile: "No published posts in the selected window to enter reconciliation metrics.",
  },
} as const;

const DASHBOARD_TAB_ICONS = [Layers, TrendingUp, BarChart3, Globe2, Clock] as const;

const resolveVnHour = (p: Post): number => new Date(published(p) + 7 * 3600000).getUTCHours();

const formatPostCode = (p: Post): string => `#${String(p.order).padStart(3, "0")}`;

function MetricsTable({
  rows,
  lang,
}: {
  rows: ReturnType<typeof segment>;
  lang: "vi" | "en";
}) {
  const tx = DASHBOARD_TEXTS[lang];
  const fmt = (n?: number | null, suffix = ""): string =>
    n == null ? "—" : n.toLocaleString(tx.locale, { maximumFractionDigits: 2 }) + suffix;

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)]">
        <table className="w-full whitespace-nowrap text-right text-xs tabular-nums">
          <thead className="sticky top-0 z-10 bg-[var(--studio-surface-raised)]">
            <tr className="border-b border-[var(--studio-border)] text-[11px] font-extrabold uppercase tracking-wider text-[var(--studio-text-muted)]">
              {tx.tableHeaders.map((header, idx) => (
                <th key={header} className={cn("px-3 py-2.5", idx === 0 && "text-left")}>
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--studio-border)]">
            {rows.map((row) => (
              <tr key={row.name} className="text-[var(--studio-text)]">
                <td className="px-3 py-2.5 text-left font-bold">{row.name}</td>
                <td className="px-3 py-2.5 font-mono">
                  <span>{`${row.measured}/${row.n}`}</span>
                  {row.measured < 5 && (
                    <span className="ml-1.5 rounded-md border border-amber-500/35 bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-bold text-amber-400">
                      {tx.lowSample}
                    </span>
                  )}
                </td>
                {[row.mean, row.median, row.comments, row.shares, row.reach, row.clicks, row.ctr, row.sessions, row.revenue].map(
                  (val, idx) => (
                    <td key={idx} className="px-3 py-2.5 font-mono text-[var(--studio-text-secondary)]">
                      {fmt(val, idx === 6 ? "%" : "")}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-[var(--studio-text-muted)]">{tx.tableFootnote}</p>
    </div>
  );
}

function PostWebOutcomeEditor({
  post,
  onUpdate,
  lang,
}: {
  post: Post;
  onUpdate: (post: Post) => void;
  lang: "vi" | "en";
}) {
  const tx = DASHBOARD_TEXTS[lang];
  const fmt = (n?: number | null, suffix = ""): string =>
    n == null ? "—" : n.toLocaleString(tx.locale, { maximumFractionDigits: 2 }) + suffix;
  const [saving, setSaving] = useState(false);
  const currentWeb = post.metrics.web ?? {};

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const formData = new FormData(event.currentTarget);
    const web: WebOutcome = currentWeb.linkedAt ? { linkedAt: currentWeb.linkedAt } : {};

    tx.webFields.forEach(({ key }) => {
      if (key === "delay" && currentWeb.linkedAt) return;
      const raw = String(formData.get(key) ?? "").trim();
      if (raw !== "") {
        (web as Record<string, number | string>)[key] = Number(raw);
      }
    });
    (["strategy", "placement", "campaign", "subject"] as const).forEach((key) => {
      web[key] = String(formData.get(key) ?? "").trim();
    });

    setSaving(true);
    try {
      const updated = await requestFacebookViaApi<Post>(
        FB_VIA_ROUTES.postItem(post.viaId, post.id),
        FB_VIA_ROUTES.METHOD_PUT,
        { web },
      );
      onUpdate(updated);
      toast.success(tx.savedPostToast(formatPostCode(post)));
    } catch {
      toast.error(tx.savePostError);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form key={`${post.id}:${JSON.stringify(currentWeb)}`} className={CARD_SURFACE} onSubmit={(e) => void handleSubmit(e)}>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--studio-border)]">
        <div className="min-w-0 flex-1">
          <h4 className="truncate text-xs font-extrabold text-[var(--studio-text)]">
            {`${formatPostCode(post)} · ${post.blogTitle || post.caption.slice(0, 100) || tx.fbPostFallback}`}
          </h4>
          <p className="text-[11px] text-[var(--studio-text-muted)]">{tx.editorHint}</p>
        </div>
        <Button variant="primary" type="submit" isLoading={saving} disabled={saving}>
          <Check className="h-3.5 w-3.5" />
          <span>{tx.saveResultBtn}</span>
        </Button>
      </div>

      <LinkTime key={post.id} post={post} en={lang === "en"} onUpdate={onUpdate} disabled={saving} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {tx.webFields.map(({ key, label }) => {
          const lockedByLinkTime = key === "delay" && Boolean(currentWeb.linkedAt);
          const autoDelayMinutes =
            lockedByLinkTime && currentWeb.linkedAt
              ? Math.max(0, Math.round((Date.parse(currentWeb.linkedAt) - published(post)) / 60000))
              : null;
          return (
            <label key={key} className="block space-y-1 text-xs">
              <span className="flex items-center justify-between gap-1 font-bold text-[var(--studio-text-secondary)]">
                <span>{label}</span>
                {lockedByLinkTime && (
                  <span className="text-[10px] font-semibold text-[var(--studio-accent)]">
                    {lang === "en" ? "From link time" : "Tự tính từ giờ gắn"}
                  </span>
                )}
              </span>
              <StudioInput
                type="number"
                min={0}
                step={key === "revenue" ? "any" : 1}
                readOnly={lockedByLinkTime}
                name={key}
                defaultValue={lockedByLinkTime ? undefined : (currentWeb[key] as number | undefined)}
                placeholder={
                  autoDelayMinutes != null
                    ? fmt(autoDelayMinutes)
                    : key === "clicks"
                      ? fmt(clicks(post))
                      : key === "impressions"
                        ? fmt(impressions(post))
                        : "—"
                }
                className={cn("w-full font-mono", lockedByLinkTime && "opacity-75 cursor-not-allowed")}
              />
            </label>
          );
        })}

        <label className="block space-y-1 text-xs">
          <span className="font-bold text-[var(--studio-text-secondary)]">{tx.strategyField}</span>
          <StudioSelect name="strategy" defaultValue={currentWeb.strategy || ""} className="w-full">
            <option value="">{tx.autoDetect}</option>
            {strategies.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </StudioSelect>
        </label>

        <label className="block space-y-1 text-xs">
          <span className="font-bold text-[var(--studio-text-secondary)]">{tx.placementField}</span>
          <StudioSelect name="placement" defaultValue={currentWeb.placement || ""} className="w-full">
            <option value="">{tx.autoDetect}</option>
            {PLACEMENT_VALUES.map((item) => (
              <option key={item} value={item}>
                {tx.placementLabels[item] || item}
              </option>
            ))}
          </StudioSelect>
        </label>

        <label className="block space-y-1 text-xs">
          <span className="font-bold text-[var(--studio-text-secondary)]">{tx.subjectField}</span>
          <StudioInput name="subject" maxLength={120} defaultValue={currentWeb.subject ?? ""} placeholder={tx.subjectPlaceholder} className="w-full" />
        </label>

        <label className="block space-y-1 text-xs">
          <span className="font-bold text-[var(--studio-text-secondary)]">{tx.utmField}</span>
          <StudioInput
            name="campaign"
            maxLength={120}
            defaultValue={currentWeb.campaign ?? ""}
            placeholder={`fb_${post.order}`}
            className="w-full font-mono"
          />
        </label>
      </div>
    </form>
  );
}

export function MarketingDashboard({
  page,
  posts,
  plan,
  openScan,
  onUpdate,
  lang = "vi",
}: {
  page: FacebookPage;
  posts: Post[];
  openScan?:(filter:"smart"|"missingUrl")=>void;
  plan: FacebookAiMarketingPlan | null;
  onUpdate: (post: Post) => void;
  lang?: "vi" | "en";
}) {
  const uiLang = lang === "en" ? "en" : "vi";
  const tx = DASHBOARD_TEXTS[uiLang];
  const fmt = (n?: number | null, suffix = ""): string =>
    n == null ? "—" : n.toLocaleString(tx.locale, { maximumFractionDigits: 2 }) + suffix;
  const pct = (num: number, den: number): string => fmt(den ? (100 * num) / den : null, "%");

  const [comparison, setComparison] = useState<Array<{ name: string; posts: Post[] }>>([]);
  const [comparing, setComparing] = useState(false);
  const scope = strategyScope(page.viaId, page.folderName);
  const [metric, setMetric] = useStrategyPreference<ChartMetricKey>(
    scope, "chartMetric", "median", v => tx.chartMetrics.some(option => option.value === v));
  const [tab, setTab] = useStrategyPreference<number>(
    scope, "dashboardTab", 0, v => tx.tabs.some((_,i) => i === v));
  const [days, setDays] = useStrategyPreference<number>(
    scope, "dashboardDays", 30, v => PERIOD_OPTIONS.some(days => days === v));
  const [selectedPostId, setSelectedPostId] = useStrategyPreference<string>(
    scope, "dashboardPost", "", v => typeof v === "string");
  const [groupIdx, setGroupIdx] = useStrategyPreference<number>(
    scope, "dashboardGroup", 0, v => Number.isInteger(v) && Number(v) >= 0 && Number(v) < 9);
  const contentScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    contentScrollRef.current?.scrollTo({ top: 0 });
  }, [tab, days, groupIdx, selectedPostId]);

  const now = Date.now();
  const policy = decision(posts, now, uiLang);
  const list = period(posts, days, now).sort((x, y) => published(y) - published(x));
  const prevPeriodList = period(posts, days, now - days * day);
  const summary = stats(list);
  const activePost = list.find((p) => p.id === selectedPostId) ?? list[0] ?? null;
  const activePostHistory = activePost ? samples(activePost.metrics) : [];

  const segmentDimensions: ReadonlyArray<[string, (p: Post) => string | string[]]> = [
    [tx.dimStrategy, (p) => style(p, uiLang)],
    [tx.dimSubject, (p) => p.metrics.web?.subject || tx.unassigned],
    [tx.dimFormat, (p) => resolveWeaponDisplayMeta(classifyFacebookPostWeapon(p), uiLang).shortTag],
    [tx.dimHourVn, (p) => `${resolveVnHour(p)}h`],
    [tx.dimLinkType, (p) => linkType(p, uiLang)],
    [
      tx.dimCaptionLen,
      (p) => {
        const wordCount = p.caption.trim().split(/\s+/).filter(Boolean).length;
        return wordCount <= 50 ? tx.wordsShort : wordCount < 200 ? tx.wordsMedium : tx.wordsLong;
      },
    ],
    [tx.dimImageOrigin, (p) => (p.isAiImage ? tx.originAi : p.assets.length > 1 ? tx.originAlbum : tx.originSingle)],
    [tx.dimLinkDelay, (p) => (p.metrics.web?.delay == null ? tx.notMeasured : tx.minutesSuffix(p.metrics.web.delay))],
    [uiLang === "vi" ? "Theo hashtag" : "By hashtag", (p) => hashtagKeys(p, uiLang)],
  ];

  const chartPoints =
    tab === 1 ? Array.from({ length: days }, (_, idx) => stats(period(list, 1, now - (days - idx - 1) * day))) : [];
  const chartMax = Math.max(1, ...chartPoints.map((pt) => pt[metric] ?? 0));
  const followerSnapshots = (page.followerHistory ?? []).filter((entry) => Date.parse(entry.at) > now - days * day);
  const undatedPostedCount = posts.filter((p) => p.status === "posted" && !Number.isFinite(published(p))).length;

  const kpiCards = [
    {
      label: tx.kpiCoverage,
      value: `${summary.measured}/${summary.n}`,
      sub: tx.kpiCoverageSub(pct(summary.measured, summary.n)),
      icon: Activity,
    },
    {
      label: tx.kpiMedianReact,
      value: fmt(summary.median),
      sub: tx.kpiMedianReactSub(fmt(summary.mean)),
      icon: Flame,
    },
    {
      label: tx.kpiTop2,
      value: fmt(summary.top2, "%"),
      sub: tx.kpiTop2Sub(policy.strong),
      icon: TrendingUp,
    },
    {
      label: tx.kpiClicks,
      value: fmt(summary.clicks),
      sub: tx.kpiClicksSub(fmt(summary.ctr, "%"), summary.ctrN),
      icon: MousePointerClick,
    },
    {
      label: tx.kpiSessions,
      value: fmt(summary.sessions),
      sub: tx.kpiSessionsSub(fmt(summary.views)),
      icon: Eye,
    },
    {
      label: tx.kpiRevenue,
      value: fmt(summary.revenue),
      sub: `RPM ${fmt(summary.rpm, " USD")}`,
      icon: DollarSign,
    },
  ] as const;

  const handleCompareViaPages = async () => {
    if (comparing) return;
    setComparing(true);
    try {
      const viaPages = await requestFacebookViaApi<FacebookPage[]>(FB_VIA_ROUTES.pages(page.viaId));
      const fetched = await Promise.all(
        viaPages.map(async (item) => ({
          name: item.name,
          posts:
            item.folderName === page.folderName
              ? posts
              : await requestFacebookViaApi<Post[]>(FB_VIA_ROUTES.posts(page.viaId, item.folderName)),
        })),
      );
      setComparison(fetched);
    } catch {
      toast.error(tx.compareError);
    } finally {
      setComparing(false);
    }
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col overflow-hidden gap-2">
      <div className="shrink-0 space-y-2 pb-2 border-b border-[var(--studio-border)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className={PS.FILTER_GROUP}>
            {tx.tabs.map((tabLabel, idx) => {
              const active = tab === idx;
              const Icon = DASHBOARD_TAB_ICONS[idx];
              return (
                <Button
                  key={tabLabel}
                  variant={FB_VIA_UI.UNSTYLED}
                  type={FB_VIA_UI.TYPE_BUTTON}
                  aria-pressed={active}
                  title={tabLabel}
                  onClick={() => setTab(idx)}
                  className={cn(PS.FILTER_SEG_BASE, active ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE)}>
                  <Icon className={PS.ICON_3_5} />
                  <span className={S.TRUNCATE}>{tabLabel}</span>
                </Button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            {tab === 1 && (
              <StudioSelect
                aria-label={tx.chartMetricAria}
                value={metric}
                onChange={(e) => setMetric(e.target.value as ChartMetricKey)}
                className="w-auto min-w-[165px]">
                {tx.chartMetrics.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </StudioSelect>
            )}

            {tab === 2 && (
              <StudioSelect
                aria-label={tx.segmentGroupAria}
                value={groupIdx}
                onChange={(e) => setGroupIdx(Number(e.target.value))}
                className="w-auto min-w-[190px]">
                {segmentDimensions.map(([label], idx) => (
                  <option key={label} value={idx}>
                    {label}
                  </option>
                ))}
              </StudioSelect>
            )}

            <div className={PS.FILTER_GROUP} role="group" aria-label={tx.periodGroupAria}>
              {PERIOD_OPTIONS.map((numDays) => {
                const active = days === numDays;
                return (
                  <Button
                    key={numDays}
                    variant={FB_VIA_UI.UNSTYLED}
                    type={FB_VIA_UI.TYPE_BUTTON}
                    aria-pressed={active}
                    onClick={() => setDays(numDays)}
                    className={cn(PS.FILTER_SEG_BASE, active ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE)}>
                    <span>{tx.periodDays(numDays)}</span>
                  </Button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
          {kpiCards.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label} className={SUB_SURFACE}>
                <div className="flex items-center justify-between gap-1.5 text-[11px] font-bold text-[var(--studio-text-muted)]">
                  <span className="truncate">{item.label}</span>
                  <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--studio-accent)]" />
                </div>
                <p className="truncate font-mono text-lg font-black text-[var(--studio-text)] leading-tight">{item.value}</p>
                <p className="truncate text-[11px] font-medium text-[var(--studio-text-secondary)]">{item.sub}</p>
              </div>
            );
          })}
        </div>

        {tab >= 3 && activePost && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StudioSelect
              aria-label={tx.postSelectAria}
              value={activePost.id}
              onChange={(e) => setSelectedPostId(e.target.value)}
              className="min-w-[260px] flex-1">
              {list.map((p) => (
                <option key={p.id} value={p.id}>
                  {`${formatPostCode(p)} · ${linkType(p, uiLang)} · ${(p.blogTitle || p.caption).replace(/\s+/g, " ").slice(0, 85)}`}
                </option>
              ))}
            </StudioSelect>

            {tab === 3 && (
              <div className="flex flex-wrap items-center gap-2">
                <Badge size="row" tone="accent">{`CTR ${fmt(summary.ctr, "%")}`}</Badge>
                <Badge size="row" tone="neutral">{`RPM ${fmt(summary.rpm, " USD")}`}</Badge>
              </div>
            )}
          </div>
        )}

        {(!list.length || undatedPostedCount > 0) && (
          <div className="flex flex-wrap items-center gap-2">
            {!list.length && (
              <Badge size="row" tone="warning">
                {tx.noPostsInPeriod(days)}
              </Badge>
            )}
            {undatedPostedCount > 0 && (
              <Badge size="row" tone="neutral">
                {tx.undatedPostsBadge(undatedPostedCount)}
              </Badge>
            )}
          </div>
        )}
      </div>

      <div ref={contentScrollRef} className="custom-scrollbar flex-1 min-h-[280px] lg:min-h-0 overflow-y-auto overscroll-contain space-y-3 pr-1 pb-3">
        {tab === 0 && openScan && <ScanQuality posts={posts} en={lang==="en"} open={openScan}/>}
        {tab === 0 && (
          <div className="space-y-3">
            <section className={CARD_SURFACE}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--studio-text)]">
                    {tx.linkGroupTitle(days)}
                  </h3>
                  <p className="text-[11px] text-[var(--studio-text-muted)]">{tx.linkGroupSub}</p>
                </div>
                <Button variant="outline" type="button" isLoading={comparing} disabled={comparing} onClick={() => void handleCompareViaPages()}>
                  <Layers className="h-3.5 w-3.5 text-[var(--studio-accent)]" />
                  <span>{tx.compareViaBtn}</span>
                </Button>
              </div>

              <MetricsTable rows={segment(list, (p) => (isLink(p) ? tx.withLinkLabel : linkType(p, uiLang)))} lang={uiLang} />

              {comparison.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[var(--studio-border)]">
                  <h4 className="text-xs font-extrabold text-[var(--studio-text)]">{tx.compareViaTitle(days)}</h4>
                  <MetricsTable rows={comparison.map((item) => ({ name: item.name, ...stats(period(item.posts, days, now)) }))} lang={uiLang} />
                </div>
              )}
            </section>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <section className={CARD_SURFACE}>
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[var(--studio-accent)]">
                  <Calendar className="h-4 w-4 shrink-0" />
                  <span>{tx.weeklyTitle}</span>
                </div>
                <p className="text-xs leading-relaxed text-[var(--studio-text-secondary)]">
                  {(uiLang === "vi" && plan?.weekly) || tx.weeklyFallback}
                </p>
              </section>

              <section className={CARD_SURFACE}>
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[var(--studio-accent)]">
                  <Target className="h-4 w-4 shrink-0" />
                  <span>{tx.monthlyTitle}</span>
                </div>
                <p className="text-xs leading-relaxed text-[var(--studio-text-secondary)]">
                  {(uiLang === "vi" && plan?.monthly) || tx.monthlyFallback}
                </p>
              </section>
            </div>
          </div>
        )}

        {tab === 1 && (
          <div className="space-y-3">
            <section className={CARD_SURFACE}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--studio-text)]">
                  {tx.dailyTrendTitle(days)}
                </h3>
                <span className="text-[11px] text-[var(--studio-text-muted)]">{tx.dailyTrendHint}</span>
              </div>

              <div className="flex h-36 items-end gap-1 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-3 pt-4 pb-2">
                {chartPoints.map((pt, idx) => {
                  const val = pt[metric];
                  const dateStr = new Date(now - (days - idx - 1) * day).toLocaleDateString(tx.locale);
                  return (
                    <div
                      key={idx}
                      title={tx.barTooltip(dateStr, fmt(val), pt.measured)}
                      className={cn(
                        "flex-1 rounded-t transition-opacity hover:opacity-80",
                        val == null ? "bg-[var(--studio-border)]" : "bg-[var(--studio-primary)]",
                      )}
                      style={{ height: val == null ? 4 : Math.max(6, Math.round((112 * val) / chartMax)) }}
                    />
                  );
                })}
              </div>

              <MetricsTable
                rows={[
                  { name: tx.currentPeriodRow(days), ...summary },
                  { name: tx.prevPeriodRow(days), ...stats(prevPeriodList) },
                ]}
                lang={uiLang}
              />
            </section>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <section className={CARD_SURFACE}>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[var(--studio-text)]">
                    <Users className="h-4 w-4 text-[var(--studio-accent)]" />
                    <span>{tx.followerGrowthTitle}</span>
                  </span>
                  <span className="font-mono text-xs font-extrabold text-[var(--studio-accent)]">
                    {tx.followersUnit(fmt(page.followersCount || null))}
                  </span>
                </div>
                <p className="text-xs text-[var(--studio-text-secondary)]">
                  {tx.followerDeltaSummary(
                    fmt(page.followersDelta),
                    followerSnapshots.length > 1
                      ? fmt(followerSnapshots[followerSnapshots.length - 1].count - followerSnapshots[0].count)
                      : tx.needTwoScans,
                  )}
                </p>
                {followerSnapshots.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {followerSnapshots.map((snap) => (
                      <Badge key={snap.at} size="row" tone="neutral">
                        {`${new Date(snap.at).toLocaleDateString(tx.locale)} · ${fmt(snap.count)}`}
                      </Badge>
                    ))}
                  </div>
                )}
              </section>

              <section className={CARD_SURFACE}>
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-[var(--studio-text)]">
                  {tx.ageMedianTitle}
                </h4>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {AGE_BUCKETS_HOURS.map((targetHours) => {
                    const bucketReactions = list.flatMap((postItem) => {
                      const pubMs = published(postItem);
                      const calcDist = (sample: (typeof activePostHistory)[number]) =>
                        Math.abs((Date.parse(sample.at) - pubMs) / 3600000 - targetHours);
                      const closest = samples(postItem.metrics)
                        .filter((x) => calcDist(x) <= targetHours * 0.2)
                        .sort((x, y) => calcDist(x) - calcDist(y))[0];
                      return closest ? [closest.reactions] : [];
                    });
                    return (
                      <div
                        key={targetHours}
                        className="box-border flex h-10 items-center justify-between rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-3 text-xs">
                        <span className="font-mono font-bold text-[var(--studio-text-muted)]">
                          {targetHours < 1 ? tx.min15Label : `${targetHours}h`}
                        </span>
                        <span className="font-mono font-extrabold text-[var(--studio-text)]">
                          {`${fmt(median(bucketReactions))} (${bucketReactions.length})`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          </div>
        )}

        {tab === 2 && (
          <section className={CARD_SURFACE}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--studio-text)]">
                {tx.contentAnalysisTitle(segmentDimensions[groupIdx][0])}
              </h3>
              <span className="text-[11px] text-[var(--studio-text-muted)]">{groupIdx === 8 ? (uiLang === "vi" ? "Một bài có thể thuộc nhiều nhóm. Dưới 5 bài đã đo chỉ để tham khảo. Chênh lệch không chứng minh tác động của hashtag." : "Posts may appear in multiple groups. Fewer than 5 measured posts is a small sample. Differences do not prove a hashtag effect.") : tx.contentAnalysisHint}</span>
            </div>
            <MetricsTable rows={segment(list, segmentDimensions[groupIdx][1])} lang={uiLang} />
          </section>
        )}

        {tab >= 3 && (
          <div className="space-y-3">
            {activePost ? (
              <>
                {tab === 3 ? (
                  <>
                    <MarketingImport posts={posts} onUpdate={onUpdate} lang={uiLang} />
                    <PostWebOutcomeEditor key={activePost.id} post={activePost} onUpdate={onUpdate} lang={uiLang} />
                  </>
                ) : (
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                    <section className={CARD_SURFACE}>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--studio-text)]">
                        {tx.scanHistoryTitle(formatPostCode(activePost))}
                      </h3>
                      {!activePostHistory.length ? (
                        <p className="text-xs text-[var(--studio-text-muted)]">{tx.scanHistoryEmpty}</p>
                      ) : (
                        <div className="space-y-1.5">
                          {activePostHistory
                            .slice()
                            .reverse()
                            .map((entry, idx) => {
                              const prevEntry = activePostHistory[activePostHistory.length - idx - 2];
                              const elapsedHours = prevEntry ? (Date.parse(entry.at) - Date.parse(prevEntry.at)) / 3600000 : 0;
                              const velocity = elapsedHours > 0 ? (entry.reactions - prevEntry.reactions) / elapsedHours : null;
                              return (
                                <div
                                  key={entry.at}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-3 py-2 text-xs">
                                  <span className="font-mono font-bold text-[var(--studio-text)]">
                                    {new Date(entry.at).toLocaleString(tx.locale)}
                                  </span>
                                  <span className="font-mono text-[var(--studio-text-secondary)]">
                                    {tx.scanHistoryMetrics(entry.reactions, entry.comments, entry.shares, fmt(entry.reach), fmt(velocity))}
                                  </span>
                                </div>
                              );
                            })}
                        </div>
                      )}
                    </section>

                    <section className={CARD_SURFACE}>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--studio-text)]">
                        {tx.clickGoalTitle}
                      </h3>
                      {!list.some((p) => p.metrics.web?.goal != null) ? (
                        <p className="text-xs text-[var(--studio-text-muted)]">{tx.clickGoalEmpty}</p>
                      ) : (
                        <div className="space-y-1.5">
                          {list
                            .filter((p) => p.metrics.web?.goal != null)
                            .map((p) => {
                              const currentClicks = clicks(p);
                              const goalClicks = p.metrics.web?.goal ?? 0;
                              const passed = currentClicks != null && currentClicks >= goalClicks;
                              return (
                                <div
                                  key={p.id}
                                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-3 py-2 text-xs">
                                  <span className="truncate font-semibold text-[var(--studio-text)]">
                                    {`${formatPostCode(p)} · ${style(p, uiLang)}`}
                                  </span>
                                  <div className="flex shrink-0 items-center gap-2 font-mono">
                                    <span className="text-[var(--studio-text-secondary)]">{`${fmt(currentClicks)}/${goalClicks} click`}</span>
                                    <span
                                      className={cn(
                                        "rounded-md border px-2 py-0.5 text-[10px] font-extrabold",
                                        currentClicks == null
                                          ? "border-[var(--studio-border)] text-[var(--studio-text-muted)]"
                                          : passed
                                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
                                            : "border-amber-500/40 bg-amber-500/15 text-amber-400",
                                      )}>
                                      {currentClicks == null ? tx.goalPending : passed ? tx.goalPassed : tx.goalMissed}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                        </div>
                      )}
                    </section>
                  </div>
                )}
              </>
            ) : (
              <div className={CARD_SURFACE}>
                <p className="text-xs text-[var(--studio-text-muted)]">{tx.noPostToReconcile}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
