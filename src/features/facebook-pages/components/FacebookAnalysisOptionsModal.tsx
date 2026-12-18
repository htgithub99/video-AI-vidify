import { useState } from "react";
import { Calendar, Clock, FileText, Flame, Globe, Layers, Link2, RotateCcw, Sparkles } from "lucide-react";
import { Button } from "../../../components/ui/Button.js";
import { Modal } from "../../../components/ui/Modal.js";
import {
  FB_POST_STYLES as PS,
  FB_VIA_STYLES as S,
  FB_VIA_UI as UI,
} from "../../../constants/facebookVia.js";
import { cn } from "../../../lib/utils.js";
import type { PageAnalysisOptions } from "../../../types/facebookVia.js";
import type { FacebookNextDaySlotPlan } from "../lib/facebookPageStrategyEngine.js";
import { displayPlanDate, parseAnalysisOptions, planTimes, vnPlanDate } from "../lib/pageAnalysisOptions.js";
import { useStrategyPreference } from "../hooks/useStrategyPreference.js";

type Props = {
  scope: string;
  lastOptions?: PageAnalysisOptions;
  pageName: string;
  slots: FacebookNextDaySlotPlan[];
  en: boolean;
  onClose: () => void;
  onStart: (options: PageAnalysisOptions) => void;
};

const NEWS_WINDOW_VALUES = [undefined, 6, 24, 72, 168] as const;
const TOTAL_CHOICES = [1, 2, 3, 4] as const;
const COUNT_CHOICES = [0, 1, 2, 3, 4] as const;

const SECTION_CARD =
  "rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-3.5 space-y-2.5";
const SECTION_HEAD = "flex flex-wrap items-center justify-between gap-2 min-h-[28px]";
const SECTION_TITLE =
  "inline-flex items-center gap-1.5 text-[13px] font-extrabold text-[var(--studio-text)] leading-none";
const META_PILL =
  "box-border inline-flex h-[26px] min-h-[26px] max-h-[26px] items-center gap-1.5 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] px-2.5 text-[11px] font-bold leading-none text-[var(--studio-text-secondary)] shrink-0";
const HINT_TEXT = "text-xs leading-snug text-[var(--studio-text-muted)]";

const shortDayMonth = (isoDate: string): string => {
  const parts = isoDate.split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : displayPlanDate(isoDate);
};

