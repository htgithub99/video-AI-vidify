import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "../../../components/ui/Button.js";
import { StudioSelect } from "../../../components/ui/Studio.js";
import { FB_PAGE_TAB_STYLES as TS, FB_VIA_PAGINATION, FB_VIA_STYLES as S, FB_VIA_UI, type FbViaTextSet } from "../../../constants/facebookVia.js";
import { getPagination } from "../../../lib/pagination.js";
import { cn } from "../../../lib/utils.js";
export function FacebookPaginationBar({
  page,
  pageSize,
  totalCount,
  t,
  compact = false,
  hidePageSize = false,
  onPageChange,
  onPageSizeChange,
}: {
  page: number;
  pageSize: number;
  totalCount: number;
  t: FbViaTextSet;
  compact?: boolean;
  hidePageSize?: boolean;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (nextPageSize: number) => void;
}) {
  const safeSize = pageSize >= 1 ? pageSize : FB_VIA_PAGINATION.DEFAULT_PAGE_SIZE;
  const { page: safePage, pageCount, start, end, pages } = getPagination(totalCount, page, safeSize);
  const hasSizePicker = Boolean(!compact && !hidePageSize && onPageSizeChange);
  const shouldRender = pageCount > FB_VIA_PAGINATION.FIRST_PAGE || (hasSizePicker && totalCount > FB_VIA_PAGINATION.DEFAULT_PAGE_SIZE);
  if (!shouldRender || totalCount <= 0) return null;
  const displayStart = totalCount === 0 ? 0 : start + 1;
  const summaryText = FB_VIA_PAGINATION.formatRange(compact ? t.paginationCompactSummary : t.paginationRangeSummary, displayStart, end, totalCount);
  const numBtnBase = compact ? TS.PAGINATION_BTN_COMPACT : TS.PAGINATION_BTN;
  const arrowBtnBase = compact ? TS.PAGINATION_BTN_ARROW_COMPACT : TS.PAGINATION_BTN_ARROW;
  return (
    <nav aria-label={t.paginationAriaLabel} className={compact ? TS.PAGINATION_BAR_COMPACT : TS.PAGINATION_BAR}>
      <div className={TS.PAGINATION_LEFT}>
        <span className={compact ? TS.PAGINATION_SUMMARY_COMPACT : TS.PAGINATION_SUMMARY} title={summaryText}>
          {summaryText}
        </span>
        {!compact && !hidePageSize && onPageSizeChange && (
          <StudioSelect
            aria-label={t.paginationSizeAria}
            value={String(safeSize)}
            onChange={(event) => {
              const nextSize = Number(event.target.value) || FB_VIA_PAGINATION.DEFAULT_PAGE_SIZE;
              onPageSizeChange(nextSize);
              onPageChange(FB_VIA_PAGINATION.FIRST_PAGE);
            }}
            className={TS.PAGINATION_SIZE_SELECT}>
            {FB_VIA_PAGINATION.PAGE_SIZE_OPTIONS.map((option) => (
              <option key={option} value={String(option)}>
                {FB_VIA_PAGINATION.formatPageSizeOption(t.paginationSizeOption, option)}
              </option>
            ))}
          </StudioSelect>
        )}
      </div>
      <div className={TS.PAGINATION_CONTROLS}>
        <Button
          variant={FB_VIA_UI.UNSTYLED}
          type={FB_VIA_UI.TYPE_BUTTON}
          aria-label={t.paginationPrev}
          title={t.paginationPrev}
          disabled={safePage <= FB_VIA_PAGINATION.FIRST_PAGE}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => safePage > FB_VIA_PAGINATION.FIRST_PAGE && onPageChange(safePage - 1)}
          className={arrowBtnBase}>
          <ChevronLeft className={S.ICON_3_5} />
        </Button>
        {pages.map((pageNumber) => {
          const isCurrent = pageNumber === safePage;
          return (
            <Button
              key={pageNumber}
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              aria-current={isCurrent ? FB_VIA_PAGINATION.ARIA_CURRENT_PAGE : undefined}
              title={String(pageNumber)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pageNumber !== safePage && onPageChange(pageNumber)}
              className={cn(numBtnBase, isCurrent && TS.PAGINATION_BTN_ACTIVE)}>
              <span>{pageNumber}</span>
            </Button>
          );
        })}
        <Button
          variant={FB_VIA_UI.UNSTYLED}
          type={FB_VIA_UI.TYPE_BUTTON}
          aria-label={t.paginationNext}
          title={t.paginationNext}
          disabled={safePage >= pageCount}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => safePage < pageCount && onPageChange(safePage + 1)}
          className={arrowBtnBase}>
          <ChevronRight className={S.ICON_3_5} />
        </Button>
      </div>
    </nav>
  );
}
