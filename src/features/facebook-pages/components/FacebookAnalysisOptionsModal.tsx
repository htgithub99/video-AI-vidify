import { capacity, commitments } from "../lib/postingWindows.js";
import { linkBudget, budgetLabel } from "../lib/linkAccounting.js";
import { useState, useEffect, useRef } from "react";
import {
  AlertTriangle,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  Info,
  Layers,
  Link2,
  RefreshCw,
  Rocket,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "../../../components/ui/Button.js";
import { Modal } from "../../../components/ui/Modal.js";
import {
  FB_POST_STYLES as PS,
  FB_VIA_STYLES as S,
  FB_VIA_UI as UI,
} from "../../../constants/facebookVia.js";
import { cn } from "../../../lib/utils.js";
import type { FacebookPost, PageAnalysisOptions, PageDevelopment, PageGrowthMode } from "../../../types/facebookVia.js";
import { useStrategyPreference } from "../hooks/useStrategyPreference.js";
import { displayPlanDate, growthModes, parseAnalysisOptions, vnPlanDate } from "../lib/pageAnalysisOptions.js";
import { developmentLabel, developmentSchedule } from "../lib/pageDevelopment.js";

type Props = {
  scope: string;
  lastOptions?: PageAnalysisOptions;
  previous?: PageDevelopment;
  posts: readonly FacebookPost[];
  pageName: string;
  /** Detected Page topic; selects launch link days and daily volume. */
  topic?: string;
  en: boolean;
  onClose: () => void;
  onStart: (options: PageAnalysisOptions) => Promise<void>;
  onCopyAll?: (options: { targetDate: string; restartLaunch?: boolean }) => Promise<void>;
};

type ActiveInfoPopover = "mode" | "date" | null;

const GROWTH_MODE_KEYS = Object.keys(growthModes) as PageGrowthMode[];

const GROWTH_MODE_ICONS: Record<PageGrowthMode, LucideIcon> = {
  auto: SlidersHorizontal,
  launch: Rocket,
  recovery: RefreshCw,
  growth: TrendingUp,
  traffic: ExternalLink,
  steady: ShieldCheck,
  link_push: Link2,
};

const MODAL_MAX_WIDTH = "max-w-[708px]";
const SECTION_CARD =
  "relative rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-3.5 space-y-2.5";
const SECTION_HEAD = "flex flex-wrap items-center justify-between gap-2";
const SECTION_TITLE =
  "inline-flex items-center gap-1.5 text-[13px] font-extrabold text-[var(--studio-text)] leading-none";
const HEADER_BADGE =
  "rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--studio-text-secondary)]";
const MODE_TILE_BTN =
  "box-border !h-10 !min-h-[40px] !max-h-[40px] w-full px-2.5 justify-center !gap-1.5 !shadow-none !ring-0 !outline-none focus:!ring-0 focus:!outline-none focus-visible:!outline-none";
const CONTROL_BOX_40 =
  "box-border inline-flex h-10 min-h-[40px] max-h-[40px] items-center rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3.5 text-xs font-bold";
const INFO_POPOVER_CARD =
  "rounded-2xl border border-[var(--studio-accent)]/40 bg-[var(--studio-surface)] p-3.5 shadow-[0_16px_40px_rgba(0,0,0,0.55)] space-y-2.5";
const INFO_ICON_TINY_BTN =
  "btn-icon-tiny inline-flex !h-7 !w-7 !min-h-[28px] !max-h-[28px] !min-w-[28px] items-center justify-center rounded-lg text-[var(--studio-accent)] cursor-pointer shrink-0";

const shortDayMonth = (isoDate: string): string => {
  const parts = isoDate.split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : displayPlanDate(isoDate);
};

type DayPlanState = {
  offset: 0 | 1 | 2;
  date: string;
  booked: ReturnType<typeof commitments>;
  hasPosts: boolean;
  enoughTime: boolean;
};

const DAY_OFFSETS = [0, 1, 2] as const;
const DEFAULT_OFFSET_PRIORITY = [1, 2, 0] as const;

const buildDayPlanStates = (posts: readonly FacebookPost[], now: number): DayPlanState[] =>
  DAY_OFFSETS.map((offset) => {
    const date = vnPlanDate(now, offset);
    const dayBooked = commitments(posts, date);
    const hasPosts = dayBooked.count > 0;
    const dayEnoughTime = !hasPosts && capacity(date, now, dayBooked.busy) >= 2;
    return {
      offset,
      date,
      booked: dayBooked,
      hasPosts,
      enoughTime: dayEnoughTime,
    };
  });

const pickDefaultAvailableDate = (dayStates: readonly DayPlanState[], fallbackDate: string): string => {
  const byOffset = new Map(dayStates.map((item) => [item.offset, item]));
  const preferredWithCapacity = DEFAULT_OFFSET_PRIORITY
    .map((offset) => byOffset.get(offset))
    .find((item) => item && !item.hasPosts && item.enoughTime);
  if (preferredWithCapacity) {
    return preferredWithCapacity.date;
  }
  const preferredEmpty = DEFAULT_OFFSET_PRIORITY
    .map((offset) => byOffset.get(offset))
    .find((item) => item && !item.hasPosts);
  return preferredEmpty?.date ?? fallbackDate;
};

export function FacebookAnalysisOptionsModal({
  scope,
  lastOptions,
  previous,
  posts,
  pageName,
  topic,
  en,
  onClose,
  onStart,
  onCopyAll,
}: Props) {
  const [copying, setCopying] = useState(false);
  const [activeNote, setActiveNote] = useState<ActiveInfoPopover>(null);
  const [openedAt, refreshClock] = useState(Date.now);
  const activePopoverRef = useRef<HTMLDivElement | null>(null);
  const modeAnchorRef = useRef<HTMLDivElement | null>(null);
  const dateInfoBtnRef = useRef<HTMLDivElement | null>(null);
  const dismissedFromBackdropRef = useRef(false);

  useEffect(() => {
    const timer = window.setInterval(() => refreshClock(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!activeNote) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (activePopoverRef.current?.contains(target)) return;
      if (activeNote === "mode" && modeAnchorRef.current?.contains(target)) return;
      if (activeNote === "date" && dateInfoBtnRef.current?.contains(target)) return;
      const clickedInsideDialog =
        target instanceof Element && Boolean(target.closest('[role="dialog"] > div'));
      if (!clickedInsideDialog) {
        dismissedFromBackdropRef.current = true;
        window.setTimeout(() => {
          dismissedFromBackdropRef.current = false;
        }, 300);
      }
      setActiveNote(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setActiveNote(null);
      }
    };
    document.addEventListener("mousedown", handlePointerDown, true);
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [activeNote]);

  const tomorrow = vnPlanDate(openedAt, 1);

  const [saved, save] = useStrategyPreference(
    scope,
    "options",
    {
      offset: 1,
      targetDate: lastOptions?.targetDate ?? tomorrow,
      mode: lastOptions?.mode,
    },
    (value) => {
      if (!value || typeof value !== "object" || !("offset" in value) || ![0, 1, 2].includes(value.offset as number)) {
        return false;
      }
      parseAnalysisOptions({ mode: "mode" in value ? value.mode : undefined }, openedAt);
      return true;
    },
  );

  const [restart, setRestart] = useState(false);
  const dayStates = buildDayPlanStates(posts, openedAt);
  const dayStateByDate = new Map(dayStates.map((item) => [item.date, item]));
  const allDaysHavePosts = dayStates.every((item) => item.hasPosts);
  const defaultTargetDate = pickDefaultAvailableDate(dayStates, tomorrow);

  const [chosenDate, chooseDate] = useState(() => {
    const savedCandidate =
      saved.targetDate && dayStateByDate.has(saved.targetDate)
        ? saved.targetDate
        : vnPlanDate(openedAt, saved.offset);
    const candidateState = dayStateByDate.get(savedCandidate);
    return candidateState && !candidateState.hasPosts ? savedCandidate : defaultTargetDate;
  });

  const chosenHasPosts = Boolean(dayStateByDate.get(chosenDate)?.hasPosts);
  useEffect(() => {
    if (chosenHasPosts && !allDaysHavePosts && chosenDate !== defaultTargetDate) {
      chooseDate(defaultTargetDate);
    }
  }, [allDaysHavePosts, chosenDate, chosenHasPosts, defaultTargetDate]);

  const effectiveChosenDate =
    chosenHasPosts && !allDaysHavePosts ? defaultTargetDate : chosenDate;
  const expired = effectiveChosenDate < vnPlanDate(openedAt);
  const options: PageAnalysisOptions = {
    targetDate: effectiveChosenDate,
    mode: saved.mode ?? "auto",
    ...(saved.mode === "launch" && restart ? { restartLaunch: true } : {}),
  };

  const setOptions = (next: PageAnalysisOptions) => {
    const nextDate = next.targetDate ?? defaultTargetDate;
    chooseDate(nextDate);
    save({
      offset: DAY_OFFSETS.find((i) => vnPlanDate(openedAt, i) === nextDate) ?? 1,
      targetDate: nextDate,
      mode: next.mode ?? "auto",
    });
  };

  const choose = (vi: string, english: string) => (en ? english : vi);

  const schedule = developmentSchedule(posts, { ...options, topic }, previous, openedAt, en);
  const beforeStart = schedule.day != null && schedule.day < 1;
  const activeDay = options.targetDate ?? defaultTargetDate;
  const isDefaultState =
    options.mode === "auto" && (allDaysHavePosts || activeDay === defaultTargetDate) && !restart;
  const booked = dayStateByDate.get(activeDay)?.booked ?? commitments(posts, activeDay);
  const activeDayHasPosts = booked.count > 0;
  const budget = linkBudget(posts, activeDay, openedAt, options.mode ?? "auto", previous, undefined, restart, topic);
  const enoughTime = !activeDayHasPosts && capacity(activeDay, openedAt, booked.busy) >= 2;

  const dateLabels = en ? ["Today", "Tomorrow", "In 2 days"] : ["Hôm nay", "Ngày mai", "Ngày kia"];
  const ActiveModeIcon = GROWTH_MODE_ICONS[schedule.mode];
  const suggestedCadenceText = schedule.mix
    ? choose(
        `${schedule.mix.total} bài/ngày · ${schedule.mix.links} link`,
        `${schedule.mix.total} posts/day · ${schedule.mix.links} link`,
      )
    : choose("2–4 bài/ngày · Theo dữ liệu", "2–4 posts/day · Data-driven");

  return (
    <Modal
      isOpen
      onClose={() => {
        if (copying) return;
        if (dismissedFromBackdropRef.current) {
          dismissedFromBackdropRef.current = false;
          return;
        }
        if (activeNote) {
          setActiveNote(null);
          return;
        }
        onClose();
      }}
      maxWidth={MODAL_MAX_WIDTH}
      bodyClassName="!p-4 sm:!p-5"
      title={
        <div className={S.MODAL_TITLE_WRAP}>
          <div className={S.MODAL_TITLE_ICON}>
            <Copy className={S.ICON_4} />
          </div>
          <div className={S.MIN_W_0_LEFT}>
            <span className={S.MODAL_TITLE_TEXT}>{choose("Chép kế hoạch AI", "Copy AI planning prompt")}</span>
            <p className={S.MODAL_TITLE_SUB}>{pageName}</p>
          </div>
        </div>
      }
      footer={
        <>
          <Button
            type="button"
            variant={UI.UNSTYLED}
            disabled={isDefaultState || copying}
            title={choose("Khôi phục thiết lập mặc định", "Restore default settings")}
            className={cn(S.BTN, "mr-auto !h-10 !min-h-[40px] !max-h-[40px]")}
            onClick={() => {
              setRestart(false);
              setOptions({ targetDate: defaultTargetDate, mode: "auto" });
            }}>
            <RotateCcw className={S.ICON_3_5} aria-hidden="true" />
            <span>{choose("Mặc định", "Default")}</span>
          </Button>
          <Button
            type="button"
            variant={UI.UNSTYLED}
            className={cn(S.BTN, "!h-10 !min-h-[40px] !max-h-[40px]")}
            disabled={copying}
            onClick={onClose}>
            <X className={S.ICON_3_5} aria-hidden="true" />
            <span>{choose("Hủy", "Cancel")}</span>
          </Button>
          <Button
            type="button"
            variant={UI.UNSTYLED}
            title={choose(
              "Sao chép cùng lúc toàn bộ 7 chế độ phát triển Page (tách riêng từng chế độ)",
              "Copy all 7 Page growth modes at once (separated by mode)",
            )}
            className={cn(
              S.BTN,
              "!h-10 !min-h-[40px] !max-h-[40px] !border-[var(--studio-accent)]/45 !bg-[var(--studio-accent-soft)] !text-[var(--studio-accent)]",
            )}
            disabled={copying || expired || activeDayHasPosts || !enoughTime}
            onClick={async () => {
              setCopying(true);
              try {
                await onCopyAll?.({
                  targetDate: activeDay,
                  ...(restart ? { restartLaunch: true } : {}),
                });
              } finally {
                setCopying(false);
              }
            }}>
            <Layers className={S.ICON_3_5} aria-hidden="true" />
            <span>{choose("Chép toàn bộ kế hoạch", "Copy all plans")}</span>
          </Button>
          <Button
            type="button"
            variant={UI.UNSTYLED}
            className={cn(S.BTN, S.BTN_PRIMARY, "!h-10 !min-h-[40px] !max-h-[40px]")}
            disabled={copying || expired || activeDayHasPosts || !enoughTime || beforeStart}
            onClick={async () => {
              setCopying(true);
              try {
                await onStart(options);
              } finally {
                setCopying(false);
              }
            }}>
            <Copy className={S.ICON_3_5} aria-hidden="true" />
            <span>{choose("Chép kế hoạch", "Copy planning prompt")}</span>
          </Button>
        </>
      }>
      <fieldset className="m-0 min-w-0 border-0 p-0 space-y-2.5 text-sm text-[var(--studio-text)]">
        {/* 1. Page growth mode */}
        <section className={SECTION_CARD}>
          <div className={SECTION_HEAD}>
            <span className={SECTION_TITLE}>
              <SlidersHorizontal className={PS.ICON_3_5_AMBER} aria-hidden="true" />
              <span>{choose("Chế độ phát triển Page", "Page development")}</span>
            </span>
            <span className={HEADER_BADGE}>{suggestedCadenceText}</span>
          </div>

          <div
            role="group"
            aria-label={choose("Chế độ phát triển Page", "Page development")}
            className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {GROWTH_MODE_KEYS.map((mode) => {
              const selected = options.mode === mode;
              const ModeIcon = GROWTH_MODE_ICONS[mode];
              return (
                <Button
                  key={mode}
                  type="button"
                  variant={UI.UNSTYLED}
                  aria-pressed={selected}
                  className={cn(S.BTN, MODE_TILE_BTN, selected && S.BTN_ACTIVE)}
                  onClick={() => {
                    setRestart(false);
                    setOptions({ ...options, mode });
                  }}>
                  <ModeIcon className={S.ICON_3_5_SHRINK} aria-hidden="true" />
                  <span>{growthModes[mode][en ? 1 : 0]}</span>
                </Button>
              );
            })}
          </div>

          <div className="relative flex flex-wrap items-center gap-2">
            <div
              ref={modeAnchorRef}
              aria-live="polite"
              onClick={() => setActiveNote((prev) => (prev === "mode" ? null : "mode"))}
              className={cn(
                CONTROL_BOX_40,
                "flex-1 min-w-[200px] gap-2 pr-2 overflow-hidden cursor-pointer select-none",
                activeNote === "mode" && "!border-[var(--studio-accent)]/60",
                schedule.mode === "launch" && beforeStart && "!border-amber-500/45 !bg-amber-500/10 !text-amber-400",
              )}>
              <ActiveModeIcon
                className={cn(
                  S.ICON_3_5_SHRINK,
                  schedule.mode === "launch" && beforeStart ? "text-amber-400" : "text-[var(--studio-accent)]",
                )}
                aria-hidden="true"
              />
              <span className={S.TRUNCATE}>
                {schedule.mode === "launch" ? (
                  <>
                    {beforeStart
                      ? choose("Trước ngày bắt đầu chu kỳ", "Before cycle start")
                      : developmentLabel(schedule, en)}
                    {schedule.startDate ? ` · ${choose("Từ", "From")} ${displayPlanDate(schedule.startDate)}` : ""}
                  </>
                ) : (
                  `${developmentLabel(schedule, en)} · ${displayPlanDate(activeDay)}`
                )}
              </span>

              <Button
                type="button"
                variant={UI.UNSTYLED}
                data-testid="growth-mode-info-btn"
                aria-expanded={activeNote === "mode"}
                aria-label={choose("Xem chú thích chế độ phát triển", "View growth mode note")}
                title={choose("Nhấn để xem chú thích chi tiết chế độ", "Click to view growth mode details")}
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => {
                  event.stopPropagation();
                  setActiveNote((prev) => (prev === "mode" ? null : "mode"));
                }}
                className={cn(INFO_ICON_TINY_BTN, "ml-auto", activeNote === "mode" && S.BTN_ACTIVE)}>
                <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Button>
            </div>

            {schedule.mode === "launch" && previous?.startDate && (
              <Button
                type="button"
                variant={UI.UNSTYLED}
                role={UI.ROLE_CHECKBOX}
                aria-checked={restart}
                onClick={() => setRestart((prev) => !prev)}
                className={cn(
                  S.BTN,
                  "!h-10 !min-h-[40px] !max-h-[40px] shrink-0 px-3.5 !shadow-none !ring-0 !outline-none",
                  restart && S.BTN_ACTIVE,
                )}>
                <span
                  aria-hidden="true"
                  className={cn(
                    "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                    restart ? "border-current" : "border-[var(--studio-border)]",
                  )}>
                  {restart && <Check className="w-3 h-3 stroke-[3]" />}
                </span>
                <span>{choose("Đặt lại Ngày 1/14", "Reset Day 1/14")}</span>
              </Button>
            )}

            {activeNote === "mode" && (
              <div
                ref={activePopoverRef}
                role="region"
                data-testid="growth-mode-info-popover"
                aria-label={choose("Chú thích chế độ phát triển", "Growth mode details")}
                className={cn(INFO_POPOVER_CARD, "absolute left-0 right-0 top-[calc(100%+8px)] z-30")}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <ActiveModeIcon className="h-3.5 w-3.5 shrink-0 text-[var(--studio-accent)]" aria-hidden="true" />
                    <span className="text-xs font-extrabold text-[var(--studio-text)] truncate">
                      {developmentLabel(schedule, en)}
                    </span>
                    <span className="rounded-md border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--studio-accent)] shrink-0">
                      {suggestedCadenceText}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant={UI.UNSTYLED}
                    aria-label={choose("Đóng chú thích", "Close note")}
                    title={choose("Đóng chú thích", "Close note")}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => setActiveNote(null)}
                    className={INFO_ICON_TINY_BTN}>
                    <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </Button>
                </div>

                <p className="text-xs font-medium leading-relaxed text-[var(--studio-text-secondary)]">
                  {schedule.details.goal}
                </p>

                {schedule.details.postedDays !== undefined && schedule.details.mature24h !== undefined && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex h-8 items-center justify-between rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-3 text-[11.5px]">
                      <span className="font-semibold text-[var(--studio-text-muted)]">
                        {choose("Số ngày thực đăng", "Active posting days")}
                      </span>
                      <b className="font-mono font-extrabold text-[var(--studio-text)]">
                        {schedule.details.postedDays}
                      </b>
                    </div>
                    <div className="flex h-8 items-center justify-between rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-3 text-[11.5px]">
                      <span className="font-semibold text-[var(--studio-text-muted)]">
                        {choose("Mẫu 24h (30 ngày)", "24h samples (30d)")}
                      </span>
                      <b className="font-mono font-extrabold text-[var(--studio-text)]">
                        {schedule.details.mature24h}
                      </b>
                    </div>
                  </div>
                )}

                {schedule.details.note && (
                  <div className="flex items-start gap-2 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-3 py-2 text-[11.5px] leading-snug text-[var(--studio-text-secondary)]">
                    <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--studio-accent)]" aria-hidden="true" />
                    <span>{schedule.details.note}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {beforeStart && (
            <div
              aria-live="polite"
              className="flex items-center gap-2 rounded-xl border border-amber-500/45 bg-amber-500/12 px-3 py-2 text-xs font-bold text-amber-500">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {choose(
                  "Ngày đăng trước ngày bắt đầu chu kỳ. Chọn ngày sau hoặc bật Đặt lại Ngày 1/14.",
                  "Posting date precedes cycle start. Pick a later date or enable Reset Day 1/14.",
                )}
              </span>
            </div>
          )}
        </section>

        {/* 2. Posting date (Vietnam time) */}
        <section className={SECTION_CARD}>
          <div className={cn(SECTION_HEAD, "relative")}>
            <span className={SECTION_TITLE}>
              <Calendar className={PS.ICON_3_5_CYAN} aria-hidden="true" />
              <span>{choose("Ngày đăng (giờ VN)", "Posting date (VN)")}</span>
            </span>

            <div className="inline-flex items-center gap-1.5">
              {budget.unknown > 0 && !expired && (
                <span className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-500">
                  {choose(`Tạm tính: ${budget.unknown}`, `Provisional: ${budget.unknown}`)}
                </span>
              )}
              <span
                className={cn(
                  "rounded-lg border px-2.5 py-0.5 text-[11px] font-bold",
                  allDaysHavePosts || !enoughTime
                    ? "border-amber-500/40 bg-amber-500/12 text-amber-500"
                    : "border-[var(--studio-border)] bg-[var(--studio-surface)] text-[var(--studio-text-secondary)]",
                )}>
                {allDaysHavePosts
                  ? choose("Cả 3 ngày đều đã có bài", "All 3 days already have posts")
                  : !enoughTime
                    ? choose("Sát giờ · Chọn ngày khác", "Too late · Pick next day")
                    : choose(`Đã lên lịch ${booked.count}/4 bài`, `Booked ${booked.count}/4 posts`)}
              </span>

              <div ref={dateInfoBtnRef} className="inline-flex">
                <Button
                  type="button"
                  variant={UI.UNSTYLED}
                  data-testid="posting-date-info-btn"
                  aria-expanded={activeNote === "date"}
                  aria-label={choose("Xem hướng dẫn ngày đăng & hạn mức link", "View posting date & link quota guide")}
                  title={choose("Nhấn để xem hướng dẫn sử dụng & hạn mức link", "Click to view usage & link quota details")}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setActiveNote((prev) => (prev === "date" ? null : "date"))}
                  className={cn(INFO_ICON_TINY_BTN, activeNote === "date" && S.BTN_ACTIVE)}>
                  <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                </Button>
              </div>
            </div>

            {activeNote === "date" && (
              <div
                ref={activePopoverRef}
                role="region"
                data-testid="posting-date-info-popover"
                aria-label={choose("Hướng dẫn ngày đăng & hạn mức link", "Posting date & link quota guide")}
                className={cn(INFO_POPOVER_CARD, "absolute left-0 right-0 bottom-[calc(100%+8px)] z-30")}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-cyan-400" aria-hidden="true" />
                    <span className="text-xs font-extrabold text-[var(--studio-text)] truncate">
                      {choose("Hướng dẫn & Hạn mức ngày đăng", "Posting Date & Link Quota Guide")}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant={UI.UNSTYLED}
                    aria-label={choose("Đóng chú thích", "Close note")}
                    title={choose("Đóng chú thích", "Close note")}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => setActiveNote(null)}
                    className={INFO_ICON_TINY_BTN}>
                    <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </Button>
                </div>

                {!expired && (
                  <div className="flex items-center gap-2 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-3 py-2 text-[11.5px] font-semibold text-[var(--studio-text)]">
                    <Link2 className="h-3.5 w-3.5 shrink-0 text-[var(--studio-accent)]" aria-hidden="true" />
                    <span>{budgetLabel(budget, en)}</span>
                  </div>
                )}

                <p className="text-xs leading-relaxed text-[var(--studio-text-secondary)]">
                  {choose(
                    "Dán kế hoạch đã chép vào AI có quyền truy cập thư mục Page, tìm web và xử lý ảnh để tạo bài nháp (2–4 bài/ngày).",
                    "Paste the copied plan into an AI with Page folder, web and image access to create drafts (2–4 posts/day).",
                  )}
                </p>
              </div>
            )}
          </div>

          <div
            role="group"
            aria-label={choose("Ngày đăng bài", "Posting date")}
            className={cn(PS.FILTER_GROUP, "grid w-full grid-cols-3")}>
            {dateLabels.map((label, idx) => {
              const dayState = dayStates[idx];
              const { date, hasPosts, booked: dayBooked } = dayState;
              const selected = !expired && !hasPosts && date === activeDay;
              const buttonTitle = hasPosts
                ? choose(
                    `${label} · ${displayPlanDate(date)} — Đã có ${dayBooked.count} bài viết`,
                    `${label} · ${displayPlanDate(date)} — Already has ${dayBooked.count} post(s)`,
                  )
                : `${label} · ${displayPlanDate(date)}`;
              return (
                <Button
                  key={date}
                  type="button"
                  variant={UI.UNSTYLED}
                  disabled={hasPosts}
                  aria-pressed={selected}
                  title={buttonTitle}
                  onClick={() => {
                    if (hasPosts) return;
                    setOptions({ ...options, targetDate: date });
                  }}
                  className={cn(
                    PS.FILTER_SEG_BASE,
                    "w-full px-3",
                    hasPosts && "!cursor-not-allowed opacity-40 select-none",
                    selected ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE,
                  )}>
                  <span className={S.TRUNCATE}>{`${label} · ${shortDayMonth(date)}`}</span>
                </Button>
              );
            })}
          </div>

          {expired ? (
            <div className="flex items-center gap-2 rounded-xl border border-amber-500/45 bg-amber-500/12 px-3 py-2 text-xs font-bold text-amber-500">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{choose("Đã qua ngày. Chọn lại ngày đăng.", "Date expired. Select a posting date.")}</span>
            </div>
          ) : (
            <div
              title={budgetLabel(budget, en)}
              className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              <div className="flex h-9 items-center justify-between rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] px-2.5 text-xs">
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--studio-text-muted)]">
                  <Link2 className="h-3 w-3 shrink-0 text-[var(--studio-accent)]" aria-hidden="true" />
                  <span>{choose("Hạn mức", "Limit")}</span>
                </span>
                <b className="font-mono font-extrabold text-[var(--studio-text)]">{`${budget.limit} link`}</b>
              </div>
              <div className="flex h-9 items-center justify-between rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] px-2.5 text-xs">
                <span className="font-semibold text-[var(--studio-text-muted)]">{choose("Đã gắn", "Linked")}</span>
                <b className="font-mono font-extrabold text-[var(--studio-text)]">{budget.placed}</b>
              </div>
              <div className="flex h-9 items-center justify-between rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] px-2.5 text-xs">
                <span className="font-semibold text-[var(--studio-text-muted)]">{choose("Đã hẹn", "Booked")}</span>
                <b className="font-mono font-extrabold text-[var(--studio-text)]">{budget.reserved}</b>
              </div>
              <div
                className={cn(
                  "flex h-9 items-center justify-between rounded-xl border px-2.5 text-xs",
                  budget.remaining > 0
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-500"
                    : "border-[var(--studio-border)] bg-[var(--studio-surface)] text-[var(--studio-text-muted)]",
                )}>
                <span className="font-semibold">{choose("Còn trống", "Available")}</span>
                <b className="font-mono font-extrabold">{budget.remaining}</b>
              </div>
            </div>
          )}
        </section>
      </fieldset>
    </Modal>
  );
}
