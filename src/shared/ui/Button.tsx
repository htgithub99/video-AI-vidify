import React from "react";
import _ from "lodash";
import { BUTTON_CLASS_NAME, BUTTON_SIZE_CLASS_NAME, BUTTON_VARIANT_CLASS_NAME } from "../../constants/ui.js";
import { SOURCE_TEXT_MD, SOURCE_TEXT_PRIMARY, SOURCE_TEXT_UNSTYLED } from "../../constants/sourceText.js";
import { STUDIO_UI } from "../../constants/studioTheme.js";
import { isIconOnlyButton, isStudioControlRole, studioButtonClassName, studioButtonVariant, studioControlClassName, studioIconButtonClassName } from "../../lib/studioTheme.js";
import { cn } from "../../lib/utils.js";
import type { IBaseButtonProps } from "../../types.js";
import { LoadingIcon } from "./LoadingIcon.js";

// Single source of truth for all buttons (uniform 40px height, zero layout shift during loading).
export const Button: React.FC<IBaseButtonProps> = ({
  children,
  variant = SOURCE_TEXT_PRIMARY,
  size = SOURCE_TEXT_MD,
  isLoading,
  className = "",
  disabled,
  ...props
}) => {
  const isUnstyled = variant === SOURCE_TEXT_UNSTYLED;
  const sizeStyles = isUnstyled ? "" : BUTTON_SIZE_CLASS_NAME[size];
  const variantStyles = isUnstyled ? "" : _.defaultTo(BUTTON_VARIANT_CLASS_NAME[variant], BUTTON_VARIANT_CLASS_NAME.primary);
  const finalBaseStyles = isUnstyled ? "" : BUTTON_CLASS_NAME.BASE;
  const isControl = isStudioControlRole(props.role);
  const iconOnly = !isControl && (size === "icon" || isIconOnlyButton(children));
  const buttonClassName = cn(STUDIO_UI.BUTTON, finalBaseStyles, sizeStyles, variantStyles, className, {
    [BUTTON_CLASS_NAME.LOADING]: Boolean(isLoading),
  });

  return (
    <button
      data-variant={studioButtonVariant(variant, className)}
      data-icon-only={iconOnly || undefined}
      aria-busy={Boolean(isLoading) || undefined}
      className={iconOnly ? studioIconButtonClassName(buttonClassName) : isControl ? studioControlClassName(buttonClassName) : studioButtonClassName(buttonClassName)}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <span className="relative inline-flex items-center justify-center">
          <span className="invisible inline-flex items-center justify-center gap-2 leading-none">{children}</span>
          <span className="absolute inset-0 inline-flex items-center justify-center">
            <LoadingIcon className={BUTTON_CLASS_NAME.LOADING_SPINNER} />
          </span>
        </span>
      ) : (
        children
      )}
    </button>
  );
};

export const IconButton: React.FC<Omit<IBaseButtonProps, "size">> = ({ className, variant = "outline", ...props }) => (
  <Button {...props} variant={variant} size="icon" className={cn("h-10 w-10 p-0", className)} />
);
