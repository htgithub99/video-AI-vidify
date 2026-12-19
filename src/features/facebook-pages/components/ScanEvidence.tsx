import { useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  Check,
  Clock,
  Eye,
  FileText,
  Link2,
  MessageCircle,
  MousePointerClick,
  RotateCcw,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import {
  FB_VIA_ROUTES as routes,
  FB_VIA_STYLES as S,
  FB_VIA_UI as UI,
} from "../../../constants/facebookVia.js";
import { cn } from "../../../lib/utils.js";
import { Button, StudioInput } from "../../../shared/ui/index.js";
import type { FacebookPost as Post } from "../../../types/facebookVia.js";
import { published } from "../lib/marketingAnalytics.js";
import { hour, linkTiming, quality } from "../lib/smartScan.js";
import { requestFacebookViaApi } from "../services/facebookViaApi.js";

const CARD_SHELL =
  "rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-4 space-y-3";
const KPI_TILE =
  "rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3.5 py-2.5 flex flex-col justify-between gap-1.5 min-w-0";
const KPI_LABEL =
  "inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--studio-text-secondary)] leading-none truncate";
const KPI_VALUE = "text-base sm:text-lg font-extrabold tabular-nums text-[var(--studio-text)] leading-none";
const BTN_40 = "!h-10 !min-h-[40px] !max-h-[40px]";

export function ScanQuality({
  posts,
  en,
  open,
}: {
  posts: Post[];
  en: boolean;
  open: (filter: "smart" | "missingUrl") => void;
}) {
  const q = quality(posts);
  const coveragePct = q.total > 0 ? Math.round((q.measured / q.total) * 100) : 0;

  const secondaryItems = [
    { key: "reach", icon: Eye, label: "Reach", value: q.reach },
    { key: "clicks", icon: MousePointerClick, label: "Click", value: q.clicks },
    { key: "captions", icon: FileText, label: "Caption", value: q.captions },
    { key: "comments", icon: MessageCircle, label: en ? "Feedback" : "Phản hồi mẫu", value: q.comments },
    { key: "timed", icon: Clock, label: en ? "Link time" : "Giờ gắn link", value: q.timed },
  ] as const;

  return (
    <section className={CARD_SHELL}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--studio-text)]">
            <Activity className="h-4 w-4 text-[var(--studio-accent)] shrink-0" aria-hidden="true" />
            <span>{en ? "Data quality · 30 days" : "Chất lượng dữ liệu · 30 ngày"}</span>
          </div>
          <div className="text-xs text-[var(--studio-text-muted)]">
            {q.paired < 5
              ? en
                ? `Need ≥ 5 posts measured at both 24h & 72h for trend comparison (currently ${q.paired}/5).`
                : `Cần tối thiểu 5 bài đo đủ cả 2 mốc 24h & 72h để kết luận xu hướng (hiện có ${q.paired}/5).`
              : en
                ? `${q.paired} posts have paired 24h & 72h checkpoints ready for trend analysis.`
                : `Đã có ${q.paired} bài đủ cả 2 mốc 24h & 72h để đối chiếu xu hướng.`}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant={UI.UNSTYLED}
            className={cn(
              S.BTN,
              BTN_40,
              q.missing > 0 && "!border-amber-500/45 !bg-amber-500/12 !text-amber-400",
            )}
            onClick={() => open("missingUrl")}>
            <Link2 className={S.ICON_3_5_SHRINK} aria-hidden="true" />
            <span>{`${en ? "Add URLs" : "Bổ sung URL"} (${q.missing})`}</span>
          </Button>
          <Button
            type="button"
            variant={UI.UNSTYLED}
            className={cn(S.BTN, BTN_40, q.smart > 0 && S.BTN_PRIMARY)}
            onClick={() => open("smart")}>
            <Sparkles className={S.ICON_3_5_SHRINK} aria-hidden="true" />
            <span>{`${en ? "Smart scan" : "Quét thông minh"} (${q.smart})`}</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <div className={KPI_TILE}>
          <div className="flex items-center justify-between gap-2">
            <span className={KPI_LABEL}>{en ? "Measured posts" : "Bài đã đo"}</span>
            <span
              className={cn(
                "text-xs font-extrabold tabular-nums",
                coveragePct >= 75 ? "text-emerald-500" : "text-[var(--studio-accent)]",
              )}>
              {`${coveragePct}%`}
            </span>
          </div>
          <div className={KPI_VALUE}>{`${q.measured} / ${q.total}`}</div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--studio-surface-raised)]">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                coveragePct >= 75 ? "bg-emerald-500" : "bg-[var(--studio-primary)]",
              )}
              style={{ width: `${Math.min(100, coveragePct)}%` }}
            />
          </div>
        </div>

        <div className={KPI_TILE}>
          <span className={KPI_LABEL}>{en ? "Missing FB URL" : "Thiếu URL FB"}</span>
          <div className={cn(KPI_VALUE, q.missing > 0 && "text-amber-500")}>{q.missing}</div>
          <div className="text-[11px] text-[var(--studio-text-muted)] truncate">
            {q.missing > 0
              ? en
                ? "Paste FB link to enable scan"
                : "Cần dán link FB để quét số"
              : en
                ? "All posts have FB URLs"
                : "100% bài đã gắn URL FB"}
          </div>
        </div>

        <div className={KPI_TILE}>
          <span className={KPI_LABEL}>{en ? "Unmeasured · Due" : "Chưa đo · Đến mốc"}</span>
          <div className="flex items-baseline gap-1.5">
            <span className={cn(KPI_VALUE, q.unscanned > 0 && "text-[var(--studio-accent)]")}>{q.unscanned}</span>
            <span className="text-xs font-bold text-[var(--studio-text-muted)]">·</span>
            <span className={cn("text-sm font-extrabold tabular-nums", q.due > 0 ? "text-cyan-500" : "text-[var(--studio-text-secondary)]")}>
              {`${q.due} ${en ? "due" : "mốc"}`}
            </span>
          </div>
          <div className="text-[11px] text-[var(--studio-text-muted)] truncate">
            {en ? "Checkpoints: 1h · 6h · 24h · 72h · 7d" : "Mốc đo: 1h · 6h · 24h · 72h · 7 ngày"}
          </div>
        </div>

        <div className={KPI_TILE}>
          <span className={KPI_LABEL}>{en ? "24h · 72h · Paired" : "Mốc 24h · 72h · Đủ cặp"}</span>
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className={KPI_VALUE}>{`${q.h24} / ${q.h72}`}</span>
            <span className="text-xs font-bold text-[var(--studio-text-muted)]">·</span>
            <span
              className={cn(
                "text-sm font-extrabold",
                q.paired >= 5 ? "text-emerald-500" : "text-[var(--studio-text-secondary)]",
              )}>
              {`${q.paired} ${en ? "paired" : "cặp"}`}
            </span>
          </div>
          <div className="text-[11px] text-[var(--studio-text-muted)] truncate">
            {en ? "Posts with 24h & 72h samples" : "Số bài có đủ mẫu 24h & 72h"}
          </div>
        </div>
      </div>

      <div className="box-border min-h-[40px] rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3.5 py-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
        <span className="font-bold text-[var(--studio-text-muted)]">
          {en ? "Posts with signal:" : "Số bài có dữ liệu:"}
        </span>
        {secondaryItems.map(({ key, icon: Icon, label, value }) => (
          <span key={key} className="inline-flex items-center gap-1.5 text-[var(--studio-text-secondary)]">
            <Icon className="h-3.5 w-3.5 text-[var(--studio-text-muted)] shrink-0" aria-hidden="true" />
            <span>{label}</span>
            <b className="font-extrabold tabular-nums text-[var(--studio-text)]">{value}</b>
          </span>
        ))}
      </div>
    </section>
  );
}

