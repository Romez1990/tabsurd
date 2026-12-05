import { type RefObject, useEffect } from 'react';

/** The height of a text line, for the wheel that reports its turn in lines (Firefox). */
const LINE_HEIGHT_PX = 16;

type ScrollBox = Pick<Element, 'scrollLeft' | 'scrollWidth' | 'clientWidth'>;

/** Scroll position of a horizontal strip after a turn of the wheel, or `null` when the strip does not move. */
export function wheelScrollLeft(scroller: ScrollBox, deltaX: number, deltaY: number): number | null {
  const max = scroller.scrollWidth - scroller.clientWidth;
  if (max <= 0) return null;
  const delta = Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY;
  const next = Math.max(0, Math.min(max, scroller.scrollLeft + delta));
  // At the edge the wheel goes back to the page.
  return next === scroller.scrollLeft ? null : next;
}

/** The wheel over a `Tabs` scrolls it left and right; the page does not scroll while the tabs move. */
export function useWheelScroll(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const onWheel = (event: WheelEvent) => {
      const scroller = root.querySelector('.MuiTabs-scroller');
      if (!scroller) return;
      const scale = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_HEIGHT_PX : 1;
      const next = wheelScrollLeft(scroller, event.deltaX * scale, event.deltaY * scale);
      if (next === null) return;
      event.preventDefault();
      scroller.scrollLeft = next;
    };
    // React's `onWheel` is passive and cannot keep the page from scrolling.
    root.addEventListener('wheel', onWheel, { passive: false });
    return () => root.removeEventListener('wheel', onWheel);
  }, [ref]);
}
