import { webTime } from "../lib/linkAccounting.js";
import { useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Link2,
  MessageCircle,
  MousePointerClick,
  RefreshCw,
  RotateCcw,
  TrendingUp,
  X,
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
  "rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3.5 py-2.5 space-y-2";
const STAT_PILL_40 =
  "box-border inline-flex h-10 min-h-[40px] max-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-3 text-xs font-bold text-[var(--studio-text-secondary)] whitespace-nowrap shrink-0";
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
    { key: "comments", icon: MessageCircle, label: en ? "Feedback" : "Phản hồi", value: q.comments },
    { key: "timed", icon: Clock, label: en ? "Link time" : "Giờ link", value: q.timed },
  ] as const;

  return (
    <section className={CARD_SHELL}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <div className={STAT_PILL_40}>
            <Activity className="h-3.5 w-3.5 text-[var(--studio-accent)] shrink-0" aria-hidden="true" />
            <span className="font-extrabold text-[var(--studio-text)]">
              {en ? "30d Data" : "Dữ liệu 30 ngày"}
            </span>
            <span
              className={cn(
                "font-mono font-extrabold tabular-nums",
                coveragePct >= 75 ? "text-emerald-500" : "text-[var(--studio-accent)]",
              )}>
              {`${q.measured}/${q.total} (${coveragePct}%)`}
            </span>
          </div>

          <span
            className={cn(STAT_PILL_40, q.missing > 0 && "border-amber-500/40 text-amber-500")}
            title={en ? "Published posts missing Facebook URL" : "Bài đã đăng thiếu link Facebook"}>
            <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{en ? "No URL" : "Thiếu URL"}</span>
            <b className="ml-0.5 font-mono font-extrabold tabular-nums text-[var(--studio-text)]">{q.missing}</b>
          </span>

          <span
            className={STAT_PILL_40}
            title={en ? "Checkpoints: 1h · 6h · 24h · 72h · 7d" : "Mốc đo: 1h · 6h · 24h · 72h · 7 ngày"}>
            <Clock className="h-3.5 w-3.5 text-cyan-500 shrink-0" aria-hidden="true" />
            <span>{en ? "Unmeasured" : "Chưa đo"}</span>
            <b className="ml-0.5 font-mono font-extrabold tabular-nums text-[var(--studio-text)]">{q.unscanned}</b>
            <span className="mx-0.5 text-[var(--studio-text-muted)]">·</span>
            <span>{en ? "Due" : "Đến mốc"}</span>
            <b className={cn("ml-0.5 font-mono font-extrabold tabular-nums", q.due > 0 ? "text-cyan-500" : "text-[var(--studio-text)]")}>
              {q.due}
            </b>
          </span>

          <span
            className={STAT_PILL_40}
            title={
              q.paired < 5
                ? en
                  ? `Need ≥ 5 posts with both 24h & 72h checkpoints (${q.paired}/5)`
                  : `Cần ≥ 5 bài đủ mốc 24h & 72h (${q.paired}/5)`
                : en
                  ? `${q.paired} posts have paired 24h & 72h samples`
                  : `${q.paired} bài đủ cặp mẫu 24h & 72h`
            }>
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
            <span>24h/72h</span>
            <b className="ml-0.5 font-mono font-extrabold tabular-nums text-[var(--studio-text)]">{`${q.h24}/${q.h72}`}</b>
            <span className="mx-0.5 text-[var(--studio-text-muted)]">·</span>
            <b className={cn("font-mono font-extrabold tabular-nums", q.paired >= 5 ? "text-emerald-500" : "text-[var(--studio-accent)]")}>
              {`${q.paired}/5 ${en ? "pairs" : "cặp"}`}
            </b>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0 ml-auto">
          <Button
            type="button"
            variant={UI.UNSTYLED}
            className={cn(
              S.BTN,
              BTN_40,
              q.missing > 0 && "!border-amber-500/45 !bg-amber-500/12 !text-amber-500",
            )}
            onClick={() => open("missingUrl")}>
            <Link2 className={S.ICON_3_5_SHRINK} aria-hidden="true" />
            <span>{`${en ? "Add URL" : "Bổ sung URL"} (${q.missing})`}</span>
          </Button>
          <Button
            type="button"
            variant={UI.UNSTYLED}
            className={cn(S.BTN, BTN_40, q.smart > 0 && S.BTN_PRIMARY)}
            onClick={() => open("smart")}>
            <RefreshCw className={S.ICON_3_5_SHRINK} aria-hidden="true" />
            <span>{`${en ? "Smart scan" : "Quét thông minh"} (${q.smart})`}</span>
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border-t border-[var(--studio-border)] pt-2 text-[11px]">
        <span className="font-bold text-[var(--studio-text-muted)]">
          {en ? "Signals:" : "Đã thu thập:"}
        </span>
        {secondaryItems.map(({ key, icon: Icon, label, value }) => (
          <span key={key} className="inline-flex items-center gap-1 text-[var(--studio-text-secondary)]">
            <Icon className="h-3 w-3 text-[var(--studio-text-muted)] shrink-0" aria-hidden="true" />
            <span>{label}</span>
            <b className="font-mono font-extrabold tabular-nums text-[var(--studio-text)]">{value}</b>
          </span>
        ))}
      </div>
    </section>
  );
}

