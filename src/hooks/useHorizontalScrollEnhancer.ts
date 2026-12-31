import { useEffect } from "react";

const HORIZONTAL_SCROLL_SELECTOR = [
  ".fb-segmented-bar",
  ".studio-segmented",
  "[data-horizontal-scroll]",
  '[class*="overflow-x-auto"]',
].join(",");

const SEGMENTED_BAR_SELECTOR = ".fb-segmented-bar, .studio-segmented, [data-horizontal-scroll]";
const ACTIVE_SEGMENT_SELECTOR = '[aria-pressed="true"], .fb-action-btn-active';

const DRAG_THRESHOLD_PX = 5;
const EDGE_CLEARANCE_PX = 16;

const findHorizontalContainer = (target: EventTarget | null): HTMLElement | null => {
  if (!(target instanceof Element)) return null;
  const candidate = target.closest(HORIZONTAL_SCROLL_SELECTOR);
  if (!(candidate instanceof HTMLElement)) return null;
  return candidate.scrollWidth > candidate.clientWidth + 1 ? candidate : null;
};

export const scrollSegmentChildIntoView = (container: HTMLElement, child: HTMLElement, smooth = true): void => {
  const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
  if (maxScroll <= 1) return;

  const containerRect = container.getBoundingClientRect();
  const childRect = child.getBoundingClientRect();
  const childLeftInScroll = container.scrollLeft + (childRect.left - containerRect.left);
  const childRightInScroll = childLeftInScroll + childRect.width;

  const isFirst = child.previousElementSibling === null;
  const isLast = child.nextElementSibling === null;
  const leftPad = isFirst ? 0 : EDGE_CLEARANCE_PX;
  const rightPad = isLast ? 0 : EDGE_CLEARANCE_PX;

  let nextScrollLeft = container.scrollLeft;
  if (childLeftInScroll - leftPad < container.scrollLeft) {
    nextScrollLeft = Math.max(0, childLeftInScroll - leftPad);
  } else if (childRightInScroll + rightPad > container.scrollLeft + container.clientWidth) {
    nextScrollLeft = Math.min(maxScroll, childRightInScroll + rightPad - container.clientWidth);
  } else {
    return;
  }

  container.scrollTo({
    left: nextScrollLeft,
    behavior: smooth ? "smooth" : "auto",
  });
};

/**
 * Enables internal horizontal scrolling inside overflowing segmented bars and strips
 * without altering their visual appearance or DOM layout:
 * 1. Vertical mouse wheel smoothly scrolls horizontally inside the box.
 * 2. Click-and-drag pans horizontally without triggering accidental tab clicks.
 * 3. Active or clicked clipped tabs smoothly scroll into full view inside the box.
 */
export function useHorizontalScrollEnhancer(): void {
  useEffect(() => {
    let activeContainer: HTMLElement | null = null;
    let startX = 0;
    let startScrollLeft = 0;
    let didDrag = false;
    let suppressClickUntil = 0;

    const syncAllActiveSegments = (smooth: boolean) => {
      document.querySelectorAll<HTMLElement>(SEGMENTED_BAR_SELECTOR).forEach((bar) => {
        if (bar.scrollWidth <= bar.clientWidth + 1) return;
        const activeChild = bar.querySelector<HTMLElement>(ACTIVE_SEGMENT_SELECTOR);
        if (activeChild) {
          scrollSegmentChildIntoView(bar, activeChild, smooth);
        }
      });
    };

    syncAllActiveSegments(false);

    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) return;
      const container = findHorizontalContainer(event.target);
      if (!container) return;

      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (delta === 0) return;

      event.preventDefault();
      container.scrollLeft += delta;
    };

    const handleMouseDown = (event: MouseEvent) => {
      if (event.button !== 0) return;
      const container = findHorizontalContainer(event.target);
      if (!container) return;

      activeContainer = container;
      startX = event.clientX;
      startScrollLeft = container.scrollLeft;
      didDrag = false;
    };

    const handleMouseMove = (event: MouseEvent) => {
      if (!activeContainer) return;
      const dx = event.clientX - startX;
      if (!didDrag && Math.abs(dx) < DRAG_THRESHOLD_PX) return;
      didDrag = true;
      activeContainer.scrollLeft = startScrollLeft - dx;
    };

    const handleMouseUp = () => {
      if (didDrag) {
        suppressClickUntil = performance.now() + 120;
      }
      activeContainer = null;
      didDrag = false;
    };

    const handleClickCapture = (event: MouseEvent) => {
      if (performance.now() < suppressClickUntil) {
        event.preventDefault();
        event.stopPropagation();
        suppressClickUntil = 0;
        return;
      }
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest("button");
      if (!(button instanceof HTMLElement)) return;
      const container = button.parentElement;
      if (
        container instanceof HTMLElement &&
        container.matches(SEGMENTED_BAR_SELECTOR) &&
        container.scrollWidth > container.clientWidth + 1
      ) {
        scrollSegmentChildIntoView(container, button, true);
      }
    };

    const observer =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver((mutations) => {
            for (const mutation of mutations) {
              if (
                mutation.type === "attributes" &&
                mutation.target instanceof HTMLElement &&
                mutation.target.matches(ACTIVE_SEGMENT_SELECTOR)
              ) {
                const parent = mutation.target.parentElement;
                if (
                  parent instanceof HTMLElement &&
                  parent.matches(SEGMENTED_BAR_SELECTOR) &&
                  parent.scrollWidth > parent.clientWidth + 1
                ) {
                  scrollSegmentChildIntoView(parent, mutation.target, true);
                }
              }
            }
          })
        : null;

    observer?.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-pressed", "class"],
    });

    window.addEventListener("wheel", handleWheel, { passive: false });
    window.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    window.addEventListener("click", handleClickCapture, true);

    return () => {
      observer?.disconnect();
      window.removeEventListener("wheel", handleWheel);
      window.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      window.removeEventListener("click", handleClickCapture, true);
    };
  }, []);
}
