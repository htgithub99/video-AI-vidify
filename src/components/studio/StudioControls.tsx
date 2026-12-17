import { Film, FolderOpen, Sparkles, Square, type LucideIcon } from "lucide-react";
import { type FC, type SelectHTMLAttributes, useEffect, useId, useState } from "react";
import { MOTION_TEXT_PRIMARY, MOTION_TEXT_SYMBOL } from "../../constants/runtime/textValues.js";
import { MOTION_STORY_CONFIG } from "../../constants/studioConfig.js";
import { cn } from "../../lib/utils.js";
import { Button, LoadingIcon, StudioSelect } from "../../shared/ui/index.js";
import { formatMotionProgress, formatSeconds } from "./studioApi.js";
import { MOTION_STYLES } from "./studioStyles.js";

export const StepHeader: FC<{
  n: string;
  icon: typeof Film;
  title: string;
  badge?: string;
  hint?: React.ReactNode;
  right?: React.ReactNode;
}> = ({ n, icon: Icon, title, badge, hint, right }) => (
  <div className={MOTION_STYLES.FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN_BORDER_B_BORDER_SLATE_800_PB_3_FLEX_WRAP}>
    <div className={MOTION_STYLES.FLEX_ITEMS_CENTER_GAP_2_5_MIN_W_0}>
      <div className={MOTION_STYLES.W_8_H_8_ROUNDED_LG_BG_GRADIENT_TO_TR_FROM_PURPLE_500_TO_PINK_600_P_0_5}>
        <div className={MOTION_STYLES.W_FULL_H_FULL_BG_SLATE_955_ROUNDED_6PX_FLEX_ITEMS_CENTER_JUSTIFY_CENTER}>
          <Icon className={MOTION_STYLES.W_4_H_4_TEXT_PURPLE_400} />
        </div>
      </div>
      <div className={MOTION_STYLES.FLEX_ITEMS_CENTER_GAP_2_FLEX_WRAP}>
        <span className={MOTION_STYLES.W_5_H_5_ROUNDED_LG_BG_PURPLE_500_15_BORDER_BORDER_PURPLE_500_30_TEXT_PURPLE_400}>{n}</span>
        <h2 className={MOTION_STYLES.TEXT_XS_FONT_BOLD_UPPERCASE_TRACKING_WIDER_TEXT_SLATE_100_FONT_MONO_FLEX}>{title}</h2>
        {badge && <span className={MOTION_STYLES.PX_2_PY_0_5_ROUNDED_FULL_BG_PURPLE_500_15_BORDER_BORDER_PURPLE_500_30_TEXT_PURPLE_300}>{badge}</span>}
        {hint}
      </div>
    </div>
    {right && <div className={MOTION_STYLES.FLEX_ITEMS_CENTER_GAP_2}>{right}</div>}
  </div>
);

export const ChipButton: FC<{
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
  className?: string;
}> = ({ active, onClick, children, disabled, className }) => (
  <Button
    variant={active ? "primary" : "outline"}
    disabled={disabled}
    onClick={onClick}
    className={cn("box-border h-10 min-w-0 px-2.5 text-xs font-bold", className)}
  >
    {typeof children === "string" || typeof children === "number" ? (
      <span className="min-w-0 truncate">{children}</span>
    ) : (
      children
    )}
  </Button>
);

export const ActionBtn: FC<{
  onClick: () => void;
  disabled?: boolean;
  busy?: boolean;
  icon: typeof Film;
  children: React.ReactNode;
  className?: string;
  title?: string;
  variant?: "primary" | "secondary" | "danger";
}> = ({ onClick, disabled, busy, icon: Icon, children, className, title, variant = MOTION_TEXT_PRIMARY }) => (
  <Button
    variant={variant}
    onClick={onClick}
    disabled={disabled}
    isLoading={busy}
    title={title}
    className={cn("box-border h-10 px-4 text-xs font-bold", className)}
  >
    <Icon className="h-4 w-4 shrink-0" />
    <span className="truncate">{children}</span>
  </Button>
);

export const StopBtn: FC<{
  onClick: () => void;
  label: string;
  stopping?: boolean;
  className?: string;
}> = ({ onClick, label, stopping, className }) => (
  <Button
    variant="danger"
    onClick={onClick}
    isLoading={stopping}
    {...{ [MOTION_STORY_CONFIG.BUSY_ALLOW_ATTR]: true }}
    className={cn("box-border h-10 px-4 text-xs font-bold", className)}
  >
    <Square className="h-3.5 w-3.5 fill-current" />
    <span>{label}</span>
  </Button>
);

