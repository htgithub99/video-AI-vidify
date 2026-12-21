import { useEffect, type FC, type ReactNode } from "react";
import { holdInitialAppLoading, isInitialAppLoadingActive, releaseInitialAppLoading } from "../../lib/appStartupGate.js";
import { cn } from "../../lib/utils.js";
import { PageLoadingSpinner } from "../ui/Skeleton.js";

export interface PageReadyGateProps {
  pageId: string;
  ready: boolean;
  className?: string;
  children: ReactNode | (() => ReactNode);
}

// Gates page rendering until all initial async data settles so the UI unveils in one complete frame without layout jitter.
export const PageReadyGate: FC<PageReadyGateProps> = ({ pageId, ready, className, children }) => {
  const holdKey = `page-ready:${pageId}`;

  if (!ready && isInitialAppLoadingActive()) {
    holdInitialAppLoading(holdKey);
  }

  useEffect(() => {
    if (!ready) {
      holdInitialAppLoading(holdKey);
      return () => releaseInitialAppLoading(holdKey);
    }
    releaseInitialAppLoading(holdKey);
    return () => releaseInitialAppLoading(holdKey);
  }, [holdKey, ready]);

  if (!ready) {
    if (isInitialAppLoadingActive()) {
      return null;
    }
    return <PageLoadingSpinner className={cn("h-full w-full flex-1 min-h-0", className)} />;
  }

  return <>{typeof children === "function" ? children() : children}</>;
};
