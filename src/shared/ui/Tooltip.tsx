import React, { useCallback, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import _ from "lodash";
import { RUNTIME_TEXT as RT_UI } from "../../constants/runtime/ui.js";
import {
  SOURCE_TEXT_BOTTOM,
  SOURCE_TEXT_CENTER,
  SOURCE_TEXT_END,
  SOURCE_TEXT_FIXED,
  SOURCE_TEXT_LEFT,
  SOURCE_TEXT_RESIZE,
  SOURCE_TEXT_RIGHT,
  SOURCE_TEXT_SCROLL,
  SOURCE_TEXT_START,
  SOURCE_TEXT_TOP,
} from "../../constants/sourceText.js";
import { cn } from "../../lib/utils.js";
import type { ITooltipProps } from "../../types.js";

const TOOLTIP_CONFIG = {
  GAP: 8,
  VIEWPORT_MARGIN: 10,
  Z_INDEX: 999999,
  POS_TOP: SOURCE_TEXT_TOP,
  POS_BOTTOM: SOURCE_TEXT_BOTTOM,
  POS_LEFT: SOURCE_TEXT_LEFT,
  POS_RIGHT: SOURCE_TEXT_RIGHT,
  ALIGN_START: SOURCE_TEXT_START,
  ALIGN_END: SOURCE_TEXT_END,
} as const;

export const Tooltip: React.FC<ITooltipProps & { align?: "start" | "center" | "end"; className?: string }> = ({
  content,
  children,
  position = TOOLTIP_CONFIG.POS_TOP,
  align = SOURCE_TEXT_CENTER,
  className,
}) => {
  const [isVisible, setIsVisible] = useState(false);
  const [coords, setCoords] = useState<{ x: number; y: number; ready: boolean }>({ x: 0, y: 0, ready: false });
  const triggerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    const tipEl = tooltipRef.current;
    if (_.isNil(triggerEl) || _.isNil(tipEl)) return;

    const rect = triggerEl.getBoundingClientRect();
    const tipRect = tipEl.getBoundingClientRect();
    const gap = TOOLTIP_CONFIG.GAP;
    const margin = TOOLTIP_CONFIG.VIEWPORT_MARGIN;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const tipW = tipRect.width;
    const tipH = tipRect.height;

    let effectivePos = position;
    if (_.isEqual(position, TOOLTIP_CONFIG.POS_TOP) && rect.top - gap - tipH < margin && rect.bottom + gap + tipH <= vh - margin) {
      effectivePos = TOOLTIP_CONFIG.POS_BOTTOM;
    } else if (_.isEqual(position, TOOLTIP_CONFIG.POS_BOTTOM) && rect.bottom + gap + tipH > vh - margin && rect.top - gap - tipH >= margin) {
      effectivePos = TOOLTIP_CONFIG.POS_TOP;
    } else if (_.isEqual(position, TOOLTIP_CONFIG.POS_LEFT) && rect.left - gap - tipW < margin && rect.right + gap + tipW <= vw - margin) {
      effectivePos = TOOLTIP_CONFIG.POS_RIGHT;
    } else if (_.isEqual(position, TOOLTIP_CONFIG.POS_RIGHT) && rect.right + gap + tipW > vw - margin && rect.left - gap - tipW >= margin) {
      effectivePos = TOOLTIP_CONFIG.POS_LEFT;
    }

    let rawX = 0;
    let rawY = 0;
    if (_.isEqual(effectivePos, TOOLTIP_CONFIG.POS_TOP) || _.isEqual(effectivePos, TOOLTIP_CONFIG.POS_BOTTOM)) {
      rawY = _.isEqual(effectivePos, TOOLTIP_CONFIG.POS_TOP) ? rect.top - gap - tipH : rect.bottom + gap;
      rawX = _.isEqual(align, TOOLTIP_CONFIG.ALIGN_START)
        ? rect.left
        : _.isEqual(align, TOOLTIP_CONFIG.ALIGN_END)
          ? rect.right - tipW
          : rect.left + (rect.width - tipW) / 2;
    } else {
      rawY = rect.top + (rect.height - tipH) / 2;
      rawX = _.isEqual(effectivePos, TOOLTIP_CONFIG.POS_LEFT) ? rect.left - gap - tipW : rect.right + gap;
    }

    const clampedX = Math.min(Math.max(margin, rawX), Math.max(margin, vw - tipW - margin));
    const clampedY = Math.min(Math.max(margin, rawY), Math.max(margin, vh - tipH - margin));
    setCoords({ x: Math.round(clampedX), y: Math.round(clampedY), ready: true });
  }, [align, position]);

  useLayoutEffect(() => {
    if (!isVisible) {
      setCoords((prev) => (prev.ready ? { x: 0, y: 0, ready: false } : prev));
      return;
    }
    updatePosition();
    window.addEventListener(SOURCE_TEXT_SCROLL, updatePosition, true);
    window.addEventListener(SOURCE_TEXT_RESIZE, updatePosition);
    return () => {
      window.removeEventListener(SOURCE_TEXT_SCROLL, updatePosition, true);
      window.removeEventListener(SOURCE_TEXT_RESIZE, updatePosition);
    };
  }, [isVisible, updatePosition, content]);

  const hasContent = !_.isNil(content) && (!_.isString(content) || !_.isEmpty(_.trim(content)));

  return (
    <div
      ref={triggerRef}
      className={cn(RT_UI.RELATIVE_INLINE_FLEX_ITEMS_CENTER_JUSTIFY_CENTER_GROUP, className)}
      onMouseEnter={() => setIsVisible(true)}
      onMouseLeave={() => setIsVisible(false)}
    >
      {children}
      {isVisible &&
        hasContent &&
        createPortal(
          <div
            ref={tooltipRef}
            role="tooltip"
            style={{
              position: SOURCE_TEXT_FIXED,
              top: 0,
              left: 0,
              transform: `translate3d(${coords.x}px, ${coords.y}px, 0)`,
              opacity: coords.ready ? 1 : 0,
              zIndex: TOOLTIP_CONFIG.Z_INDEX,
            }}
            className="studio-tooltip-box pointer-events-none rounded-xl border px-3 py-2 text-xs font-semibold"
          >
            {content}
          </div>,
          document.body,
        )}
    </div>
  );
};
