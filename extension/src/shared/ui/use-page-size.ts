import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { PAGE_SIZE } from '@/shared/config';

/** Keep the portion size in the current hash without adding a history entry. */
export function usePageSize(enabled = true): number {
  // The old list can receive navigation events before the router unmounts it.
  const path = useRef(location.hash.split('?')[0]);
  const hash = useSyncExternalStore(subscribe, currentHash);
  useLayoutEffect(() => {
    if (!enabled || hash !== location.hash || hash.split('?')[0] !== path.current) return;
    const next = withPageSize(location.hash);
    if (next !== location.hash) history.replaceState(history.state, '', next);
  }, [enabled, hash]);
  return pageSize(hash);
}

/** Carry the current size into a newly built list address. */
export function withPageSize(hash: string, source = hash): string {
  const size = pageSize(source);
  const at = hash.indexOf('?');
  if (at < 0) return `${hash}?page_size=${size}`;
  const query = hash
    .slice(at + 1)
    .split('&')
    .filter((part) => part && !new URLSearchParams(part).has('page_size'));
  return `${hash.slice(0, at)}?${[...query, `page_size=${size}`].join('&')}`;
}

function pageSize(hash: string): number {
  const raw = new URLSearchParams(hash.split('?')[1]).get('page_size') ?? '';
  const size = Number(raw);
  return /^\d+$/.test(raw) && Number.isSafeInteger(size) && size > 0 ? size : PAGE_SIZE;
}

function currentHash() {
  return location.hash;
}

function subscribe(update: () => void) {
  window.addEventListener('hashchange', update);
  window.addEventListener('popstate', update);
  return () => {
    window.removeEventListener('hashchange', update);
    window.removeEventListener('popstate', update);
  };
}
