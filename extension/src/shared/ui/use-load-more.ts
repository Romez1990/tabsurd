import { type RefObject, useEffect, useRef } from 'react';

/**
 * The scroll mode of a long list (docs/extension/specification.md, section 2): the invisible marker at the end of the
 * list asks for the next portion when about one screen is left to it, not when it is already seen: in a grid the
 * marker would come in with a whole row. `grown` changes when the list grew: the marker may still be near, so it is
 * watched again.
 */
export function useLoadMore(active: boolean, onMore: () => void, grown: unknown): RefObject<HTMLDivElement | null> {
  const marker = useRef<HTMLDivElement>(null);
  const more = useRef(onMore);
  more.current = onMore;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `grown` is a trigger to watch the marker again.
  useEffect(() => {
    const element = marker.current;
    if (!active || !element) return;
    const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && more.current(), {
      rootMargin: '100% 0px',
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [active, grown]);
  return marker;
}
