import { capacity, commitments } from "../lib/postingWindows.js";
import { linkBudget, budgetLabel } from "../lib/linkAccounting.js";
import { useState, useEffect } from "react";
import {
  AlertTriangle,
  Calendar,
  Check,
  Copy,
  ExternalLink,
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
};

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

const SECTION_CARD =
  "rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-3.5 space-y-2.5";
const SECTION_HEAD = "flex flex-wrap items-center justify-between gap-2";
const SECTION_TITLE =
  "inline-flex items-center gap-1.5 text-[13px] font-extrabold text-[var(--studio-text)] leading-none";
const HINT_ROW = "min-h-[38px] flex items-center text-xs leading-snug text-[var(--studio-text-muted)]";
const MODE_TILE_BTN =
  "box-border !h-10 !min-h-[40px] !max-h-[40px] w-full px-3 justify-center !gap-1.5 !shadow-none !ring-0 !outline-none focus:!ring-0 focus:!outline-none focus-visible:!outline-none";
const CONTROL_BOX_40 =
  "box-border inline-flex h-10 min-h-[40px] max-h-[40px] items-center rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3.5 text-xs font-bold";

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
}: Props) {
  const [copying,setCopying] = useState(false);
  const [openedAt,refreshClock] = useState(Date.now);
  useEffect(()=>{
    const timer=window.setInterval(()=>refreshClock(Date.now()),15000);
    return ()=>window.clearInterval(timer);
  },[]);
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
      parseAnalysisOptions({mode:"mode" in value ? value.mode : undefined}, openedAt);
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

  return (
    <Modal
      isOpen
      onClose={() => !copying && onClose()}
      maxWidth={UI.MODAL_2XL}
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

          {(() => {
            const ActiveModeIcon = GROWTH_MODE_ICONS[schedule.mode];
            return (
              <div className="flex flex-wrap items-center gap-2">
                <div
                  aria-live="polite"
                  className={cn(
                    CONTROL_BOX_40,
                    "flex-1 min-w-[200px] gap-2 overflow-hidden",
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
              </div>
            );
          })()}

          <div aria-live="polite" className={cn(HINT_ROW, beforeStart && "text-amber-500 font-semibold")}>
            {beforeStart
              ? choose(
                  "Ngày đăng trước ngày bắt đầu chu kỳ. Chọn ngày sau hoặc bật Đặt lại Ngày 1/14.",
                  "Posting date precedes cycle start. Pick a later date or enable Reset Day 1/14.",
                )
              : schedule.summary}
          </div>
        </section>

        {/* 2. Posting date (Vietnam time) */}
        <section className={SECTION_CARD}>
          <div className={SECTION_HEAD}>
            <span className={SECTION_TITLE}>
              <Calendar className={PS.ICON_3_5_CYAN} aria-hidden="true" />
              <span>{choose("Ngày đăng (giờ VN)", "Posting date (VN)")}</span>
            </span>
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

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--studio-text-muted)]">
            <span>
              {choose(
                "Dán vào AI có quyền truy cập thư mục Page, tìm web và xử lý ảnh để tạo bài nháp (2–4 bài/ngày).",
                "Paste into an AI with Page folder, web and image access to create drafts (2–4 posts/day).",
              )}
            </span>
            {budget.unknown > 0 && !expired && (
              <span className="rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-500">
                {choose(`Tạm tính theo ngày đăng: ${budget.unknown}`, `Provisional: ${budget.unknown}`)}
              </span>
            )}
          </div>
        </section>
      </fieldset>
    </Modal>
  );
}
