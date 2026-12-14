import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertTriangle, ArrowLeftRight, ArrowRight, Lock } from "lucide-react";
import { LoadingIcon } from "../../../components/common/LoadingIcon.js";
import { Button } from "../../../components/ui/Button.js";
import { Modal } from "../../../components/ui/Modal.js";
import { StudioInput } from "../../../components/ui/Studio.js";
import { FB_POST_STYLES as PS, FB_VIA_PAGINATION, FB_VIA_SCAN, FB_VIA_SCHEDULE, FB_VIA_STYLES as S, FB_VIA_UI, type FbViaTextSet } from "../../../constants/facebookVia.js";
import { getPagination } from "../../../lib/pagination.js";
import { cn } from "../../../lib/utils.js";
import type { FacebookPageScheduleConfig, FacebookPostSummaryOption } from "../../../types/facebookVia";
import { FacebookPaginationBar } from "./FacebookPaginationBar.js";
const parseClockParts = (clock: string, fallbackHour: number, fallbackMinute: number): { hour: number; minute: number } => {
  const parts = clock.split(FB_VIA_SCHEDULE.TIME_SEP).map(Number);
  if (parts.length !== 2 || !parts.every(Number.isFinite)) return { hour: fallbackHour, minute: fallbackMinute };
  return { hour: Math.min(23, Math.max(0, parts[0])), minute: Math.min(59, Math.max(0, parts[1])) };
};
const formatIsoDisplayDateTime = (iso: string | null): string => {
  if (!iso) return FB_VIA_UI.DASH;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return FB_VIA_UI.DASH;
  return FB_VIA_UI.displayDateTime(FB_VIA_UI.pad2(date.getHours()), FB_VIA_UI.pad2(date.getMinutes()), FB_VIA_UI.pad2(date.getDate()), FB_VIA_UI.pad2(date.getMonth() + 1), date.getFullYear());
};
const computeSlotDisplaySchedule = (rawSchedule: FacebookPageScheduleConfig | undefined, targetOrder: number): string => {
  const schedule: FacebookPageScheduleConfig = rawSchedule ?? {
    startDate: FB_VIA_SCHEDULE.DEFAULT_START_DATE,
    firstDayEveningOnly: FB_VIA_SCHEDULE.DEFAULT_FIRST_DAY_EVENING_ONLY,
    morningTime: FB_VIA_SCHEDULE.DEFAULT_MORNING_TIME,
    eveningTime: FB_VIA_SCHEDULE.DEFAULT_EVENING_TIME,
  };
  const dateParts = schedule.startDate.split(FB_VIA_SCHEDULE.DATE_SEP).map(Number);
  const baseYear = dateParts[0] && Number.isFinite(dateParts[0]) ? dateParts[0] : new Date().getFullYear();
  const baseMonthIndex = dateParts[1] && Number.isFinite(dateParts[1]) ? dateParts[1] - 1 : FB_VIA_SCHEDULE.START_MONTH_INDEX;
  const baseDay = dateParts[2] && Number.isFinite(dateParts[2]) ? dateParts[2] : FB_VIA_SCHEDULE.START_DAY;
  const morning = parseClockParts(schedule.morningTime, FB_VIA_SCHEDULE.MORNING_HOUR, FB_VIA_SCHEDULE.SLOT_MINUTE);
  const evening = parseClockParts(schedule.eveningTime, FB_VIA_SCHEDULE.EVENING_HOUR, FB_VIA_SCHEDULE.SLOT_MINUTE);
  const zeroIndex = Math.max(0, targetOrder - 1);
  const slotIndex = schedule.firstDayEveningOnly ? zeroIndex + 1 : zeroIndex;
  const dayOffset = Math.floor(slotIndex / FB_VIA_SCHEDULE.POSTS_PER_DAY);
  const targetClock = slotIndex % FB_VIA_SCHEDULE.POSTS_PER_DAY === 0 ? morning : evening;
  const computedIso = new Date(baseYear, baseMonthIndex, baseDay + dayOffset, targetClock.hour, targetClock.minute, 0, 0).toISOString();
  return formatIsoDisplayDateTime(computedIso);
};
const suggestDefaultTargetOrder = (currentOrder: number, allSlots: readonly FacebookPostSummaryOption[]): string => {
  const nextDraft = allSlots.find((item) => item.order > currentOrder && item.status !== FB_VIA_UI.STATUS_POSTED);
  if (nextDraft) return String(nextDraft.order);
  const prevDraft = [...allSlots].reverse().find((item) => item.order < currentOrder && item.status !== FB_VIA_UI.STATUS_POSTED);
  if (prevDraft) return String(prevDraft.order);
  const maxOrder = allSlots.reduce((max, item) => Math.max(max, item.order), currentOrder);
  return String(Math.min(FB_VIA_SCAN.REORDER_MAX_ORDER, maxOrder + 1));
};
const findPageForOrder = (slots: readonly FacebookPostSummaryOption[], orderToFind: number): number => {
  const index = slots.findIndex((slot) => slot.order === orderToFind);
  if (index < 0) return FB_VIA_PAGINATION.FIRST_PAGE;
  return Math.floor(index / FB_VIA_SCAN.REORDER_QUICK_PAGE_SIZE) + 1;
};
export function FacebookPostReorderModal({
  target,
  allSlots,
  schedule,
  reordering,
  t,
  onClose,
  onConfirm,
}: {
  target: FacebookPostSummaryOption | null;
  allSlots: readonly FacebookPostSummaryOption[];
  schedule?: FacebookPageScheduleConfig;
  reordering: boolean;
  t: FbViaTextSet;
  onClose: () => void;
  onConfirm: (sourceFolder: string, targetOrder: number) => void;
}) {
  const [orderText, setOrderText] = useState("");
  const [showLocked, setShowLocked] = useState(false);
  const [slotPage, setSlotPage] = useState<number>(FB_VIA_PAGINATION.FIRST_PAGE);
  const currentOrder = target?.order ?? 0;
  const lockedCount = useMemo(() => allSlots.filter((slot) => slot.order !== currentOrder && slot.status === FB_VIA_UI.STATUS_POSTED).length, [allSlots, currentOrder]);
  const visibleSlots = useMemo(
    () => (showLocked ? allSlots : allSlots.filter((slot) => slot.order === currentOrder || slot.status !== FB_VIA_UI.STATUS_POSTED)),
    [allSlots, showLocked, currentOrder],
  );
  const selectableDraftCount = useMemo(() => allSlots.filter((slot) => slot.order !== currentOrder && slot.status !== FB_VIA_UI.STATUS_POSTED).length, [allSlots, currentOrder]);
  useEffect(() => {
    if (!target) return;
    const suggested = suggestDefaultTargetOrder(target.order, allSlots);
    setOrderText(suggested);
    setShowLocked(false);
    const initialList = allSlots.filter((slot) => slot.order === target.order || slot.status !== FB_VIA_UI.STATUS_POSTED);
    setSlotPage(findPageForOrder(initialList, Number(suggested) || target.order));
  }, [target, allSlots]);
  const slotByOrder = useMemo(() => new Map(allSlots.map((slot) => [slot.order, slot] as const)), [allSlots]);
  if (!target) return null;
  const fromLabel = FB_VIA_UI.postDisplayTitle(t.postUnitPrefix, currentOrder, target.folderName);
  const trimmed = orderText.trim();
  const parsedNumber = trimmed ? Number(trimmed) : NaN;
  const isValidOrder = Number.isInteger(parsedNumber) && parsedNumber >= FB_VIA_SCAN.REORDER_MIN_ORDER && parsedNumber <= FB_VIA_SCAN.REORDER_MAX_ORDER;
  const isSameOrder = isValidOrder && parsedNumber === currentOrder;
  const occupiedSlot = isValidOrder && !isSameOrder ? slotByOrder.get(parsedNumber) ?? null : null;
  const isTargetPosted = Boolean(occupiedSlot && occupiedSlot.status === FB_VIA_UI.STATUS_POSTED);
  const isSwap = Boolean(occupiedSlot && !isTargetPosted);
  const canSubmit = isValidOrder && !isSameOrder && !isTargetPosted && !reordering;
  const toLabel = isValidOrder ? FB_VIA_UI.postDisplayTitle(t.postUnitPrefix, parsedNumber, String(parsedNumber)) : "";
  const sourceNewSchedule = isValidOrder ? computeSlotDisplaySchedule(schedule, parsedNumber) : "";
  const swappedNewSchedule = isSwap ? computeSlotDisplaySchedule(schedule, currentOrder) : "";
  const { page: safeSlotPage, start: slotStart, end: slotEnd } = getPagination(visibleSlots.length, slotPage, FB_VIA_SCAN.REORDER_QUICK_PAGE_SIZE);
  const pagedSlots = visibleSlots.slice(slotStart, slotEnd);
  const handleToggleShowLocked = () => {
    const nextShow = !showLocked;
    setShowLocked(nextShow);
    const nextList = nextShow ? allSlots : allSlots.filter((slot) => slot.order === currentOrder || slot.status !== FB_VIA_UI.STATUS_POSTED);
    const anchorOrder = isValidOrder && nextList.some((slot) => slot.order === parsedNumber) ? parsedNumber : currentOrder;
    setSlotPage(findPageForOrder(nextList, anchorOrder));
  };
  const handleChangeOrderInput = (value: string) => {
    setOrderText(value);
    const num = Number(value.trim());
    if (Number.isInteger(num) && visibleSlots.some((slot) => slot.order === num)) {
      setSlotPage(findPageForOrder(visibleSlots, num));
    }
  };
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    onConfirm(target.folderName, parsedNumber);
  };
  const toggleLockedLabel = FB_VIA_UI.withCountToken(showLocked ? t.reorderHideLockedBtn : t.reorderShowLockedBtn, lockedCount);
  return (
    <Modal isOpen={Boolean(target)} onClose={reordering ? () => undefined : onClose} title={t.reorderModalTitle} maxWidth={FB_VIA_UI.MODAL_XL}>
      <form onSubmit={handleSubmit} className={S.SPACE_Y_4}>
        <div className={S.DELETE_INFO_BOX}>
          <div className={S.DELETE_ROW_TOP}>
            <p className={S.DELETE_NAME}>{FB_VIA_UI.specChip(t.reorderCurrentLabel, fromLabel)}</p>
            <span className={S.COUNT_PILL}>{formatIsoDisplayDateTime(target.scheduledAt)}</span>
          </div>
          <p className={cn(S.DELETE_EMAIL, S.TRUNCATE)} title={target.title}>
            {target.title}
          </p>
        </div>
        <label className={S.FIELD}>
          <span className={S.FIELD_HEAD}>{t.reorderTargetFieldLabel}</span>
          <StudioInput
            type={FB_VIA_UI.TYPE_NUMBER}
            min={FB_VIA_SCAN.REORDER_MIN_ORDER}
            max={FB_VIA_SCAN.REORDER_MAX_ORDER}
            autoFocus
            disabled={reordering}
            value={orderText}
            onChange={(event) => handleChangeOrderInput(event.target.value)}
            placeholder={t.reorderTargetPlaceholder}
            className={PS.CONTROL}
          />
        </label>
        {allSlots.length > 0 && (
          <div className={S.FIELD}>
            <div className={S.FIELD_ROW_BETWEEN}>
              <span className={S.FIELD_HEAD}>{t.reorderQuickPickLabel}</span>
              {lockedCount > 0 && (
                <Button
                  variant={FB_VIA_UI.UNSTYLED}
                  type={FB_VIA_UI.TYPE_BUTTON}
                  aria-pressed={showLocked}
                  title={toggleLockedLabel}
                  disabled={reordering}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={handleToggleShowLocked}
                  className={cn(S.SIDEBAR_SELECT_ALL_BTN, showLocked && S.BTN_ACTIVE)}>
                  <Lock className={S.ICON_3} />
                  <span className={S.TRUNCATE}>{toggleLockedLabel}</span>
                </Button>
              )}
            </div>
            <div className={PS.REORDER_QUICK_BOX}>
              <div className={PS.REORDER_SLOTS_GRID}>
                {pagedSlots.map((slot) => {
                  const isCurrent = slot.order === currentOrder;
                  const isLocked = slot.status === FB_VIA_UI.STATUS_POSTED;
                  const isSelected = !isCurrent && !isLocked && isValidOrder && parsedNumber === slot.order;
                  const codeShort = String(slot.order).padStart(FB_VIA_SCAN.REORDER_PAD_DIGITS, "0");
                  const chipTitle = isCurrent
                    ? FB_VIA_UI.specChip(codeShort, t.reorderCurrentTag)
                    : isLocked
                      ? t.reorderLockedPostedTitle
                      : FB_VIA_UI.specChip(FB_VIA_UI.postDisplayTitle(t.postUnitPrefix, slot.order, slot.folderName), slot.title);
                  return (
                    <Button
                      key={slot.folderName}
                      variant={FB_VIA_UI.UNSTYLED}
                      type={FB_VIA_UI.TYPE_BUTTON}
                      disabled={reordering || isCurrent || isLocked}
                      aria-pressed={isSelected}
                      title={chipTitle}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => setOrderText(String(slot.order))}
                      className={cn(
                        PS.REORDER_SLOT_CHIP,
                        isSelected ? PS.REORDER_SLOT_ACTIVE : isCurrent ? PS.REORDER_SLOT_CURRENT : isLocked ? PS.REORDER_SLOT_LOCKED : PS.REORDER_SLOT_IDLE,
                      )}>
                      {isLocked ? <Lock className={S.ICON_3} /> : null}
                      <span>{isCurrent ? `${codeShort} · ${t.reorderCurrentTag}` : codeShort}</span>
                    </Button>
                  );
                })}
              </div>
              {!showLocked && selectableDraftCount === 0 && <p className={PS.REORDER_PREVIEW_NOTE}>{t.reorderNoOtherDraftsHint}</p>}
              <FacebookPaginationBar page={safeSlotPage} pageSize={FB_VIA_SCAN.REORDER_QUICK_PAGE_SIZE} totalCount={visibleSlots.length} t={t} compact onPageChange={setSlotPage} />
            </div>
          </div>
        )}
        {!trimmed || isSameOrder ? (
          <p className={S.DELETE_HINT}>{t.reorderSameOrderHint}</p>
        ) : !isValidOrder ? (
          <div className={PS.REORDER_WARN_CARD}>
            <AlertTriangle className={S.ICON_4_ROSE} />
            <span>{t.reorderInvalidOrderWarn}</span>
          </div>
        ) : isTargetPosted ? (
          <div className={PS.REORDER_WARN_CARD}>
            <AlertTriangle className={S.ICON_4_ROSE} />
            <span>{FB_VIA_UI.withReorderTokens(t.reorderTargetPostedWarn, fromLabel, toLabel)}</span>
          </div>
        ) : (
          <div className={PS.REORDER_PREVIEW_CARD}>
            <p className={PS.REORDER_PREVIEW_HEAD}>
              {isSwap ? <ArrowLeftRight className={S.ICON_3_5_PURPLE} /> : <ArrowRight className={S.ICON_3_5_PURPLE} />}
              <span>{FB_VIA_UI.withReorderTokens(isSwap ? t.reorderSwapTitle : t.reorderMoveTitle, fromLabel, toLabel)}</span>
            </p>
            <div className={PS.REORDER_PREVIEW_LINE}>
              <span>{`${fromLabel} ➔ ${toLabel}`}</span>
              <span>{FB_VIA_UI.withReorderScheduleTokens(t.reorderNewScheduleItem, toLabel, sourceNewSchedule)}</span>
            </div>
            {isSwap && (
              <div className={PS.REORDER_PREVIEW_LINE}>
                <span>{`${toLabel} ➔ ${fromLabel}`}</span>
                <span>{FB_VIA_UI.withReorderScheduleTokens(t.reorderNewScheduleItem, fromLabel, swappedNewSchedule)}</span>
              </div>
            )}
            <p className={PS.REORDER_PREVIEW_NOTE}>{t.reorderSyncBothTabsHint}</p>
          </div>
        )}
        <div className={S.MODAL_FOOTER}>
          <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.cancel} className={S.BTN} disabled={reordering} onClick={onClose}>
            <span className={S.TRUNCATE}>{t.cancel}</span>
          </Button>
          <Button
            variant={FB_VIA_UI.UNSTYLED}
            type={FB_VIA_UI.TYPE_SUBMIT}
            title={reordering ? t.working : isSwap ? t.reorderConfirmSwapBtn : t.reorderConfirmMoveBtn}
            className={cn(S.BTN, S.BTN_PRIMARY, S.BTN_PX_4)}
            disabled={!canSubmit}>
            {reordering ? <LoadingIcon className={S.ICON_3_5_SPIN} /> : <ArrowLeftRight className={S.ICON_3_5} />}
            <span className={S.TRUNCATE}>{reordering ? t.working : isSwap ? t.reorderConfirmSwapBtn : t.reorderConfirmMoveBtn}</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
}