export const ElapsedLine: FC<{ since: number; label: string; suffix: string }> = ({ since, label, suffix }) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className={MOTION_STYLES.ELAPSED_ROW}>
      <MotionLoadingIcon className={MOTION_STYLES.W_3_5_H_3_5_ANIMATE_SPIN_TEXT_PURPLE_400_SHRINK_0} />
      <span className={MOTION_STYLES.ELAPSED_LABEL} title={label}>
        {label}
        {MOTION_TEXT_SYMBOL}
      </span>
      <span className={MOTION_STYLES.ELAPSED_TIME}>
        {suffix} {formatSeconds((now - since) / 1000)}
      </span>
    </div>
  );
};

export const MotionProgressBar: FC<{ progress?: number; minimum?: number; className?: string; animated?: boolean }> = ({
  progress,
  minimum = 0,
  className,
  animated = true,
}) => (
  <div className={cn(MOTION_STYLES.ROUNDED_FULL_BG_SLATE_800_OVERFLOW_HIDDEN, className)}>
    <div
      className={
        animated
          ? MOTION_STYLES.H_FULL_BG_GRADIENT_TO_R_FROM_PURPLE_500_VIA_PINK_500_TO_PURPLE_500_ROUNDED_FULL_ANIMATE_PULSE
          : MOTION_STYLES.H_FULL_BG_GRADIENT_TO_R_FROM_PURPLE_500_VIA_FUCHSIA_500_TO_PINK_500_TRANSITION_ALL_DURATION_300
      }
      style={{ width: formatMotionProgress(progress, minimum) }}
    />
  </div>
);

export const MOTION_LOADING_GLYPH = Sparkles;

export const MotionLoadingIcon: FC<{ className?: string }> = ({
  className = MOTION_STYLES.W_4_H_4_ANIMATE_SPIN_TEXT_PURPLE_400_SHRINK_0,
}) => <LoadingIcon className={className} />;

export const MotionPickButton: FC<{
  label: React.ReactNode;
  loading?: boolean;
  disabled?: boolean;
  onClick: () => void;
  className: string;
  icon?: LucideIcon;
  id?: string;
}> = ({ label, loading = false, disabled = false, onClick, className, icon: Icon = FolderOpen, id }) => (
  <Button
    id={id}
    variant="outline"
    type="button"
    onClick={onClick}
    disabled={disabled}
    isLoading={loading}
    className={cn("box-border h-10 px-3.5 text-xs font-bold", className)}
  >
    <Icon className="h-4 w-4 shrink-0 text-amber-500" />
    <span className="truncate">{label}</span>
  </Button>
);

export const MotionSelectField: FC<
  SelectHTMLAttributes<HTMLSelectElement> & { label: React.ReactNode; wrapperClassName?: string; labelClassName?: string }
> = ({
  label,
  wrapperClassName = MOTION_STYLES.STEP1_TOGGLE_WRAPPER,
  labelClassName = MOTION_STYLES.TEXT_10PX_FONT_MONO_FONT_BOLD_TEXT_SLATE_400_UPPERCASE,
  id,
  children,
  ...props
}) => {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  return (
    <div className={wrapperClassName}>
      <label htmlFor={selectId} className={labelClassName}>
        {label}
      </label>
      <StudioSelect {...props} id={selectId}>
        {children}
      </StudioSelect>
    </div>
  );
};

export const MotionStatCard: FC<{
  icon: typeof Film;
  iconClassName: string;
  label: React.ReactNode;
  children: React.ReactNode;
  valueClassName?: string;
}> = ({ icon: Icon, iconClassName, label, children, valueClassName = MOTION_STYLES.TEXT_XS_FONT_BOLD_TEXT_SLATE_100_TRUNCATE }) => (
  <div className={MOTION_STYLES.BG_SLATE_955_60_BORDER_BORDER_SLATE_800_ROUNDED_XL_P_2_5_FLEX_ITEMS_CENTER}>
    <Icon className={iconClassName} />
    <div className={MOTION_STYLES.MIN_W_0}>
      <div className={MOTION_STYLES.TEXT_10PX_TEXT_SLATE_400_FONT_MONO_UPPERCASE}>{label}</div>
      <div className={valueClassName}>{children}</div>
    </div>
  </div>
);
