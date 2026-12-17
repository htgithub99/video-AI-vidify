import type { FC, HTMLAttributes } from "react";
import { cn } from "../../lib/utils.js";

export type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger" | "info";
export type BadgeSize = "inline" | "row";

const TONE_CLASS: Record<BadgeTone, string> = {
  neutral: "border-[var(--studio-border)] bg-[var(--studio-surface-raised)] text-[var(--studio-text-secondary)]",
  accent: "border-[var(--studio-border)] bg-[var(--studio-accent-soft)] text-[var(--studio-accent)]",
  success: "border-emerald-500/35 bg-emerald-500/15 text-emerald-400",
  warning: "border-amber-500/35 bg-amber-500/15 text-amber-400",
  danger: "border-rose-500/35 bg-rose-500/15 text-rose-400",
  info: "border-[var(--studio-border)] bg-[var(--studio-accent-soft)] text-[var(--studio-accent)]",
};

// Standardized label/badge with proper side padding; size="row" enforces 40px height for control bars.
export const Badge: FC<HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone; size?: BadgeSize }> = ({
  tone = "neutral",
  size = "inline",
  className,
  children,
  ...props
}) => (
  <span
    {...props}
    className={cn(
      "box-border inline-flex items-center justify-center gap-1.5 border font-bold leading-none whitespace-nowrap",
      size === "row" ? "ui-control-badge h-10 rounded-xl px-3.5 text-xs" : "rounded-full px-3 py-1 text-[11px]",
      TONE_CLASS[tone],
      className,
    )}
  >
    {children}
  </span>
);
