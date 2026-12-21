import { useEffect, useState, type FC, type ReactNode } from "react";
import { LOADING_CONFIG } from "../../constants/loading.js";
import { holdInitialAppLoading, isInitialAppLoadingActive, releaseInitialAppLoading } from "../../lib/appStartupGate.js";
import { cn } from "../../lib/utils.js";
import { PageLoadingSpinner } from "../ui/Skeleton.js";

export interface PageReadyGateProps {
  pageId: string;
  ready: boolean;
  className?: string;
  children: ReactNode | (() => ReactNode);
}

// Gates page rendering until initial async data settles (with a bounded safety timeout) so the UI never hangs on a spinner.
export const PageReadyGate: FC<PageReadyGateProps> = ({ pageId, ready, className, children }) => {
  const holdKey = `page-ready:${pageId}`;
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (ready) {
      setTimedOut(false);
      return;
    }
    const timer = setTimeout(() => {
      setTimedOut(true);
      releaseInitialAppLoading(holdKey);
    }, LOADING_CONFIG.PAGE_READY_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [holdKey, ready]);

  const effectiveReady = ready || timedOut;

  if (!effectiveReady && isInitialAppLoadingActive()) {
    holdInitialAppLoading(holdKey);
  }

  useEffect(() => {
    if (!effectiveReady) {
      holdInitialAppLoading(holdKey);
      return () => releaseInitialAppLoading(holdKey);
    }
    releaseInitialAppLoading(holdKey);
    return () => releaseInitialAppLoading(holdKey);
  }, [effectiveReady, holdKey]);

  const resolvedChildren = typeof children === "function" ? (effectiveReady ? children() : null) : children;
  const hasFallbackRenderableChildren = resolvedChildren !== null && resolvedChildren !== undefined && resolvedChildren !== false;

  if (!ready && (!timedOut || !hasFallbackRenderableChildren)) {
    if (isInitialAppLoadingActive()) {
      return null;
    }
    return <PageLoadingSpinner className={cn("h-full w-full flex-1 min-h-0", className)} />;
  }

  return <>{resolvedChildren}</>;
};