export const vnInput = (ms: number) => new Date(ms + 7 * hour).toISOString().slice(0, 16);

export function LinkTime({
  post,
  en,
  onUpdate,
  disabled,
}: {
  post: Post;
  en: boolean;
  onUpdate: (p: Post) => void;
  disabled: boolean;
}) {
  const now = Date.now();
  const timing = linkTiming(post, now);
  const savedInputValue = timing ? vnInput(Date.parse(timing.at)) : "";
  const [value, setValue] = useState(savedInputValue);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setValue(savedInputValue);
    setError("");
  }, [post.id, savedInputValue]);

  async function persistLinkTime(nextValue: string) {
    const at = Date.parse(nextValue + ":00+07:00");
    const start = published(post);
    if (nextValue && !(at <= Date.now() && at + 59999 >= start)) {
      setError(
        en
          ? "Link time must be between publish time and now."
          : "Giờ gắn link phải nằm từ thời điểm đăng bài đến hiện tại.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const web = {
        ...post.metrics.web,
        linkedAt: nextValue ? new Date(Math.max(start, at)).toISOString() : "",
        delay: undefined,
      };
      onUpdate(await requestFacebookViaApi<Post>(routes.postItem(post.viaId, post.id), routes.METHOD_PUT, { web }));
    } catch {
      setError(en ? "Could not save link time." : "Không thể lưu giờ gắn link.");
    } finally {
      setBusy(false);
    }
  }

  const isDirty = value !== savedInputValue;

  return (
    <div className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] p-2.5 space-y-2 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex h-10 min-h-[40px] max-h-[40px] items-center gap-1.5 px-1 font-extrabold text-[var(--studio-text)] shrink-0">
          <Clock className="h-3.5 w-3.5 text-cyan-500 shrink-0" aria-hidden="true" />
          <span>{en ? "Actual link time (VN)" : "Giờ đã gắn link (VN)"}</span>
          {timing && (
            <span className="ml-1 rounded-md border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--studio-accent)]">
              {timing.group}
            </span>
          )}
        </div>

        <StudioInput
          type="datetime-local"
          aria-label={en ? "Actual link time (VN)" : "Giờ đã gắn link (VN)"}
          disabled={busy || disabled}
          value={value}
          max={vnInput(now)}
          onChange={(e) => {
            setValue(e.target.value);
            if (error) setError("");
          }}
          className="!w-auto min-w-[205px] flex-1 sm:flex-none font-mono text-xs !h-10 !min-h-[40px] !max-h-[40px]"
        />

        <Button
          type="button"
          variant={UI.UNSTYLED}
          isLoading={busy}
          disabled={busy || disabled || !value || !isDirty}
          onClick={() => void persistLinkTime(value)}
          className={cn(S.BTN, BTN_40, Boolean(value && isDirty) && S.BTN_PRIMARY)}>
          <Check className={S.ICON_3_5_SHRINK} aria-hidden="true" />
          <span>{en ? "Save time" : "Lưu giờ"}</span>
        </Button>

        {(Boolean(timing) || Boolean(value)) && (
          <Button
            type="button"
            variant={UI.UNSTYLED}
            disabled={busy || disabled}
            onClick={() => {
              if (!timing) {
                setValue("");
                setError("");
                return;
              }
              setValue("");
              void persistLinkTime("");
            }}
            className={cn(S.BTN, BTN_40)}>
            <RotateCcw className={S.ICON_3_5_SHRINK} aria-hidden="true" />
            <span>{en ? "Clear" : "Xóa giờ"}</span>
          </Button>
        )}

        {timing && (
          <div className="box-border inline-flex h-10 min-h-[40px] max-h-[40px] items-center gap-2.5 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-3 sm:ml-auto overflow-x-auto scrollbar-none">
            <span className="inline-flex items-center gap-1 text-[var(--studio-text-muted)] font-bold shrink-0">
              <TrendingUp className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
              <span>{en ? "After link:" : "Sau gắn link:"}</span>
            </span>
            {timing.after.map((x) => {
              const formatted = x.delta == null ? "—" : x.delta > 0 ? `+${x.delta}` : String(x.delta);
              return (
                <span key={x.h} className="inline-flex items-center gap-1 font-mono tabular-nums shrink-0">
                  <span className="text-[var(--studio-text-muted)]">{`+${x.h}h`}</span>
                  <b
                    className={cn(
                      "font-extrabold",
                      x.delta == null
                        ? "text-[var(--studio-text-muted)]"
                        : x.delta > 0
                          ? "text-emerald-500"
                          : x.delta < 0
                            ? "text-amber-500"
                            : "text-[var(--studio-text)]",
                    )}>
                    {formatted}
                  </b>
                </span>
              );
            })}
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-500">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
