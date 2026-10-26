import { useCallback, useEffect, useRef, useState } from 'react';
import { VisibleState } from './visible-state';

/**
 * State that a hidden tab does not re-render with (docs/extension/technologies.md, section 2.6.2):
 * a data hook holds its latest value in `set` and applies it with one re-render when the tab is
 * opened again. One helper for every subscribed hook, not a check of its own on each page.
 */
export function useVisibleState<T>(initial: T): [T, (next: T) => void] {
  const [value, setValue] = useState(initial);
  const state = useRef<VisibleState<T> | null>(null);
  if (state.current === null) state.current = new VisibleState<T>((next) => setValue(next));
  const set = useCallback((next: T) => state.current?.set(next), []);

  useEffect(() => {
    const onVisibility = () => state.current?.onShow();
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  return [value, set];
}
