import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "../../../components/ui/Button.js";
import { FB_POST_STYLES as PS, FB_VIA_PARSER, FB_VIA_STYLES as S, FB_VIA_UI, type FbViaTextSet } from "../../../constants/facebookVia.js";
import { cn } from "../../../lib/utils.js";
const parseAnchorMonth = (dateKey: string): { year: number; month: number } => {
  const parts = dateKey.split(FB_VIA_UI.HYPHEN).map(Number);
  if (parts.length === 3 && parts.every(Number.isFinite)) {
    return { year: parts[0], month: parts[1] - 1 };
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() };
};
export function FacebookDatePopover({ open, anchorRef, selectedKey, isAllDates, todayKey, postCountsByDate, t, onSelect, onClose }: { open: boolean; anchorRef: RefObject<HTMLDivElement | null>; selectedKey: string; isAllDates: boolean; todayKey: string; postCountsByDate: ReadonlyMap<string, number>; t: FbViaTextSet; onSelect: (nextKey: string) => void; onClose: () => void }) {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [viewMonth, setViewMonth] = useState(() => parseAnchorMonth(selectedKey));
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  useEffect(() => {
    if (open) setViewMonth(parseAnchorMonth(selectedKey));
  }, [open, selectedKey]);
  const updatePosition = () => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const pad = FB_VIA_UI.CALENDAR_VIEWPORT_PAD;
    const width = FB_VIA_UI.CALENDAR_POPOVER_WIDTH;
    const height = FB_VIA_UI.CALENDAR_POPOVER_HEIGHT;
    const gap = FB_VIA_UI.CALENDAR_POPOVER_GAP;
    const rawLeft = rect.right - width;
    const left = Math.min(Math.max(pad, rawLeft), Math.max(pad, window.innerWidth - width - pad));
    const spaceBelow = window.innerHeight - rect.bottom - gap - pad;
    const top = spaceBelow < height && rect.top > height + gap ? Math.max(pad, rect.top - height - gap) : rect.bottom + gap;
    setCoords({ top, left });
  };
  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    window.addEventListener(FB_VIA_UI.EVENT_RESIZE, updatePosition);
    window.addEventListener(FB_VIA_UI.EVENT_SCROLL, updatePosition, true);
    return () => {
      window.removeEventListener(FB_VIA_UI.EVENT_RESIZE, updatePosition);
      window.removeEventListener(FB_VIA_UI.EVENT_SCROLL, updatePosition, true);
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target) || anchorRef.current?.contains(target)) return;
      onClose();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === FB_VIA_UI.KEY_ESCAPE) onClose();
    };
    document.addEventListener(FB_VIA_UI.EVENT_MOUSEDOWN, handleMouseDown);
    document.addEventListener(FB_VIA_UI.EVENT_KEYDOWN, handleKeyDown);
    return () => {
      document.removeEventListener(FB_VIA_UI.EVENT_MOUSEDOWN, handleMouseDown);
      document.removeEventListener(FB_VIA_UI.EVENT_KEYDOWN, handleKeyDown);
    };
  }, [open, anchorRef, onClose]);
  const weekdays = useMemo(() => t.weekdays.split(FB_VIA_PARSER.PIPE), [t.weekdays]);
  const monthNames = useMemo(() => t.months.split(FB_VIA_PARSER.PIPE), [t.months]);
  const cells = useMemo(() => {
    const firstOfMonth = new Date(viewMonth.year, viewMonth.month, 1);
    const mondayOffset = (firstOfMonth.getDay() + 6) % 7;
    const fullGrid = Array.from({ length: FB_VIA_UI.CALENDAR_GRID_CELLS }, (_, idx) => {
      const cellDate = new Date(viewMonth.year, viewMonth.month, 1 - mondayOffset + idx);
      const year = cellDate.getFullYear();
      const monthNumber = cellDate.getMonth() + 1;
      const day = cellDate.getDate();
      const key = FB_VIA_UI.dateKey(year, monthNumber, day);
      const dateLabel = FB_VIA_UI.displayOnlyDate(FB_VIA_UI.pad2(day), FB_VIA_UI.pad2(monthNumber), year);
      return { key, day, inMonth: cellDate.getMonth() === viewMonth.month, postCount: postCountsByDate.get(key) ?? 0, dateLabel };
    });
    return fullGrid.slice(FB_VIA_UI.CALENDAR_FIVE_ROW_CELLS).every((cell) => !cell.inMonth) ? fullGrid.slice(0, FB_VIA_UI.CALENDAR_FIVE_ROW_CELLS) : fullGrid;
  }, [viewMonth.year, viewMonth.month, postCountsByDate]);
  if (!open) return null;
  const shiftMonth = (delta: number) => {
    setViewMonth((current) => {
      const shifted = new Date(current.year, current.month + delta, 1);
      return { year: shifted.getFullYear(), month: shifted.getMonth() };
    });
  };
  const monthLabel = monthNames[viewMonth.month] || String(viewMonth.month + 1);
  const popoverStyle: CSSProperties = { position: FB_VIA_UI.POS_FIXED, top: FB_VIA_UI.px(coords.top), left: FB_VIA_UI.px(coords.left) };
  return createPortal(
    <div ref={popoverRef} style={popoverStyle} className={PS.CAL_POPOVER} role={FB_VIA_UI.ROLE_STATUS} aria-label={t.pickDate}>
      <div className={PS.CAL_HEADER}>
        <span className={PS.CAL_MONTH_TITLE}>{FB_VIA_UI.monthYearLabel(monthLabel, viewMonth.year)}</span>
        <div className={PS.CAL_NAV_GROUP}>
          <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} aria-label={t.prevMonth} title={t.prevMonth} className={PS.CAL_NAV_BTN} onMouseDown={(event) => event.preventDefault()} onClick={() => shiftMonth(-1)}>
            <ChevronLeft className={PS.ICON_4} />
          </Button>
          <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} aria-label={t.nextMonth} title={t.nextMonth} className={PS.CAL_NAV_BTN} onMouseDown={(event) => event.preventDefault()} onClick={() => shiftMonth(1)}>
            <ChevronRight className={PS.ICON_4} />
          </Button>
        </div>
      </div>
      <div className={PS.CAL_WEEKDAYS}>
        {weekdays.map((weekday) => (
          <span key={weekday} className={PS.CAL_WEEKDAY}>
            {weekday}
          </span>
        ))}
      </div>
      <div className={PS.CAL_GRID}>
        {cells.map((cell) => {
          const isSelected = !isAllDates && cell.key === selectedKey;
          const isToday = cell.key === todayKey;
          const dayTone = isSelected ? PS.CAL_DAY_SELECTED : isToday ? PS.CAL_DAY_TODAY : cell.inMonth ? PS.CAL_DAY_IN_MONTH : PS.CAL_DAY_OUTSIDE;
          return (
            <Button
              key={cell.key}
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              aria-pressed={isSelected}
              title={FB_VIA_UI.dateCellTitle(cell.dateLabel, cell.postCount, t.postCount)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                onSelect(cell.key);
                onClose();
              }}
              className={cn(PS.CAL_DAY_BASE, dayTone, isSelected && S.BTN_ACTIVE)}>
              <span>{cell.day}</span>
              {cell.postCount > 0 && <span className={cn(PS.CAL_DOT_BASE, isSelected ? PS.CAL_DOT_SELECTED : PS.CAL_DOT_DEFAULT)} />}
            </Button>
          );
        })}
      </div>
      <div className={PS.CAL_FOOTER}>
        <Button
          variant={FB_VIA_UI.UNSTYLED}
          type={FB_VIA_UI.TYPE_BUTTON}
          aria-pressed={isAllDates}
          title={t.filterAllDates}
          className={cn(PS.CAL_FOOTER_CLEAR, isAllDates && S.BTN_ACTIVE)}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            onSelect(FB_VIA_UI.FILTER_ALL);
            onClose();
          }}>
          <span className={S.TRUNCATE}>{t.filterAllDates}</span>
        </Button>
        <Button
          variant={FB_VIA_UI.UNSTYLED}
          type={FB_VIA_UI.TYPE_BUTTON}
          aria-pressed={!isAllDates && selectedKey === todayKey}
          title={t.filterToday}
          className={cn(PS.CAL_FOOTER_TODAY, !isAllDates && selectedKey === todayKey && S.BTN_ACTIVE)}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            onSelect(todayKey);
            onClose();
          }}>
          <span className={S.TRUNCATE}>{t.filterToday}</span>
        </Button>
      </div>
    </div>,
    document.body,
  );
}
