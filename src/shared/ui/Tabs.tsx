import { forwardRef, type HTMLAttributes } from "react";
import { STUDIO_UI as S } from "../../constants/studioTheme.js";
import { cn } from "../../lib/utils.js";
import type { IBaseButtonProps } from "../../types.js";
import { Button } from "./Button.js";

// Segmented tab bar standardized at 40px height including border.
export const StudioSegmentedControl = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => <div role={S.GROUP_ROLE} {...props} ref={ref} className={cn(S.SEGMENTED, className)} />,
);

export const StudioSegmentButton = ({
  selected,
  className,
  ...props
}: Omit<IBaseButtonProps, "variant"> & { selected: boolean }) => (
  <Button
    {...props}
    type={props.type ?? S.BUTTON_TYPE}
    variant={S.UNSTYLED}
    aria-pressed={selected}
    className={cn(S.SEGMENT, className)}
  />
);

export const SegmentedTabs = StudioSegmentedControl;
export const TabButton = StudioSegmentButton;
