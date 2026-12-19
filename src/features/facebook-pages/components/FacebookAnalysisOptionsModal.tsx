import { pageTimes } from "../lib/pageEditorial.js";
import { useState } from "react";
import {
  Calendar,
  Check,
  Clock,
  ExternalLink,
  FileText,
  Flame,
  Globe,
  Layers,
  Link2,
  RefreshCw,
  Rocket,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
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
import type { FacebookNextDaySlotPlan } from "../lib/facebookPageStrategyEngine.js";
import { displayPlanDate, growthModes, parseAnalysisOptions, vnPlanDate } from "../lib/pageAnalysisOptions.js";
import { developmentLabel, developmentSchedule } from "../lib/pageDevelopment.js";

type Props = {
  scope: string;
  lastOptions?: PageAnalysisOptions;
  previous?: PageDevelopment;
  posts: readonly FacebookPost[];
  pageName: string;
  slots: FacebookNextDaySlotPlan[];
  en: boolean;
  onClose: () => void;
  onStart: (options: PageAnalysisOptions) => void;
};

const NEWS_WINDOW_VALUES = [undefined, 6, 24, 72, 168] as const;
const TOTAL_CHOICES = [1, 2, 3, 4] as const;
const COUNT_CHOICES = [0, 1, 2, 3, 4] as const;

const GROWTH_MODE_KEYS = Object.keys(growthModes) as PageGrowthMode[];

const GROWTH_MODE_ICONS: Record<PageGrowthMode, LucideIcon> = {
  auto: Sparkles,
  launch: Rocket,
  recovery: RefreshCw,
  growth: TrendingUp,
  traffic: ExternalLink,
  steady: ShieldCheck,
};

const SECTION_CARD =
  "rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-3.5 space-y-2.5";
const SECTION_HEAD = "flex flex-wrap items-center justify-between gap-2";
const SECTION_TITLE =
  "inline-flex items-center gap-1.5 text-[13px] font-extrabold text-[var(--studio-text)] leading-none";
const INLINE_META = "inline-flex items-center gap-1.5 text-xs font-bold leading-none text-[var(--studio-text-secondary)]";
const HINT_ROW = "text-xs leading-snug text-[var(--studio-text-muted)]";
const MODE_TILE_BTN =
  "box-border !h-10 !min-h-[40px] !max-h-[40px] w-full px-3 justify-center !gap-1.5 !shadow-none !ring-0 !outline-none focus:!ring-0 focus:!outline-none focus-visible:!outline-none";
const CONTROL_BOX_40 =
  "box-border inline-flex h-10 min-h-[40px] max-h-[40px] items-center rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3.5 text-xs font-bold";

const shortDayMonth = (isoDate: string): string => {
  const parts = isoDate.split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : displayPlanDate(isoDate);
};

export function FacebookAnalysisOptionsModal({
  scope,
  lastOptions,
  previous,
  posts,
  pageName,
  slots,
  en,
  onClose,
  onStart,
}: Props) {
  const [restart, setRestart] = useState(false);
  const [openedAt] = useState(Date.now);
  const tomorrow = vnPlanDate(openedAt, 1);

  const [saved, save] = useStrategyPreference(
    scope,
    "options",
    {
      offset: 1,
      mode: lastOptions?.mode,
      mix: lastOptions?.mix,
      newsHours: lastOptions?.newsHours,
    },
    (value) => {
      if (!value || typeof value !== "object" || !("offset" in value) || ![0, 1, 2].includes(value.offset as number)) {
        return false;
      }
      parseAnalysisOptions(value, openedAt);
      return true;
    },
  );

  const options: PageAnalysisOptions = {
    targetDate: vnPlanDate(openedAt, saved.offset),
    mode: saved.mode ?? "auto",
    ...(saved.mode === "launch" && restart ? { restartLaunch: true } : {}),
    mix: saved.mix,
    newsHours: saved.newsHours,
  };

  const setOptions = (next: PageAnalysisOptions) =>
    save({
      offset: [0, 1, 2].find((i) => vnPlanDate(openedAt, i) === next.targetDate) ?? 1,
      mode: next.mode ?? "auto",
      mix: next.mix,
      newsHours: next.newsHours,
    });

  const choose = (vi: string, english: string) => (en ? english : vi);

  const autoMix = {
    total: Math.max(1, Math.min(4, slots.length || 3)),
    engagement: slots.filter((s) => s.postCategory === "ENGAGEMENT").length,
    links: slots.filter((s) => s.isLinkSlot).length,
  };

  const schedule = developmentSchedule(posts, options, previous, openedAt, en);
  const beforeStart = schedule.day != null && schedule.day < 1;
  const { total, engagement, links } = schedule.mix ?? autoMix;
  const regular = Math.max(0, total - engagement - links);
  const activeDay = options.targetDate ?? tomorrow;
  const isCustomMix = Boolean(options.mix);
  const isDefaultState =
    options.mode === "auto" && activeDay === tomorrow && !options.mix && options.newsHours === undefined && !restart;

  let previewTimes: string[] = [];
  try {
    previewTimes = pageTimes(total, activeDay, openedAt, posts);
  } catch {
    previewTimes = [];
  }

  const handleChangeTotal = (nextTotal: number) => {
    const nextLinks = Math.min(links, nextTotal);
    const nextEngagement = Math.min(engagement, nextTotal - nextLinks);
    setOptions({ ...options, mix: { total: nextTotal, engagement: nextEngagement, links: nextLinks } });
  };

  const handleChangeLinks = (nextLinks: number) => {
    const clampedLinks = Math.min(total, Math.max(0, nextLinks));
    const nextEngagement = Math.min(engagement, total - clampedLinks);
    setOptions({ ...options, mix: { total, engagement: nextEngagement, links: clampedLinks } });
  };

  const handleChangeEngagement = (nextEngagement: number) => {
    const clampedEngagement = Math.min(total, Math.max(0, nextEngagement));
    const nextLinks = Math.min(links, total - clampedEngagement);
    setOptions({ ...options, mix: { total, engagement: clampedEngagement, links: nextLinks } });
  };

  const dateLabels = en ? ["Today", "Tomorrow", "In 2 days"] : ["Hôm nay", "Ngày mai", "Ngày kia"];
  const newsLabels = en ? ["Page only", "6h", "24h", "72h", "7 days"] : ["Chỉ Page", "6 giờ", "24 giờ", "72 giờ", "7 ngày"];

  return (
    <Modal
      isOpen
      onClose={onClose}
      maxWidth={UI.MODAL_2XL}
      bodyClassName="!p-4 sm:!p-5"
      title={
        <div className={S.MODAL_TITLE_WRAP}>
          <div className={S.MODAL_TITLE_ICON}>
            <Sparkles className={S.ICON_4} />
          </div>
          <div className={S.MIN_W_0_LEFT}>
            <span className={S.MODAL_TITLE_TEXT}>{choose("Tùy chọn phân tích AI", "AI Analysis Options")}</span>
            <p className={S.MODAL_TITLE_SUB}>{pageName}</p>
          </div>
        </div>
      }
      footer={
        <>
          <Button
            type="button"
            variant={UI.UNSTYLED}
            disabled={isDefaultState}
            title={choose("Khôi phục thiết lập mặc định", "Restore default settings")}
            className={cn(S.BTN, "mr-auto !h-10 !min-h-[40px] !max-h-[40px]")}
            onClick={() => {
              setRestart(false);
              setOptions({ targetDate: tomorrow });
            }}>
            <RotateCcw className={S.ICON_3_5} aria-hidden="true" />
            <span>{choose("Mặc định", "Default")}</span>
          </Button>
          <Button
            type="button"
            variant={UI.UNSTYLED}
            className={cn(S.BTN, "!h-10 !min-h-[40px] !max-h-[40px]")}
            onClick={onClose}>
            <span>{choose("Hủy", "Cancel")}</span>
          </Button>
          <Button
            type="button"
            variant={UI.UNSTYLED}
            className={cn(S.BTN, S.BTN_PRIMARY, "!h-10 !min-h-[40px] !max-h-[40px]")}
            disabled={!previewTimes.length || beforeStart}
            onClick={() => onStart(options)}>
            <Sparkles className={S.ICON_3_5} aria-hidden="true" />
            <span>{choose("Bắt đầu phân tích", "Start analysis")}</span>
          </Button>
        </>
      }>
      <div className="space-y-2.5 text-sm text-[var(--studio-text)]">
        {/* 1. Page growth mode */}
        <section className={SECTION_CARD}>
          <div className={SECTION_HEAD}>
            <span className={SECTION_TITLE}>
              <Sparkles className={PS.ICON_3_5_AMBER} aria-hidden="true" />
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

          {schedule.mode === "launch" && (
            <div className="flex flex-wrap items-center gap-2">
              <div
                aria-live="polite"
                className={cn(
                  CONTROL_BOX_40,
                  "flex-1 min-w-[200px] gap-2 overflow-hidden",
                  beforeStart && "!border-amber-500/45 !bg-amber-500/10 !text-amber-400",
                )}>
                <Rocket
                  className={cn(S.ICON_3_5_SHRINK, beforeStart ? "text-amber-400" : "text-[var(--studio-accent)]")}
                  aria-hidden="true"
                />
                <span className={S.TRUNCATE}>
                  {beforeStart
                    ? choose("Trước ngày bắt đầu chu kỳ", "Before cycle start date")
                    : developmentLabel(schedule, en)}
                  {schedule.startDate ? ` · ${choose("Từ", "From")} ${displayPlanDate(schedule.startDate)}` : ""}
                </span>
              </div>

              {previous?.startDate && (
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
                  <span>{choose("Đặt lại Ngày 1/14", "Reset to Day 1/14")}</span>
                </Button>
              )}
            </div>
          )}

          <div aria-live="polite" className={cn(HINT_ROW, beforeStart && "text-amber-400 font-semibold")}>
            {beforeStart
              ? choose(
                  "Ngày đăng đang trước ngày bắt đầu chu kỳ. Hãy chọn ngày sau hoặc bật Đặt lại Ngày 1/14.",
                  "Posting date is before cycle start. Choose a later date or enable Reset to Day 1/14.",
                )
              : schedule.summary}
          </div>
        </section>

        {/* 2. Posting date (Vietnam time) */}
        <section className={SECTION_CARD}>
          <div className={SECTION_HEAD}>
            <span className={SECTION_TITLE}>
              <Calendar className={PS.ICON_3_5_CYAN} aria-hidden="true" />
              <span>{choose("Ngày đăng bài (giờ Việt Nam)", "Posting date (Vietnam time)")}</span>
            </span>
            <span aria-live="polite" className={cn(INLINE_META, !previewTimes.length && "text-amber-400")}>
              <Clock className={S.ICON_3_5_SHRINK} aria-hidden="true" />
              <span>
                {previewTimes.length
                  ? previewTimes.join(" · ")
                  : choose("Hết khung giờ hôm nay", "No slots left today")}
              </span>
            </span>
          </div>

          <div
            role="group"
            aria-label={choose("Ngày đăng bài", "Posting date")}
            className={cn(PS.FILTER_GROUP, "grid w-full grid-cols-3")}>
            {dateLabels.map((label, idx) => {
              const date = vnPlanDate(openedAt, idx);
              const selected = date === activeDay;
              return (
                <Button
                  key={date}
                  type="button"
                  variant={UI.UNSTYLED}
                  aria-pressed={selected}
                  title={`${label} · ${displayPlanDate(date)}`}
                  onClick={() => setOptions({ ...options, targetDate: date })}
                  className={cn(
                    PS.FILTER_SEG_BASE,
                    "w-full px-3",
                    selected ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE,
                  )}>
                  <span className={S.TRUNCATE}>{`${label} · ${shortDayMonth(date)}`}</span>
                </Button>
              );
            })}
          </div>
        </section>

        {/* 3. Daily schedule mix */}
        <section className={SECTION_CARD}>
          <div className={SECTION_HEAD}>
            <span className={SECTION_TITLE}>
              <Layers className={PS.ICON_3_5_AMBER} aria-hidden="true" />
              <span>{choose("Lịch đăng trong ngày", "Daily post mix")}</span>
            </span>
            <span className={HINT_ROW}>
              {isCustomMix
                ? choose("Chạm chọn số bài bên dưới", "Tap counts below")
                : choose("Theo chế độ phát triển đã chọn", "Follows selected growth mode")}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div aria-live="polite" className={cn(CONTROL_BOX_40, "flex-1 min-w-[220px] gap-2.5 overflow-hidden")}>
              <span className="font-extrabold text-[var(--studio-accent)] shrink-0">
                {en ? `${total} posts` : `${total} bài`}
              </span>
              <span className="h-3.5 w-px bg-[var(--studio-border)] shrink-0" aria-hidden="true" />
              <span className="inline-flex items-center gap-1 text-[var(--studio-text)] shrink-0">
                <Flame className={PS.ICON_3_5_AMBER} aria-hidden="true" />
                <span>{en ? `${engagement} engage` : `${engagement} tương tác`}</span>
              </span>
              <span className="h-3.5 w-px bg-[var(--studio-border)] shrink-0" aria-hidden="true" />
              <span
                className={cn(
                  "inline-flex items-center gap-1 shrink-0",
                  links > 0 ? "text-[var(--studio-text)]" : "text-[var(--studio-text-muted)]",
                )}>
                <Link2 className={PS.ICON_3_5_CYAN} aria-hidden="true" />
                <span>{en ? `${links} link` : `${links} gắn link`}</span>
              </span>
              {regular > 0 && (
                <>
                  <span className="h-3.5 w-px bg-[var(--studio-border)] shrink-0" aria-hidden="true" />
                  <span className="inline-flex items-center gap-1 text-[var(--studio-text-secondary)] truncate">
                    <FileText className={S.ICON_3_5_SHRINK} aria-hidden="true" />
                    <span>{en ? `${regular} 0-link` : `${regular} bài 0-link`}</span>
                  </span>
                </>
              )}
            </div>

            <div
              role="group"
              aria-label={choose("Chế độ chia lịch", "Schedule mode")}
              className={cn(PS.FILTER_GROUP, "shrink-0")}>
              <Button
                type="button"
                variant={UI.UNSTYLED}
                aria-pressed={!isCustomMix}
                onClick={() => setOptions({ ...options, mix: undefined })}
                className={cn(
                  PS.FILTER_SEG_BASE,
                  "px-3.5",
                  !isCustomMix ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE,
                )}>
                <span>{choose("Theo chế độ", "By mode")}</span>
              </Button>
              <Button
                type="button"
                variant={UI.UNSTYLED}
                aria-pressed={isCustomMix}
                onClick={() => setOptions({ ...options, mix: { total, engagement, links } })}
                className={cn(
                  PS.FILTER_SEG_BASE,
                  "px-3.5",
                  isCustomMix ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE,
                )}>
                <span>{choose("Tự chọn", "Custom")}</span>
              </Button>
            </div>
          </div>

          {isCustomMix && (
            <div className="space-y-2 border-t border-[var(--studio-border)] pt-2.5">
              <div
                role="group"
                aria-label={choose("Tổng số bài", "Total posts")}
                className="grid grid-cols-[minmax(0,1fr)_210px] items-center gap-2 min-h-[40px]">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--studio-text-secondary)] truncate">
                  <Layers className={PS.ICON_3_5_AMBER} aria-hidden="true" />
                  <span>{choose("Tổng số bài trong ngày", "Total posts / day")}</span>
                </span>
                <div className={cn(PS.FILTER_GROUP, "grid w-full grid-cols-4")}>
                  {TOTAL_CHOICES.map((num) => {
                    const selected = total === num;
                    return (
                      <Button
                        key={num}
                        type="button"
                        variant={UI.UNSTYLED}
                        aria-pressed={selected}
                        onClick={() => handleChangeTotal(num)}
                        className={cn(
                          PS.FILTER_SEG_BASE,
                          "w-full px-0",
                          selected ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE,
                        )}>
                        <span>{num}</span>
                      </Button>
                    );
                  })}
                </div>
              </div>

              <div
                role="group"
                aria-label={choose("Bài tương tác", "Engagement posts")}
                className="grid grid-cols-[minmax(0,1fr)_210px] items-center gap-2 min-h-[40px]">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--studio-text-secondary)] truncate">
                  <Flame className={PS.ICON_3_5_AMBER} aria-hidden="true" />
                  <span>{choose("Số bài kéo tương tác", "Engagement posts")}</span>
                </span>
                <div className={cn(PS.FILTER_GROUP, "grid w-full grid-cols-5")}>
                  {COUNT_CHOICES.map((num) => {
                    const selected = engagement === num;
                    const outOfRange = num > total;
                    return (
                      <Button
                        key={num}
                        type="button"
                        variant={UI.UNSTYLED}
                        disabled={outOfRange}
                        aria-pressed={selected}
                        onClick={() => handleChangeEngagement(num)}
                        className={cn(
                          PS.FILTER_SEG_BASE,
                          "w-full px-0 disabled:opacity-25 disabled:cursor-not-allowed",
                          selected ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE,
                        )}>
                        <span>{num}</span>
                      </Button>
                    );
                  })}
                </div>
              </div>

              <div
                role="group"
                aria-label={choose("Bài gắn link", "Link posts")}
                className="grid grid-cols-[minmax(0,1fr)_210px] items-center gap-2 min-h-[40px]">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--studio-text-secondary)] truncate">
                  <Link2 className={PS.ICON_3_5_CYAN} aria-hidden="true" />
                  <span>{choose("Số bài gắn link Web", "Web link posts")}</span>
                </span>
                <div className={cn(PS.FILTER_GROUP, "grid w-full grid-cols-5")}>
                  {COUNT_CHOICES.map((num) => {
                    const selected = links === num;
                    const outOfRange = num > total;
                    return (
                      <Button
                        key={num}
                        type="button"
                        variant={UI.UNSTYLED}
                        disabled={outOfRange}
                        aria-pressed={selected}
                        onClick={() => handleChangeLinks(num)}
                        className={cn(
                          PS.FILTER_SEG_BASE,
                          "w-full px-0 disabled:opacity-25 disabled:cursor-not-allowed",
                          selected ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE,
                        )}>
                        <span>{num}</span>
                      </Button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 4. Live news via Chrome Chat */}
        <section className={SECTION_CARD}>
          <div className={SECTION_HEAD}>
            <span className={SECTION_TITLE}>
              <Globe className={PS.ICON_3_5_EMERALD} aria-hidden="true" />
              <span>{choose("Tìm tin mới qua Chrome Chat", "Live news via Chrome Chat")}</span>
            </span>
            <span
              aria-live="polite"
              className={cn(INLINE_META, options.newsHours ? "text-emerald-500" : "text-[var(--studio-text-muted)]")}>
              <span>
                {options.newsHours
                  ? choose("2 lượt Chat · Quét tin & đối chiếu nguồn", "2 turns · Live search & source check")
                  : choose("1 lượt Chat · Chỉ dùng dữ liệu Page", "1 turn · Existing Page data only")}
              </span>
            </span>
          </div>

          <div
            role="group"
            aria-label={choose("Khung giờ tìm tin", "News window")}
            className={cn(PS.FILTER_GROUP, "grid w-full grid-cols-5")}>
            {NEWS_WINDOW_VALUES.map((newsHours, idx) => {
              const selected = options.newsHours === newsHours;
              return (
                <Button
                  key={String(newsHours ?? "off")}
                  type="button"
                  variant={UI.UNSTYLED}
                  aria-pressed={selected}
                  onClick={() => setOptions({ ...options, newsHours })}
                  className={cn(
                    PS.FILTER_SEG_BASE,
                    "w-full px-2",
                    selected ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE,
                  )}>
                  <span className={S.TRUNCATE}>{newsLabels[idx]}</span>
                </Button>
              );
            })}
          </div>
        </section>
      </div>
    </Modal>
  );
}
