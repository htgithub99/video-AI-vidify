import React from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { MODAL_CLASS_NAME, MODAL_SIZE_CLASS_NAME } from "../../constants/ui.js";
import { SOURCE_TEXT_BUTTON, SOURCE_TEXT_CLOSE, SOURCE_TEXT_UNSTYLED } from "../../constants/sourceText.js";
import { useBodyScrollLock } from "../../hooks/useBodyScrollLock.js";
import { cn } from "../../lib/utils.js";
import type { IBaseModalProps } from "../../types.js";
import { stopPropagation } from "../../utils/helpers.js";
import { Button } from "./Button.js";

export const Modal: React.FC<IBaseModalProps> = ({ isOpen, onClose, title, children, footer, bodyClassName, maxWidth }) => {
  useBodyScrollLock(isOpen);
  if (!isOpen) return null;
  const isFullClass = maxWidth?.startsWith(MODAL_CLASS_NAME.WIDTH_PREFIX);
  const maxWidthClass = maxWidth
    ? isFullClass
      ? maxWidth
      : MODAL_SIZE_CLASS_NAME[maxWidth] || `${MODAL_CLASS_NAME.WIDTH_PREFIX}${maxWidth}`
    : MODAL_CLASS_NAME.DEFAULT_WIDTH;

  return createPortal(
    <div className={cn(MODAL_CLASS_NAME.OVERLAY)} onClick={onClose} role="dialog" aria-modal="true">
      <div className={cn(MODAL_CLASS_NAME.CONTENT, maxWidthClass)} onClick={stopPropagation}>
        <div className={cn(MODAL_CLASS_NAME.HEADER)}>
          {title && (
            <h2 className={cn(MODAL_CLASS_NAME.TITLE)}>
              {typeof title === "string" ? (
                <span className={cn(MODAL_CLASS_NAME.TITLE_SPAN)} title={title}>
                  {title}
                </span>
              ) : (
                title
              )}
            </h2>
          )}
          <Button
            variant={SOURCE_TEXT_UNSTYLED}
            type={SOURCE_TEXT_BUTTON}
            onClick={onClose}
            aria-label={SOURCE_TEXT_CLOSE}
            className={cn(MODAL_CLASS_NAME.CLOSE_BUTTON)}
          >
            <X className={cn(MODAL_CLASS_NAME.CLOSE_ICON, "shrink-0")} />
          </Button>
        </div>
        <div className={cn(MODAL_CLASS_NAME.BODY, bodyClassName)}>{children}</div>
        {footer && <div className={cn(MODAL_CLASS_NAME.FOOTER)}>{footer}</div>}
      </div>
    </div>,
    document.body,
  );
};