export function FacebookAnalysisOptionsModal({ scope, lastOptions, pageName, slots, en, onClose, onStart }: Props) {
  const [openedAt] = useState(Date.now);
  const tomorrow = vnPlanDate(openedAt, 1);
  const [saved, save] = useStrategyPreference(scope, "options", {
    offset: 1, mix: lastOptions?.mix, newsHours: lastOptions?.newsHours,
  }, value => {
    if (!value || typeof value !== "object" || !("offset" in value) || ![0,1,2].includes(value.offset as number)) return false;
    parseAnalysisOptions(value, openedAt);
    return true;
  });
  const options: PageAnalysisOptions = {
    targetDate: vnPlanDate(openedAt, saved.offset), mix: saved.mix, newsHours: saved.newsHours,
  };
  const setOptions = (next: PageAnalysisOptions) => save({
    offset: [0,1,2].find(i => vnPlanDate(openedAt,i) === next.targetDate) ?? 1,
    mix: next.mix, newsHours: next.newsHours,
  });
  const choose = (vi: string, english: string) => (en ? english : vi);

  const autoMix = {
    total: Math.max(1, Math.min(4, slots.length || 3)),
    engagement: slots.filter((s) => s.postCategory === "ENGAGEMENT").length,
    links: slots.filter((s) => s.isLinkSlot).length,
  };
  const { total, engagement, links } = options.mix ?? autoMix;
  const regular = Math.max(0, total - engagement - links);
  const activeDay = options.targetDate ?? tomorrow;
  const isCustomMix = Boolean(options.mix);
  const isDefaultState = activeDay === tomorrow && !options.mix && options.newsHours === undefined;

  let previewTimes: string[] = [];
  try {
    previewTimes = planTimes(total, activeDay, openedAt);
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
            className={cn(S.BTN, "mr-auto")}
            onClick={() => setOptions({ targetDate: tomorrow })}>
            <RotateCcw className={S.ICON_3_5} />
            <span>{choose("Mặc định", "Default")}</span>
          </Button>
          <Button type="button" variant={UI.UNSTYLED} className={S.BTN} onClick={onClose}>
            <span>{choose("Hủy", "Cancel")}</span>
          </Button>
          <Button
            type="button"
            variant={UI.UNSTYLED}
            className={cn(S.BTN, S.BTN_PRIMARY)}
            disabled={!previewTimes.length}
            onClick={() => onStart(options)}>
            <Sparkles className={S.ICON_3_5} />
            <span>{choose("Bắt đầu phân tích", "Start analysis")}</span>
          </Button>
        </>
      }>
      <div className="space-y-3 text-sm text-[var(--studio-text)]">
        <div className={SECTION_CARD}>
          <div className={SECTION_HEAD}>
            <span className={SECTION_TITLE}>
              <Calendar className={PS.ICON_3_5_CYAN} />
              <span>{choose("Ngày đăng bài (giờ Việt Nam)", "Posting date (Vietnam time)")}</span>
            </span>
            <span aria-live="polite" className={ cn(META_PILL, !previewTimes.length && "!border-amber-500/40 !text-amber-400") }>
              <Clock className={PS.ICON_3} />
              <span>
                {previewTimes.length
                  ? previewTimes.join(" · ")
                  : choose("Hết khung giờ hôm nay", "No slots left today")}
              </span>
            </span>
          </div>

          <div role="group" aria-label={choose("Ngày đăng bài", "Posting date")} className={cn(PS.FILTER_GROUP, "grid w-full grid-cols-3")}>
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
                  className={cn(PS.FILTER_SEG_BASE, "w-full px-3", selected ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE)}>
                  <span className={S.TRUNCATE}>{`${label} · ${shortDayMonth(date)}`}</span>
                </Button>
              );
            })}
          </div>
        </div>

        <div className={SECTION_CARD}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1 min-w-0">
              <span className={SECTION_TITLE}>
                <Layers className={PS.ICON_3_5_AMBER} />
                <span>{choose("Lịch đăng trong ngày", "Daily schedule mix")}</span>
              </span>
              <p className={HINT_TEXT}>
                {isCustomMix
                  ? choose("Chạm chọn số lượng từng loại bài (tự cân đối phần còn lại).", "Pick post counts below (remaining slots auto-balance).")
                  : choose("Tự động chia theo giai đoạn và dữ liệu thực tế của Page.", "Automatically balanced from your Page stage & metrics.")}
              </p>
            </div>

            <div role="group" aria-label={choose("Chế độ chia lịch", "Schedule mode")} className={PS.FILTER_GROUP}>
              <Button
                type="button"
                variant={UI.UNSTYLED}
                aria-pressed={!isCustomMix}
                onClick={() => setOptions({ ...options, mix: undefined })}
                className={cn(PS.FILTER_SEG_BASE, "px-3.5", !isCustomMix ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE)}>
                <span>{choose("Tự động", "Auto")}</span>
              </Button>
              <Button
                type="button"
                variant={UI.UNSTYLED}
                aria-pressed={isCustomMix}
                onClick={() => setOptions({ ...options, mix: { total, engagement, links } })}
                className={cn(PS.FILTER_SEG_BASE, "px-3.5", isCustomMix ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE)}>
                <span>{choose("Tự chọn", "Custom")}</span>
              </Button>
            </div>
          </div>

          <div aria-live="polite" className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className={cn(META_PILL, "!border-[var(--studio-accent)]/35 !bg-[var(--studio-accent-soft)] !text-[var(--studio-accent)]")}>
              <span>{en ? `${total} posts` : `${total} bài`}</span>
            </span>
            <span className={META_PILL}>
              <Flame className={PS.ICON_3_AMBER} />
              <span>{en ? `${engagement} engagement` : `${engagement} tương tác`}</span>
            </span>
            <span className={cn(META_PILL, links > 0 && "!border-cyan-500/35 !text-cyan-300")}>
              <Link2 className={PS.ICON_3_5_CYAN} />
              <span>{en ? `${links} with link` : `${links} gắn link`}</span>
            </span>
            {regular > 0 && (
              <span className={META_PILL}>
                <FileText className={PS.ICON_3} />
                <span>{en ? `${regular} story 0-link` : `${regular} kể chuyện 0-link`}</span>
              </span>
            )}
          </div>

          {isCustomMix && (
            <div className="space-y-2 border-t border-[var(--studio-border)] pt-2.5">
              <div role="group" aria-label={choose("Tổng số bài", "Total posts")} className="grid grid-cols-[minmax(0,1fr)_210px] items-center gap-2">
                <span className="text-xs font-bold text-[var(--studio-text-secondary)] truncate">
                  {choose("Tổng số bài trong ngày", "Total posts / day")}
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
                        className={cn(PS.FILTER_SEG_BASE, "w-full px-0", selected ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE)}>
                        <span>{num}</span>
                      </Button>
                    );
                  })}
                </div>
              </div>

              <div role="group" aria-label={choose("Bài gắn link", "Link posts")} className="grid grid-cols-[minmax(0,1fr)_210px] items-center gap-2">
                <span className="text-xs font-bold text-[var(--studio-text-secondary)] truncate">
                  {choose("Số bài gắn link Web", "Web link posts")}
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

              <div role="group" aria-label={choose("Bài tương tác", "Engagement posts")} className="grid grid-cols-[minmax(0,1fr)_210px] items-center gap-2">
                <span className="text-xs font-bold text-[var(--studio-text-secondary)] truncate">
                  {choose("Số bài kéo tương tác", "Engagement posts")}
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
            </div>
          )}
        </div>

        <div className={SECTION_CARD}>
          <div className={SECTION_HEAD}>
            <span className={SECTION_TITLE}>
              <Globe className={PS.ICON_3_5_EMERALD} />
              <span>{choose("Tìm tin mới qua Chrome Chat", "Live news via Chrome Chat")}</span>
            </span>
            <span className={cn(META_PILL, options.newsHours && "!border-emerald-500/35 !text-emerald-400")}>
              <span>
                {options.newsHours
                  ? choose("2 lượt Chat · Có quét tin", "2 turns · Live search")
                  : choose("1 lượt Chat · Nhanh", "1 turn · Fast")}
              </span>
            </span>
          </div>

          <div role="group" aria-label={choose("Khung giờ tìm tin", "News window")} className={cn(PS.FILTER_GROUP, "grid w-full grid-cols-5")}>
            {NEWS_WINDOW_VALUES.map((newsHours, idx) => {
              const selected = options.newsHours === newsHours;
              return (
                <Button
                  key={String(newsHours ?? "off")}
                  type="button"
                  variant={UI.UNSTYLED}
                  aria-pressed={selected}
                  onClick={() => setOptions({ ...options, newsHours })}
                  className={cn(PS.FILTER_SEG_BASE, "w-full px-2", selected ? cn(PS.FILTER_SEG_ACTIVE, S.BTN_ACTIVE) : PS.FILTER_SEG_IDLE)}>
                  <span className={S.TRUNCATE}>{newsLabels[idx]}</span>
                </Button>
              );
            })}
          </div>

          <p className={HINT_TEXT}>
            {options.newsHours
              ? choose("Quét tin & lịch sự kiện mới trước khi lên bài (nếu thiếu nguồn xác thực sẽ tự chuyển sang chủ đề bền vững).", "Fetches verified recent news & upcoming schedule first (falls back to evergreen stories if no source matches).")
              : choose("Phân tích trực tiếp từ dữ liệu Page hiện có, không tìm tin bên ngoài.", "Analyzes directly from existing Page data without external news search.")}
          </p>
        </div>
      </div>
    </Modal>
  );
}
