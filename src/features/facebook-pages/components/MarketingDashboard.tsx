import { useEffect, useRef, useState, type FormEvent } from "react";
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
import { classifyFacebookPostWeapon } from "../lib/facebookPageStrategyEngine.js";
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
const PLACEMENT_OPTIONS = ["0-Link", "Trực tiếp", "Rút gọn", "Tên miền thương hiệu", "Chưa rõ"] as const;

type ChartMetricKey = "median" | "reach" | "clicks" | "sessions" | "revenue";

const CHART_METRIC_OPTIONS: ReadonlyArray<{ value: ChartMetricKey; label: string }> = [
  { value: "median", label: "Trung vị cảm xúc" },
  { value: "reach", label: "Trung vị Reach" },
  { value: "clicks", label: "Click link" },
  { value: "sessions", label: "Phiên GA4" },
  { value: "revenue", label: "Doanh thu USD" },
];

const WEB_NUMERIC_FIELDS: ReadonlyArray<{ key: keyof WebOutcome; label: string }> = [
  { key: "clicks", label: "Click link" },
  { key: "impressions", label: "Lượt hiển thị" },
  { key: "sessions", label: "Phiên GA4" },
  { key: "views", label: "Lượt xem trang" },
  { key: "revenue", label: "Doanh thu USD" },
  { key: "delay", label: "Trễ link (phút)" },
  { key: "goal", label: "Mục tiêu click" },
];

const DASHBOARD_TABS = [
  { label: "Tổng quan", icon: Layers },
  { label: "Tăng trưởng", icon: TrendingUp },
  { label: "Nội dung", icon: BarChart3 },
  { label: "Traffic & Doanh thu", icon: Globe2 },
  { label: "Nhật ký", icon: Clock },
] as const;

const fmt = (n?: number | null, suffix = ""): string =>
  n == null ? "—" : n.toLocaleString("vi-VN", { maximumFractionDigits: 2 }) + suffix;

const pct = (num: number, den: number): string => fmt(den ? (100 * num) / den : null, "%");

const resolveVnHour = (p: Post): number => new Date(published(p) + 7 * 3600000).getUTCHours();

const formatPostCode = (p: Post): string => `#${String(p.order).padStart(3, "0")}`;