export const vnInput = (ms: number) => new Date(ms + 7 * hour).toISOString().slice(0, 16);

const formatShortVnStamp = (vnIsoLocal: string): string => {
  const [datePart, timePart] = vnIsoLocal.split("T");
  if (!datePart || !timePart) return vnIsoLocal;
  const [, month, day] = datePart.split("-");
  return month && day ? `${timePart} · ${day}/${month}` : `${datePart} ${timePart}`;
};

export function LinkTimeTrigger({
  post,
  en,
  active = false,
  disabled = false,
  className,
  onToggle,
}: {
  post: Post;
  en: boolean;
  active?: boolean;
  disabled?: boolean;
  className?: string;
  onToggle: () => void;
}) {
  const now = Date.now();
  const timing = linkTiming(post, now);
  const estimate = webTime(post, now);
  const confirmedLocal = timing ? vnInput(Date.parse(timing.at)) : "";
  const estimateLocal = estimate ? vnInput(Date.parse(estimate.at)) : "";
  const baseLabel = en ? "Link time" : "Giờ gắn link";
  const statusText = timing
    ? en
      ? "Confirmed"
      : "Đã xác nhận"
    : estimate?.source === "published"
      ? en
        ? "Web time"
        : "Giờ đăng web"
      : estimate
        ? en
          ? "Upload mark"
          : "Giờ đánh dấu"
        : "";
  const predatesWarn = !timing && estimate && !estimate.usable ? (en ? " · Web < FB" : " · Web trước FB") : "";
  const shortTime = confirmedLocal
    ? formatShortVnStamp(confirmedLocal)
    : estimate?.usable && estimateLocal
      ? formatShortVnStamp(estimateLocal)
      : "";
  const summaryText = timing
    ? `${baseLabel} · ${shortTime} · ${statusText}`
    : estimate
      ? `${baseLabel}${shortTime ? ` · ${shortTime}` : ""} · ${statusText}${predatesWarn}`
      : baseLabel;
  const fullTooltip = timing
    ? `${en ? "Link time (VN)" : "Giờ gắn link (VN)"}: ${confirmedLocal.replace("T", " ")} (${statusText})`
    : estimate
      ? `${en ? "Link time (VN)" : "Giờ gắn link (VN)"}: ${estimateLocal.replace("T", " ")} (${statusText}${
          !estimate.usable ? (en ? " · Web predates Facebook" : " · Web đăng trước Facebook") : ""
        })`
      : en
        ? "Link time (VN) · Click to record"
        : "Giờ gắn link (VN) · Nhấn để ghi nhận";

  return (
    <Button
      type="button"
      variant={UI.UNSTYLED}
      disabled={disabled}
      aria-expanded={active}
      title={fullTooltip}
      onClick={onToggle}
      className={cn(
        "fb-action-btn btn-tag box-border !h-[26px] !min-h-[26px] !max-h-[26px] inline-flex items-center gap-1 rounded-lg border px-2 text-[10.5px] font-bold leading-none transition-colors cursor-pointer shrink-0",
        active
          ? "border-[var(--studio-accent)] bg-[var(--studio-accent-soft)] text-[var(--studio-accent)]"
          : timing
            ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-500 hover:bg-emerald-500/20"
            : estimate
              ? "border-amber-500/40 bg-amber-500/12 text-amber-500 hover:bg-amber-500/20"
              : "border-[var(--studio-border)] bg-[var(--studio-surface-raised)] text-[var(--studio-text-muted)] hover:border-[var(--studio-accent)] hover:text-[var(--studio-text)]",
        className,
      )}>
      {timing ? (
        <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
      ) : (
        <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
      )}
      <span className="min-w-0 truncate max-w-[260px]">{summaryText}</span>
    </Button>
  );
}

