import type { FC, ReactNode } from "react";
import { Sparkles, type LucideIcon } from "lucide-react";
import { STUDIO_UI as S } from "../../constants/studioTheme.js";
import { cn } from "../../lib/utils.js";

// Single unified circular rotating loading icon across the entire application.
export const LoadingIcon: FC<{ className?: string }> = ({ className }) => (
  <Sparkles className={cn("h-4 w-4 shrink-0 animate-spin", className)} aria-hidden={true} />
);

export const PageLoadingSpinner: FC<{ className?: string }> = ({ className }) => (
  <div className={cn("flex items-center justify-center select-none", className)}>
    <LoadingIcon className="h-7 w-7 text-violet-400" />
  </div>
);

export const StudioLoadingState: FC<{
  title: ReactNode;
  description?: ReactNode;
  icon?: LucideIcon;
  secondary?: boolean;
  className?: string;
}> = ({ title, description, secondary = false, className }) => (
  <div role={S.STATUS_ROLE} aria-live={S.POLITE_LIVE} className={cn(S.LOADING, className)}>
    <div className={cn(S.LOADING_FRAME, secondary ? S.LOADING_FRAME_SECONDARY : S.LOADING_FRAME_PRIMARY)}>
      <LoadingIcon className="h-7 w-7 text-violet-400" />
    </div>
    <div className={S.LOADING_COPY}>
      <p className={S.LOADING_TITLE}>{title}</p>
      {description && <p className={S.LOADING_DESCRIPTION}>{description}</p>}
    </div>
  </div>
);

type LoadingSkeletonProps = { className?: string };

export const DashboardSkeleton: FC<LoadingSkeletonProps> = ({ className }) => (
  <div className={cn("flex h-full min-h-[220px] w-full flex-1 items-center justify-center", className)}>
    <LoadingIcon className="h-7 w-7 text-violet-400" />
  </div>
);

export const SettingsSkeleton: FC<LoadingSkeletonProps> = ({ className }) => (
  <div className={cn("flex h-full min-h-[220px] w-full flex-1 items-center justify-center", className)}>
    <LoadingIcon className="h-7 w-7 text-violet-400" />
  </div>
);
