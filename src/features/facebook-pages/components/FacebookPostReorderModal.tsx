import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AlertTriangle, ArrowLeftRight, ArrowRight, BookOpen, Check, Clock, Lock, Minus, Plus } from "lucide-react";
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
const formatOrderCode = (order: number): string => String(order).padStart(FB_VIA_SCAN.REORDER_PAD_DIGITS, "0");
const resolveSlotHasBlog = (slot: FacebookPostSummaryOption | null | undefined): boolean => {
  if (!slot) return false;
  if (typeof slot.hasBlog === "boolean") return slot.hasBlog;
  return Boolean(slot.blogTitle?.trim() || slot.blogStatus !== FB_VIA_SCAN.BLOG_UNKNOWN);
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
  const cardsScrollRef = useRef<HTMLDivElement | null>(null);
  const lastTargetKeyRef = useRef("");
  const userEditedOrderRef = useRef(false);
  const currentOrder = target?.order ?? 0;
  const orderedSlots = useMemo(
    () => [...allSlots].sort((a, b) => a.order - b.order || a.folderName.localeCompare(b.folderName, undefined, { numeric: true })),
    [allSlots],
  );
  const lockedCount = useMemo(() => orderedSlots.filter((slot) => slot.order !== currentOrder && slot.status === FB_VIA_UI.STATUS_POSTED).length, [orderedSlots, currentOrder]);
  const visibleSlots = useMemo(
    () => (showLocked ? orderedSlots : orderedSlots.filter((slot) => slot.order === currentOrder || slot.status !== FB_VIA_UI.STATUS_POSTED)),
    [orderedSlots, showLocked, currentOrder],
  );
  const selectableDraftCount = useMemo(() => orderedSlots.filter((slot) => slot.order !== currentOrder && slot.status !== FB_VIA_UI.STATUS_POSTED).length, [orderedSlots, currentOrder]);
  useEffect(() => {
    if (!target) {
      lastTargetKeyRef.current = "";
      userEditedOrderRef.current = false;
      return;
    }
    const targetIdentity = `${target.folderName}:${target.order}`;
    const isNewTarget = lastTargetKeyRef.current !== targetIdentity;
    if (isNewTarget) {
      lastTargetKeyRef.current = targetIdentity;
      userEditedOrderRef.current = false;
      setShowLocked(false);
    }
    if (!isNewTarget && userEditedOrderRef.current) return;
    const suggested = suggestDefaultTargetOrder(target.order, orderedSlots);
    setOrderText(suggested);
    const initialList = orderedSlots.filter((slot) => slot.order === target.order || slot.status !== FB_VIA_UI.STATUS_POSTED);
    setSlotPage(findPageForOrder(initialList, Number(suggested) || target.order));
  }, [target, orderedSlots]);
  const slotByOrder = useMemo(() => new Map(orderedSlots.map((slot) => [slot.order, slot] as const)), [orderedSlots]);
  if (!target) return null;
  const currentSummary = slotByOrder.get(currentOrder) ?? target;
  const sourceHasBlog = resolveSlotHasBlog(currentSummary);
  const currentCode = formatOrderCode(currentOrder);
  const trimmed = orderText.trim();
  const parsedNumber = /^\d+$/.test(trimmed) ? Number(trimmed) : NaN;
  const isValidOrder = Number.isInteger(parsedNumber) && parsedNumber >= FB_VIA_SCAN.REORDER_MIN_ORDER && parsedNumber <= FB_VIA_SCAN.REORDER_MAX_ORDER;
  const isSameOrder = isValidOrder && parsedNumber === currentOrder;
  const occupiedSlot = isValidOrder && !isSameOrder ? slotByOrder.get(parsedNumber) ?? null : null;
  const targetHasBlog = resolveSlotHasBlog(occupiedSlot);
  const isTargetPosted = Boolean(occupiedSlot && occupiedSlot.status === FB_VIA_UI.STATUS_POSTED);
  const isSwap = Boolean(occupiedSlot && !isTargetPosted);
  const canSubmit = isValidOrder && !isSameOrder && !isTargetPosted && !reordering;
  const targetCode = isValidOrder ? formatOrderCode(parsedNumber) : "";
  const toLabel = isValidOrder ? FB_VIA_UI.postDisplayTitle(t.postUnitPrefix, parsedNumber, String(parsedNumber)) : "";
  const fromLabel = FB_VIA_UI.postDisplayTitle(t.postUnitPrefix, currentOrder, target.folderName);
  const sourceNewSchedule = isValidOrder
    ? isSwap && occupiedSlot?.scheduledAt
      ? formatIsoDisplayDateTime(occupiedSlot.scheduledAt)
      : computeSlotDisplaySchedule(schedule, parsedNumber)
    : "";
  const swappedNewSchedule = isSwap
    ? currentSummary.scheduledAt
      ? formatIsoDisplayDateTime(currentSummary.scheduledAt)
      : computeSlotDisplaySchedule(schedule, currentOrder)
    : "";
  const { page: safeSlotPage, start: slotStart, end: slotEnd } = getPagination(visibleSlots.length, slotPage, FB_VIA_SCAN.REORDER_QUICK_PAGE_SIZE);
  const pagedSlots = visibleSlots.slice(slotStart, slotEnd);
  const applyOrderNumber = (nextOrder: number) => {
    const clamped = Math.min(FB_VIA_SCAN.REORDER_MAX_ORDER, Math.max(FB_VIA_SCAN.REORDER_MIN_ORDER, nextOrder));
    userEditedOrderRef.current = true;
    setOrderText(String(clamped));
    if (visibleSlots.some((slot) => slot.order === clamped)) {
      setSlotPage(findPageForOrder(visibleSlots, clamped));
    }
  };
  const handleStepDelta = (delta: number) => {
    const base = isValidOrder ? parsedNumber : currentOrder;
    let candidate = Math.min(FB_VIA_SCAN.REORDER_MAX_ORDER, Math.max(FB_VIA_SCAN.REORDER_MIN_ORDER, base + delta));
    while (candidate > FB_VIA_SCAN.REORDER_MIN_ORDER && candidate < FB_VIA_SCAN.REORDER_MAX_ORDER) {
      const slot = slotByOrder.get(candidate);
      if (candidate !== currentOrder && (!slot || showLocked || slot.status !== FB_VIA_UI.STATUS_POSTED)) break;
      const nextTry = candidate + delta;
      if (nextTry < FB_VIA_SCAN.REORDER_MIN_ORDER || nextTry > FB_VIA_SCAN.REORDER_MAX_ORDER) break;
      candidate = nextTry;
    }
    applyOrderNumber(candidate);
  };
  const handleToggleShowLocked = () => {
    const nextShow = !showLocked;
    setShowLocked(nextShow);
    const nextList = nextShow ? orderedSlots : orderedSlots.filter((slot) => slot.order === currentOrder || slot.status !== FB_VIA_UI.STATUS_POSTED);
    const anchorOrder = isValidOrder && nextList.some((slot) => slot.order === parsedNumber) ? parsedNumber : currentOrder;
    setSlotPage(findPageForOrder(nextList, anchorOrder));
  };
  const handleChangeOrderInput = (value: string) => {
    const digitsOnly = value.replace(/[^\d]/g, "").slice(0, 3);
    userEditedOrderRef.current = true;
    setOrderText(digitsOnly);
    const num = digitsOnly ? Number(digitsOnly) : NaN;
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
    <Modal
      isOpen={Boolean(target)}
      onClose={reordering ? () => undefined : onClose}
      maxWidth={FB_VIA_UI.MODAL_2XL}
      title={
        <div className={S.MODAL_TITLE_WRAP}>
          <div className={S.MODAL_TITLE_ICON}>
            <ArrowLeftRight className={S.ICON_4} />
          </div>
          <div className={S.MIN_W_0_LEFT}>
            <span className={S.MODAL_TITLE_TEXT}>{t.reorderModalTitle}</span>
            <p className={S.MODAL_TITLE_SUB}>{t.reorderModalSubtitle}</p>
          </div>
        </div>
      }>
      <form onSubmit={handleSubmit} className={S.MODAL_FORM_SHELL}>
        <div className={S.MODAL_SCROLL_BODY}>
          <div className={PS.REORDER_COMPARE_GRID}>
            <div className={PS.REORDER_COMPARE_CARD_SOURCE}>
              <div className={PS.REORDER_CARD_HEAD}>
                <div className={PS.REORDER_CARD_BADGES}>
                  <span className={PS.REORDER_BADGE_SOURCE}>{`#${currentCode} · ${t.reorderCurrentTag}`}</span>
                  {sourceHasBlog ? (
                    <span className={PS.REORDER_BADGE_WEB}>
                      <BookOpen className={S.ICON_3} />
                      <span>{t.reorderHasWebTag}</span>
                    </span>
                  ) : (
                    <span className={PS.REORDER_BADGE_NO_LINK}>{t.reorderNoWebTag}</span>
                  )}
                </div>
                <span className={PS.REORDER_TIME_META}>
                  <Clock className={S.ICON_3} />
                  <span>{formatIsoDisplayDateTime(currentSummary.scheduledAt)}</span>
                </span>
              </div>
              <p className={PS.REORDER_CARD_TITLE} title={currentSummary.title}>
                {currentSummary.title}
              </p>
              <div className={PS.REORDER_NEXT_BAR_SOURCE}>
                {canSubmit ? (
                  <>
                    <span>{FB_VIA_UI.withReorderScheduleTokens(t.reorderMoveToShort, targetCode, sourceNewSchedule)}</span>
                    <span className={S.TRUNCATE}>{FB_VIA_UI.withReorderScheduleTokens(t.reorderNewTimeShort, targetCode, sourceNewSchedule)}</span>
                  </>
                ) : (
                  <span className={S.TRUNCATE}>{t.reorderKeepingCurrentHint}</span>
                )}
              </div>
            </div>
            <div className={PS.REORDER_COMPARE_CONNECTOR}>
              <div className={PS.REORDER_COMPARE_ICON_PILL}>{isSwap || !canSubmit ? <ArrowLeftRight className={S.ICON_3_5} /> : <ArrowRight className={S.ICON_3_5} />}</div>
            </div>
            {!trimmed || isSameOrder ? (
              <div className={PS.REORDER_COMPARE_CARD_IDLE}>
                <p className={PS.REORDER_CARD_HINT}>{t.reorderSameOrderHint}</p>
              </div>
            ) : !isValidOrder ? (
              <div className={PS.REORDER_COMPARE_CARD_WARN}>
                <div className={PS.REORDER_CARD_BADGES}>
                  <AlertTriangle className={S.ICON_4_ROSE} />
                  <span className={PS.REORDER_WARN_TEXT}>{t.reorderInvalidOrderWarn}</span>
                </div>
              </div>
            ) : isTargetPosted && occupiedSlot ? (
              <div className={PS.REORDER_COMPARE_CARD_WARN}>
                <div className={PS.REORDER_CARD_HEAD}>
                  <span className={PS.REORDER_SLOT_CODE_LOCKED}>{`#${targetCode}`}</span>
                  <span className={PS.REORDER_TIME_META}>
                    <Lock className={S.ICON_3} />
                    <span>{t.statusPosted}</span>
                  </span>
                </div>
                <p className={PS.REORDER_WARN_TEXT}>{FB_VIA_UI.withReorderTokens(t.reorderTargetPostedWarn, fromLabel, toLabel)}</p>
              </div>
            ) : isSwap && occupiedSlot ? (
              <div className={PS.REORDER_COMPARE_CARD_TARGET_SWAP}>
                <div className={PS.REORDER_CARD_HEAD}>
                  <div className={PS.REORDER_CARD_BADGES}>
                    <span className={PS.REORDER_BADGE_TARGET}>{`#${targetCode} · ${t.reorderSwapBadgeTag}`}</span>
                    {targetHasBlog ? (
                      <span className={PS.REORDER_BADGE_WEB}>
                        <BookOpen className={S.ICON_3} />
                        <span>{t.reorderHasWebTag}</span>
                      </span>
                    ) : (
                      <span className={PS.REORDER_BADGE_NO_LINK}>{t.reorderNoWebTag}</span>
                    )}
                  </div>
                  <span className={PS.REORDER_TIME_META}>
                    <Clock className={S.ICON_3} />
                    <span>{formatIsoDisplayDateTime(occupiedSlot.scheduledAt)}</span>
                  </span>
                </div>
                <p className={PS.REORDER_CARD_TITLE} title={occupiedSlot.title}>
                  {occupiedSlot.title}
                </p>
                <div className={PS.REORDER_NEXT_BAR_TARGET}>
                  <span>{FB_VIA_UI.withReorderScheduleTokens(t.reorderSwapBackShort, currentCode, swappedNewSchedule)}</span>
                  <span className={S.TRUNCATE}>{FB_VIA_UI.withReorderScheduleTokens(t.reorderNewTimeShort, currentCode, swappedNewSchedule)}</span>
                </div>
              </div>
            ) : (
              <div className={PS.REORDER_COMPARE_CARD_TARGET_MOVE}>
                <div className={PS.REORDER_CARD_HEAD}>
                  <span className={PS.REORDER_BADGE_MOVE}>{`#${targetCode} · ${t.reorderEmptySlotTag}`}</span>
                </div>
                <p className={PS.REORDER_CARD_HINT}>{t.reorderEmptySlotDesc}</p>
                <div className={PS.REORDER_NEXT_BAR_TARGET}>
                  <span className={S.TRUNCATE}>{FB_VIA_UI.withReorderScheduleTokens(t.reorderNewTimeShort, targetCode, sourceNewSchedule)}</span>
                </div>
              </div>
            )}
          </div>
          <div className={PS.REORDER_SYNC_STRIP}>
            <BookOpen className={S.ICON_3_5_PURPLE_SHRINK} />
            <span>{t.reorderSyncStripText}</span>
          </div>
          <div className={PS.REORDER_QUICK_BOX}>
            <div className={PS.REORDER_TOOLBAR_ROW}>
              <div className={PS.REORDER_TOOLBAR_LEFT}>
                <span className={S.FIELD_HEAD}>{t.reorderQuickPickLabel}</span>
                <span className={S.COUNT_PILL}>{selectableDraftCount}</span>
              </div>
              <div className={PS.REORDER_TOOLBAR_RIGHT}>
                {lockedCount > 0 && (
                  <Button
                    variant={FB_VIA_UI.UNSTYLED}
                    type={FB_VIA_UI.TYPE_BUTTON}
                    aria-pressed={showLocked}
                    title={toggleLockedLabel}
                    disabled={reordering}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={handleToggleShowLocked}
                    className={cn(S.SIDEBAR_SELECT_ALL_BTN, "!h-8 !min-h-[32px] !max-h-[32px] px-2.5", showLocked && S.BTN_ACTIVE)}>
                    <Lock className={S.ICON_3} />
                    <span className={S.TRUNCATE}>{toggleLockedLabel}</span>
                  </Button>
                )}
                <div className={PS.REORDER_STEPPER_WRAP}>
                  <span className={PS.REORDER_STEPPER_LABEL}>{FB_VIA_UI.withColon(t.reorderTargetCompactLabel)}</span>
                  <Button
                    variant={FB_VIA_UI.UNSTYLED}
                    type={FB_VIA_UI.TYPE_BUTTON}
                    title={t.reorderStepDownAria}
                    aria-label={t.reorderStepDownAria}
                    disabled={reordering || (isValidOrder && parsedNumber <= FB_VIA_SCAN.REORDER_MIN_ORDER)}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => handleStepDelta(-1)}
                    className={PS.REORDER_STEPPER_BTN}>
                    <Minus className={S.ICON_3} />
                  </Button>
                  <StudioInput
                    type={FB_VIA_UI.TYPE_TEXT}
                    inputMode={FB_VIA_UI.INPUT_MODE_NUMERIC}
                    aria-label={t.reorderTargetFieldLabel}
                    disabled={reordering}
                    value={orderText}
                    onChange={(event) => handleChangeOrderInput(event.target.value)}
                    placeholder={t.reorderTargetPlaceholder}
                    className={PS.REORDER_STEPPER_INPUT}
                  />
                  <Button
                    variant={FB_VIA_UI.UNSTYLED}
                    type={FB_VIA_UI.TYPE_BUTTON}
                    title={t.reorderStepUpAria}
                    aria-label={t.reorderStepUpAria}
                    disabled={reordering || (isValidOrder && parsedNumber >= FB_VIA_SCAN.REORDER_MAX_ORDER)}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => handleStepDelta(1)}
                    className={PS.REORDER_STEPPER_BTN}>
                    <Plus className={S.ICON_3} />
                  </Button>
                </div>
              </div>
            </div>
            {pagedSlots.length > 0 ? (
              <div ref={cardsScrollRef} className={PS.REORDER_CARDS_SCROLL}>
                <div className={PS.REORDER_CARDS_GRID}>
                {pagedSlots.map((slot) => {
                  const isCurrent = slot.order === currentOrder;
                  const isLocked = slot.status === FB_VIA_UI.STATUS_POSTED;
                  const isSelected = !isCurrent && !isLocked && isValidOrder && parsedNumber === slot.order;
                  const codeShort = formatOrderCode(slot.order);
                  const slotHasBlog = resolveSlotHasBlog(slot);
                  const slotTitle = isCurrent
                    ? FB_VIA_UI.specChip(codeShort, t.reorderCurrentTag)
                    : isLocked
                      ? t.reorderLockedPostedTitle
                      : FB_VIA_UI.specChip(FB_VIA_UI.postDisplayTitle(t.postUnitPrefix, slot.order, slot.folderName), slot.title);
                  const slotDisabled = reordering || isCurrent || isLocked;
                  return (
                    <div
                      key={slot.folderName}
                      role={FB_VIA_UI.ROLE_RADIO}
                      aria-checked={isSelected}
                      aria-disabled={slotDisabled}
                      tabIndex={slotDisabled ? -1 : 0}
                      title={slotTitle}
                      onClick={() => {
                        if (!slotDisabled) applyOrderNumber(slot.order);
                      }}
                      onKeyDown={(event) => {
                        if (!slotDisabled && (event.key === FB_VIA_UI.KEY_ENTER || event.key === FB_VIA_UI.KEY_SPACE)) {
                          event.preventDefault();
                          applyOrderNumber(slot.order);
                        }
                      }}
                      className={cn(
                        PS.REORDER_SLOT_CARD_BASE,
                        slotDisabled && PS.REORDER_SLOT_CARD_DISABLED,
                        isSelected ? PS.REORDER_SLOT_CARD_ACTIVE : isCurrent ? PS.REORDER_SLOT_CARD_CURRENT : isLocked ? PS.REORDER_SLOT_CARD_LOCKED : PS.REORDER_SLOT_CARD_IDLE,
                      )}>
                      <span
                        className={cn(
                          PS.REORDER_SLOT_CODE_BASE,
                          isSelected ? PS.REORDER_SLOT_CODE_ACTIVE : isCurrent ? PS.REORDER_SLOT_CODE_CURRENT : isLocked ? PS.REORDER_SLOT_CODE_LOCKED : PS.REORDER_SLOT_CODE_IDLE,
                        )}>
                        {codeShort}
                      </span>
                      <div className={PS.REORDER_SLOT_MAIN}>
                        <div className={PS.REORDER_SLOT_TOP}>
                          <span className={isLocked ? PS.REORDER_SLOT_TITLE_LOCKED : PS.REORDER_SLOT_TITLE}>{slot.title}</span>
                          {isCurrent ? (
                            <span className={PS.REORDER_SLOT_TAG_CURRENT}>{t.reorderCurrentTag}</span>
                          ) : isLocked ? (
                            <Lock className={S.ICON_3_SLATE} />
                          ) : isSelected ? (
                            <Check className={S.ICON_3_5_COPIED} />
                          ) : null}
                        </div>
                        <div className={PS.REORDER_SLOT_SUB}>
                          <span className={PS.REORDER_TIME_META}>
                            <Clock className={S.ICON_3} />
                            <span>{formatIsoDisplayDateTime(slot.scheduledAt)}</span>
                          </span>
                          {slotHasBlog ? (
                            <span className={PS.REORDER_BADGE_WEB}>
                              <BookOpen className={S.ICON_3} />
                              <span>{t.reorderHasWebTag}</span>
                            </span>
                          ) : (
                            <span className={PS.REORDER_BADGE_NO_LINK}>{t.reorderNoWebTag}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                </div>
              </div>
            ) : null}
            {!showLocked && selectableDraftCount === 0 && <p className={PS.REORDER_PREVIEW_NOTE}>{t.reorderNoOtherDraftsHint}</p>}
            <FacebookPaginationBar
              page={safeSlotPage}
              pageSize={FB_VIA_SCAN.REORDER_QUICK_PAGE_SIZE}
              totalCount={visibleSlots.length}
              t={t}
              compact
              onPageChange={(nextPage) => {
                setSlotPage(nextPage);
                cardsScrollRef.current?.scrollTo({ top: 0 });
              }}
            />
          </div>
        </div>
        <div className={S.MODAL_PINNED_FOOTER}>
          <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.cancel} className={S.BTN} disabled={reordering} onClick={onClose}>
            <span className={S.TRUNCATE}>{t.cancel}</span>
          </Button>
          <Button
            variant={FB_VIA_UI.UNSTYLED}
            type={FB_VIA_UI.TYPE_SUBMIT}
            title={reordering ? t.working : isSwap ? t.reorderConfirmSwapBtn : t.reorderConfirmMoveBtn}
            className={cn(S.BTN, S.BTN_PRIMARY, S.BTN_SAVE_MODAL)}
            disabled={!canSubmit}>
            {reordering ? <LoadingIcon className={S.ICON_3_5_SPIN} /> : <ArrowLeftRight className={S.ICON_3_5} />}
            <span className={S.TRUNCATE}>{reordering ? t.working : isSwap ? t.reorderConfirmSwapBtn : t.reorderConfirmMoveBtn}</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
}
