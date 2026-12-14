import { Fragment, useState, type ReactNode } from "react";
import { ChevronLeft, MoreHorizontal } from "lucide-react";
import { Button } from "../../../components/ui/Button.js";
import { FB_VIA_STYLES as S, FB_VIA_UI, type FbViaTextSet } from "../../../constants/facebookVia.js";
import { cn } from "../../../lib/utils.js";
export interface FacebookChipEntry {
  key: string;
  node: ReactNode;
}
export function FacebookCollapsibleChips({
  items,
  t,
  limit = FB_VIA_UI.CHIP_PREVIEW_LIMIT,
  resetKey,
  className = S.VIA_CHIPS_LIST,
  expandedClassName = S.VIA_CHIPS_LIST_EXPANDED,
  wrapperClassName,
  primaryGroupClassName,
  overflowRowClassName,
  leading,
  trailing,
  toggleButtonClassName,
  compact = false,
  stopPropagation = false,
}: {
  items: FacebookChipEntry[];
  t: FbViaTextSet;
  limit?: number;
  resetKey?: string;
  className?: string;
  expandedClassName?: string;
  wrapperClassName?: string;
  primaryGroupClassName?: string;
  overflowRowClassName?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  toggleButtonClassName?: string;
  compact?: boolean;
  stopPropagation?: boolean;
}) {
  const [openState, setOpenState] = useState(false);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const isExpanded = resetKey !== undefined ? expandedKey === resetKey : openState;
  const hiddenCount = items.length - limit;
  const hasOverflow = hiddenCount > 0;
  const toggleLabel = isExpanded ? t.showLessChips : FB_VIA_UI.withCountToken(t.showMoreChips, hiddenCount);
  const iconClass = compact ? S.ICON_3_5 : S.ICON_4;
  const toggleButton = hasOverflow ? (
    <Button
      variant={FB_VIA_UI.UNSTYLED}
      type={FB_VIA_UI.TYPE_BUTTON}
      aria-expanded={isExpanded}
      aria-pressed={isExpanded}
      aria-label={toggleLabel}
      title={toggleLabel}
      className={cn(compact ? S.CHIP_TOGGLE_BTN_COMPACT : S.CHIP_TOGGLE_BTN, isExpanded && S.CHIP_TOGGLE_ACTIVE, toggleButtonClassName)}
      onMouseDown={(event) => {
        event.preventDefault();
        if (stopPropagation) event.stopPropagation();
      }}
      onClick={(event) => {
        if (stopPropagation) event.stopPropagation();
        if (resetKey !== undefined) {
          setExpandedKey((current) => (current === resetKey ? null : resetKey));
          return;
        }
        setOpenState((current) => !current);
      }}>
      {isExpanded ? <ChevronLeft className={iconClass} /> : <MoreHorizontal className={iconClass} />}
    </Button>
  ) : null;
  if (trailing !== undefined) {
    const primaryItems = hasOverflow ? items.slice(0, limit) : items;
    const extraItems = hasOverflow && isExpanded ? items.slice(limit) : [];
    return (
      <div className={wrapperClassName}>
        <div className={className}>
          <div className={primaryGroupClassName}>
            {leading}
            {primaryItems.map((entry) => (
              <Fragment key={entry.key}>{entry.node}</Fragment>
            ))}
            {toggleButton}
          </div>
          {trailing}
        </div>
        {extraItems.length > 0 && (
          <div className={overflowRowClassName}>
            {extraItems.map((entry) => (
              <Fragment key={entry.key}>{entry.node}</Fragment>
            ))}
          </div>
        )}
      </div>
    );
  }
  const visibleItems = hasOverflow && !isExpanded ? items.slice(0, limit) : items;
  return (
    <div className={hasOverflow && isExpanded ? expandedClassName : className}>
      {leading}
      {visibleItems.map((entry) => (
        <Fragment key={entry.key}>{entry.node}</Fragment>
      ))}
      {toggleButton}
    </div>
  );
}