export function LinkTime({
  compact = false,
  post,
  en,
  onUpdate,
  onCancel,
  disabled,
}: {
  compact?: boolean;
  post: Post;
  en: boolean;
  onUpdate: (p: Post) => void;
  onCancel?: () => void;
  disabled: boolean;
}) {
  const now = Date.now();
  const timing = linkTiming(post, now);
  const estimate = webTime(post, now);
  const [expanded, setExpanded] = useState(false);
  const savedInputValue = timing
    ? vnInput(Date.parse(timing.at))
    : estimate?.usable
      ? vnInput(Date.parse(estimate.at))
      : "";
  const source = timing
    ? en
      ? "Confirmed"
      : "Đã xác nhận"
    : estimate?.source === "published"
      ? en
        ? "From web publication"
        : "Theo giờ đăng web"
      : estimate
        ? en
          ? "From upload status"
          : "Theo giờ đánh dấu đã đăng"
        : "";
  const label = en ? "Link time (VN)" : "Giờ gắn link (VN)";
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
      setExpanded(false);
      onCancel?.();
    } catch {
      setError(en ? "Could not save link time." : "Không thể lưu giờ gắn link.");
    } finally {
      setBusy(false);
    }
  }

  const isDirty = value !== savedInputValue || (!timing && Boolean(value));
  if (compact && !expanded && !onCancel) {
    return (
      <LinkTimeTrigger
        post={post}
        en={en}
        disabled={disabled || busy}
        onToggle={() => setExpanded(true)}
      />
    );
  }

  const showCancelBtn = compact || Boolean(onCancel);

  return (
    <div className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-2 space-y-1.5 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex h-10 min-h-[40px] max-h-[40px] items-center gap-1.5 px-1 font-extrabold text-[var(--studio-text)] shrink-0">
          <Clock className="h-3.5 w-3.5 text-cyan-500 shrink-0" aria-hidden="true" />
          <span>
            {label}
            {source && <span className="font-normal text-[var(--studio-text-secondary)]">{` · ${source}`}</span>}
          </span>
          {timing && (
            <span className="ml-1 rounded-md border border-[var(--studio-border)] bg-[var(--studio-surface)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--studio-accent)]">
              {en ? timing.group : timing.group.replace(/m$/, "p")}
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
          <span>{!timing && estimate?.usable ? (en ? "Confirm time" : "Xác nhận giờ") : en ? "Save time" : "Lưu giờ"}</span>
        </Button>

        {Boolean(timing) && (
          <Button
            type="button"
            variant={UI.UNSTYLED}
            disabled={busy || disabled}
            onClick={() => {
              setValue("");
              void persistLinkTime("");
            }}
            className={cn(S.BTN, BTN_40)}>
            <RotateCcw className={S.ICON_3_5_SHRINK} aria-hidden="true" />
            <span>{en ? "Clear" : "Xóa giờ"}</span>
          </Button>
        )}

        {showCancelBtn && (
          <Button
            type="button"
            variant={UI.UNSTYLED}
            className={cn(S.BTN, BTN_40)}
            disabled={busy}
            onClick={() => {
              setExpanded(false);
              setValue(savedInputValue);
              setError("");
              onCancel?.();
            }}>
            <X className={S.ICON_3_5_SHRINK} aria-hidden="true" />
            <span>{en ? "Cancel" : "Hủy"}</span>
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