function MetricsTable({ rows }: { rows: ReturnType<typeof segment> }) {
  const headers = ["Nhóm", "Đã đo", "TB ♥", "Trung vị ♥", "BL¹", "Share¹", "Reach¹", "Click", "CTR", "Phiên", "USD"];
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)]">
        <table className="w-full whitespace-nowrap text-right text-xs tabular-nums">
          <thead className="sticky top-0 z-10 bg-[var(--studio-surface-raised)]">
            <tr className="border-b border-[var(--studio-border)] text-[11px] font-extrabold uppercase tracking-wider text-[var(--studio-text-muted)]">
              {headers.map((header, idx) => (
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
                      Ít mẫu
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
      <p className="text-[11px] text-[var(--studio-text-muted)]">
        ¹ Trung vị trên các bài đã đo. Dấu — biểu thị chưa có số liệu; CTR tính trên các bài có đủ cả Click và Lượt hiển thị.
      </p>
    </div>
  );
}

function PostWebOutcomeEditor({ post, onUpdate }: { post: Post; onUpdate: (post: Post) => void }) {
  const [saving, setSaving] = useState(false);
  const currentWeb = post.metrics.web ?? {};

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const formData = new FormData(event.currentTarget);
    const web: WebOutcome = {};

    WEB_NUMERIC_FIELDS.forEach(({ key }) => {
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
      toast.success(`Đã lưu số liệu đối soát cho ${formatPostCode(post)}`);
    } catch {
      toast.error("Chưa lưu được số liệu. Kiểm tra kết nối và thử lại.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form key={`${post.id}:${JSON.stringify(currentWeb)}`} className={CARD_SURFACE} onSubmit={(e) => void handleSubmit(e)}>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--studio-border)]">
        <div className="min-w-0 flex-1">
          <h4 className="truncate text-xs font-extrabold text-[var(--studio-text)]">
            {`${formatPostCode(post)} · ${post.blogTitle || post.caption.slice(0, 100) || "Bài đăng Facebook"}`}
          </h4>
          <p className="text-[11px] text-[var(--studio-text-muted)]">
            Nhập số tích lũy thực tế từ GA4 / AdSense cho riêng bài này (ưu tiên hơn số quét tự động).
          </p>
        </div>
        <Button variant="primary" type="submit" isLoading={saving} disabled={saving}>
          <Check className="h-3.5 w-3.5" />
          <span>Lưu kết quả</span>
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {WEB_NUMERIC_FIELDS.map(({ key, label }) => (
          <label key={key} className="block space-y-1 text-xs">
            <span className="font-bold text-[var(--studio-text-secondary)]">{label}</span>
            <StudioInput
              type="number"
              min={0}
              step={key === "revenue" ? "any" : 1}
              name={key}
              defaultValue={currentWeb[key] as number | undefined}
              placeholder={key === "clicks" ? fmt(clicks(post)) : key === "impressions" ? fmt(impressions(post)) : "—"}
              className="w-full font-mono"
            />
          </label>
        ))}

        <label className="block space-y-1 text-xs">
          <span className="font-bold text-[var(--studio-text-secondary)]">Chiến lược</span>
          <StudioSelect name="strategy" defaultValue={currentWeb.strategy || ""} className="w-full">
            <option value="">Tự nhận diện</option>
            {strategies.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </StudioSelect>
        </label>

        <label className="block space-y-1 text-xs">
          <span className="font-bold text-[var(--studio-text-secondary)]">Loại Link đã đăng</span>
          <StudioSelect name="placement" defaultValue={currentWeb.placement || ""} className="w-full">
            <option value="">Tự nhận diện</option>
            {PLACEMENT_OPTIONS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </StudioSelect>
        </label>

        <label className="block space-y-1 text-xs">
          <span className="font-bold text-[var(--studio-text-secondary)]">Chủ đề / Nhân vật</span>
          <StudioInput name="subject" maxLength={120} defaultValue={currentWeb.subject ?? ""} placeholder="VD: Dolly Parton" className="w-full" />
        </label>

        <label className="block space-y-1 text-xs">
          <span className="font-bold text-[var(--studio-text-secondary)]">Mã UTM Content</span>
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
  onUpdate,
}: {
  page: FacebookPage;
  posts: Post[];
  plan: FacebookAiMarketingPlan | null;
  onUpdate: (post: Post) => void;
}) {
  const [comparison, setComparison] = useState<Array<{ name: string; posts: Post[] }>>([]);
  const [comparing, setComparing] = useState(false);
  const [metric, setMetric] = useState<ChartMetricKey>("median");
  const [tab, setTab] = useState(0);
  const [days, setDays] = useState<number>(30);
  const [selectedPostId, setSelectedPostId] = useState("");
  const [groupIdx, setGroupIdx] = useState(0);
  const contentScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    contentScrollRef.current?.scrollTo({ top: 0 });
  }, [tab, days, groupIdx, selectedPostId]);

  const now = Date.now();
  const policy = decision(posts, now);
  const list = period(posts, days, now).sort((x, y) => published(y) - published(x));
  const prevPeriodList = period(posts, days, now - days * day);
  const summary = stats(list);
  const activePost = list.find((p) => p.id === selectedPostId) ?? list[0] ?? null;
  const activePostHistory = activePost ? samples(activePost.metrics) : [];

  const segmentDimensions: ReadonlyArray<[string, (p: Post) => string]> = [
    ["Theo Chiến lược", style],
    ["Theo Chủ đề / Nhân vật", (p) => p.metrics.web?.subject || "Chưa gán"],
    ["Theo Định dạng bài", classifyFacebookPostWeapon],
    ["Theo Khung giờ VN", (p) => `${resolveVnHour(p)}h`],
    ["Theo Loại Link", linkType],
    [
      "Theo Độ dài Caption",
      (p) => {
        const wordCount = p.caption.trim().split(/\s+/).filter(Boolean).length;
        return wordCount <= 50 ? "≤ 50 từ" : wordCount < 200 ? "51–199 từ" : "≥ 200 từ";
      },
    ],
    ["Theo Nguồn ảnh", (p) => (p.isAiImage ? "Ảnh AI" : p.assets.length > 1 ? "Album nhiều ảnh" : "1 ảnh / Khác")],
    ["Theo Độ trễ thả Link", (p) => (p.metrics.web?.delay == null ? "Chưa đo" : `${p.metrics.web.delay} phút`)],
  ];

  const chartPoints =
    tab === 1 ? Array.from({ length: days }, (_, idx) => stats(period(list, 1, now - (days - idx - 1) * day))) : [];
  const chartMax = Math.max(1, ...chartPoints.map((pt) => pt[metric] ?? 0));
  const followerSnapshots = (page.followerHistory ?? []).filter((entry) => Date.parse(entry.at) > now - days * day);
  const undatedPostedCount = posts.filter((p) => p.status === "posted" && !Number.isFinite(published(p))).length;

  const kpiCards = [
    {
      label: "Độ phủ đo lường",
      value: `${summary.measured}/${summary.n}`,
      sub: `${pct(summary.measured, summary.n)} bài đã đo`,
      icon: Activity,
    },
    {
      label: "Trung vị cảm xúc",
      value: fmt(summary.median),
      sub: `Trung bình ${fmt(summary.mean)} / bài`,
      icon: Flame,
    },
    {
      label: "Tỷ trọng Top 2",
      value: fmt(summary.top2, "%"),
      sub: `${policy.strong} bài ≥ 500 ♥ (7 ngày)`,
      icon: TrendingUp,
    },
    {
      label: "Click Link",
      value: fmt(summary.clicks),
      sub: `CTR ${fmt(summary.ctr, "%")} (${summary.ctrN} bài)`,
      icon: MousePointerClick,
    },
    {
      label: "Phiên GA4",
      value: fmt(summary.sessions),
      sub: `${fmt(summary.views)} lượt xem trang`,
      icon: Eye,
    },
    {
      label: "Doanh thu USD",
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
      toast.error("Không tải đủ dữ liệu các Page cùng Via. Vui lòng thử lại.");
    } finally {
      setComparing(false);
    }
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col overflow-hidden gap-2">
      <div className="shrink-0 space-y-2 pb-2 border-b border-[var(--studio-border)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className={PS.FILTER_GROUP}>
            {DASHBOARD_TABS.map((item, idx) => {
              const active = tab === idx;
              const Icon = item.icon;
              return (
                <Button
                  key={item.label}
                  variant={FB_VIA_UI.UNSTYLED}
                  type={FB_VIA_UI.TYPE_BUTTON}
                  aria-pressed={active}
                  title={item.label}
                  onClick={() => setTab(idx)}
                  className={cn(PS.FILTER_SEG_BASE, active ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE)}>
                  <Icon className={PS.ICON_3_5} />
                  <span className={S.TRUNCATE}>{item.label}</span>
                </Button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            {tab === 1 && (
              <StudioSelect
                aria-label="Chỉ số biểu đồ"
                value={metric}
                onChange={(e) => setMetric(e.target.value as ChartMetricKey)}
                className="w-auto min-w-[165px]">
                {CHART_METRIC_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </StudioSelect>
            )}

            {tab === 2 && (
              <StudioSelect
                aria-label="Nhóm phân tích"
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

            <div className={PS.FILTER_GROUP} role="group" aria-label="Khoảng thời gian">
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
                    <span>{`${numDays} ngày`}</span>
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
              aria-label="Chọn bài đăng"
              value={activePost.id}
              onChange={(e) => setSelectedPostId(e.target.value)}
              className="min-w-[260px] flex-1">
              {list.map((p) => (
                <option key={p.id} value={p.id}>
                  {`${formatPostCode(p)} · ${linkType(p)} · ${(p.blogTitle || p.caption).replace(/\s+/g, " ").slice(0, 85)}`}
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
                {`Chưa có bài đã đăng nào trong ${days} ngày gần nhất`}
              </Badge>
            )}
            {undatedPostedCount > 0 && (
              <Badge size="row" tone="neutral">
                {`${undatedPostedCount} bài đã đăng thiếu mốc thời gian (chưa tính vào kỳ)`}
              </Badge>
            )}
          </div>
        )}
      </div>

      <div ref={contentScrollRef} className="custom-scrollbar flex-1 min-h-[280px] lg:min-h-0 overflow-y-auto overscroll-contain space-y-3 pr-1 pb-3">
        {tab === 0 && (
        <div className="space-y-3">
          <section className={CARD_SURFACE}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--studio-text)]">
                  {`Hiệu quả theo nhóm Link · ${days} ngày`}
                </h3>
                <p className="text-[11px] text-[var(--studio-text-muted)]">
                  Đối chiếu trực tiếp sức mạnh tương tác & chuyển đổi giữa nhóm bài 0-Link và bài gắn Link.
                </p>
              </div>
              <Button variant="outline" type="button" isLoading={comparing} disabled={comparing} onClick={() => void handleCompareViaPages()}>
                <Layers className="h-3.5 w-3.5 text-[var(--studio-accent)]" />
                <span>So sánh Page cùng Via</span>
              </Button>
            </div>

            <MetricsTable rows={segment(list, (p) => (isLink(p) ? "Có link" : linkType(p)))} />

            {comparison.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[var(--studio-border)]">
                <h4 className="text-xs font-extrabold text-[var(--studio-text)]">
                  {`Đối chiếu các Page cùng Via (${days} ngày)`}
                </h4>
                <MetricsTable rows={comparison.map((item) => ({ name: item.name, ...stats(period(item.posts, days, now)) }))} />
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <section className={CARD_SURFACE}>
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[var(--studio-accent)]">
                <Calendar className="h-4 w-4 shrink-0" />
                <span>Trọng tâm 7 ngày tới</span>
              </div>
              <p className="text-xs leading-relaxed text-[var(--studio-text-secondary)]">
                {plan?.weekly || "Thử nghiệm 2 góc tiếp cận trên cùng chủ đề thắng, giữ cố định khung giờ vàng và đo lại sau 24h & 72h."}
              </p>
            </section>

            <section className={CARD_SURFACE}>
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[var(--studio-accent)]">
                <Target className="h-4 w-4 shrink-0" />
                <span>Mục tiêu 30 ngày</span>
              </div>
              <p className="text-xs leading-relaxed text-[var(--studio-text-secondary)]">
                {plan?.monthly || "Chuẩn hóa đo lường Click/bài, phiên GA4 và RPM giữa các nhóm nội dung trước khi nâng tỷ lệ bài gắn Link."}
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
                {`Diễn biến theo ngày đăng (${days} ngày · cũ → mới)`}
              </h3>
              <span className="text-[11px] text-[var(--studio-text-muted)]">
                Mỗi cột tương ứng 24h; rê chuột vào cột để xem chi tiết ngày.
              </span>
            </div>

            <div className="flex h-36 items-end gap-1 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-3 pt-4 pb-2">
              {chartPoints.map((pt, idx) => {
                const val = pt[metric];
                const dateStr = new Date(now - (days - idx - 1) * day).toLocaleDateString("vi-VN");
                return (
                  <div
                    key={idx}
                    title={`${dateStr} · ${fmt(val)} · ${pt.measured} bài đã đo`}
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
                { name: `Kỳ này (${days} ngày)`, ...summary },
                { name: `Kỳ trước (${days} ngày)`, ...stats(prevPeriodList) },
              ]}
            />
          </section>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <section className={CARD_SURFACE}>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[var(--studio-text)]">
                  <Users className="h-4 w-4 text-[var(--studio-accent)]" />
                  <span>Tăng trưởng Người theo dõi</span>
                </span>
                <span className="font-mono text-xs font-extrabold text-[var(--studio-accent)]">
                  {`${fmt(page.followersCount || null)} follow`}
                </span>
              </div>
              <p className="text-xs text-[var(--studio-text-secondary)]">
                {`Chênh lệch lần quét gần nhất: ${fmt(page.followersDelta)} · Trong kỳ: ${
                  followerSnapshots.length > 1
                    ? fmt(followerSnapshots[followerSnapshots.length - 1].count - followerSnapshots[0].count)
                    : "Cần ≥ 2 lần quét trong kỳ"
                }`}
              </p>
              {followerSnapshots.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {followerSnapshots.map((snap) => (
                    <Badge key={snap.at} size="row" tone="neutral">
                      {`${new Date(snap.at).toLocaleDateString("vi-VN")} · ${fmt(snap.count)}`}
                    </Badge>
                  ))}
                </div>
              )}
            </section>

            <section className={CARD_SURFACE}>
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-[var(--studio-text)]">
                Trung vị cảm xúc theo tuổi bài (±20%)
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
                        {targetHours < 1 ? "15p" : `${targetHours}h`}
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
              {`Phân tích nội dung · ${segmentDimensions[groupIdx][0]}`}
            </h3>
            <span className="text-[11px] text-[var(--studio-text-muted)]">
              Nhóm dưới 5 bài đã đo mang tính thăm dò; có thể gán Chủ đề & Chiến lược ở tab Traffic & Doanh thu.
            </span>
          </div>
          <MetricsTable rows={segment(list, segmentDimensions[groupIdx][1])} />
        </section>
      )}

      {tab >= 3 && (
        <div className="space-y-3">
          {activePost ? (
            <>
              {tab === 3 ? (
                <>
                  <MarketingImport posts={posts} onUpdate={onUpdate} />
                  <PostWebOutcomeEditor key={activePost.id} post={activePost} onUpdate={onUpdate} />
                </>
              ) : (
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  <section className={CARD_SURFACE}>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--studio-text)]">
                      {`Lịch sử các lần quét · ${formatPostCode(activePost)}`}
                    </h3>
                    {!activePostHistory.length ? (
                      <p className="text-xs text-[var(--studio-text-muted)]">
                        Chưa có bản ghi lịch sử. Hệ thống tự lưu mốc mỗi khi bấm quét số liệu bài viết.
                      </p>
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
                                  {new Date(entry.at).toLocaleString("vi-VN")}
                                </span>
                                <span className="font-mono text-[var(--studio-text-secondary)]">
                                  {`${entry.reactions} ♥ · ${entry.comments} BL · ${entry.shares} Share · Reach ${fmt(entry.reach)} · ${fmt(velocity)} ♥/h`}
                                </span>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </section>

                  <section className={CARD_SURFACE}>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--studio-text)]">
                      Tiến độ theo mục tiêu Click đã gán
                    </h3>
                    {!list.some((p) => p.metrics.web?.goal != null) ? (
                      <p className="text-xs text-[var(--studio-text-muted)]">
                        Gán cột Mục tiêu click ở tab Traffic & Doanh thu để theo dõi kết quả từng bài thử nghiệm.
                      </p>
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
                                  {`${formatPostCode(p)} · ${style(p)}`}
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
                                    {currentClicks == null ? "Chờ đo" : passed ? "Đạt" : "Chưa đạt"}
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
              <p className="text-xs text-[var(--studio-text-muted)]">
                Chưa có bài đã đăng nào trong khoảng thời gian đang chọn để nhập số liệu đối soát.
              </p>
            </div>
          )}
        </div>
      )}
      </div>
    </div>
  );
}
