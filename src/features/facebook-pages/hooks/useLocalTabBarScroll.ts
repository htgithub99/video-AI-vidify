import { useCallback, useEffect, useRef, useState } from "react";

const ACTIVE_TAB_SELECTOR = '[aria-pressed="true"]';
const OVERFLOW_EPSILON_PX = 1;
const NEIGHBOR_PEEK_PX = 16;

const revealChildInsideTrack = (track: HTMLElement, child: HTMLElement): void => {
  const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
  if (maxScroll <= OVERFLOW_EPSILON_PX) return;

  const trackRect = track.getBoundingClientRect();
  const childRect = child.getBoundingClientRect();
  const childLeft = track.scrollLeft + (childRect.left - trackRect.left);
  const childRight = childLeft + childRect.width;

  const leftPad = child.previousElementSibling === null ? 0 : NEIGHBOR_PEEK_PX;
  const rightPad = child.nextElementSibling === null ? 0 : NEIGHBOR_PEEK_PX;

  if (childLeft - leftPad < track.scrollLeft) {
    track.scrollLeft = Math.max(0, childLeft - leftPad);
  } else if (childRight + rightPad > track.scrollLeft + track.clientWidth) {
    track.scrollLeft = Math.min(maxScroll, childRight + rightPad - track.clientWidth);
  }
};

/**
 * Provides isolated horizontal wheel scrolling and active-tab auto-reveal
 * strictly scoped to a single local tab bar DOM node without touching global UI or clicks.
 */
export function useLocalTabBarScroll(activeKey: string) {
  const [trackElement, setTrackElement] = useState<HTMLDivElement | null>(null);
  const trackElementRef = useRef<HTMLDivElement | null>(null);

  const trackRef = useCallback((node: HTMLDivElement | null) => {
    trackElementRef.current = node;
    setTrackElement(node);
  }, []);

  const revealTabElement = useCallback((element: HTMLElement | null) => {
    const track = trackElementRef.current;
    if (!track || !element) return;
    revealChildInsideTrack(track, element);
  }, []);

  const syncActiveTab = useCallback(() => {
    const track = trackElementRef.current;
    if (!track) return;
    const activeTab = track.querySelector<HTMLElement>(ACTIVE_TAB_SELECTOR);
    if (activeTab) {
      revealChildInsideTrack(track, activeTab);
    }
  }, []);

  useEffect(() => {
    if (!trackElement) return;

    syncActiveTab();

    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) return;
      const maxScroll = trackElement.scrollWidth - trackElement.clientWidth;
      if (maxScroll <= OVERFLOW_EPSILON_PX) return;

      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (delta === 0) return;

      event.preventDefault();
      trackElement.scrollLeft = Math.min(maxScroll, Math.max(0, trackElement.scrollLeft + delta));
    };

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            syncActiveTab();
          })
        : null;

    trackElement.addEventListener("wheel", handleWheel, { passive: false });
    resizeObserver?.observe(trackElement);

    return () => {
      trackElement.removeEventListener("wheel", handleWheel);
      resizeObserver?.disconnect();
    };
  }, [trackElement, syncActiveTab]);

  useEffect(() => {
    if (!trackElement) return;
    syncActiveTab();
  }, [activeKey, trackElement, syncActiveTab]);

  return { trackRef, revealTabElement };
}
