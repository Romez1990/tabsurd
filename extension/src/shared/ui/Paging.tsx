import Box from '@mui/material/Box';
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ListView } from '@/shared/config';
import { ListPanel } from './ListPanel';
import { useListPrefs } from './use-list-prefs';
import { useLoadMore } from './use-load-more';
import { usePageSize } from './use-page-size';

/**
 * Pages and scrolling for a list that is all in memory, one component for all pages
 * (docs/extension/specification.md, section 2); the list the service pages itself (the queues) uses `ListPanel`.
 */

export interface PagingOptions<T> {
  enabled?: boolean;
  position?: { attribute: string; key: (item: T) => string; filters: string };
  /** A change of this value returns to the first page: for example a new search query. */
  resetKey?: unknown;
  /** Record that must be on screen (index in the list), or -1. */
  focusIndex?: number;
  /** Page number from outside (for example in the page address): then navigation is reported to `onPageChange`. */
  page?: number;
  onPageChange?: (page: number) => void;
  /** The list has the «Строки» / «Сетка» switch; without it the view is always rows. */
  views?: boolean;
}

export interface Paging<T> {
  /** The records to draw now: the page, or everything scrolled to. */
  visible: T[];
  /** The marker of the scroll mode and the panel at the bottom: put it after the list. */
  footer: ReactNode;
  view: ListView;
  cardSize: number;
  /** `←`/`→`: another page; does nothing while the list scrolls on. */
  turnPage: (delta: number) => void;
}

/** Visible part of the list and the footer: an invisible scroll marker and a panel stuck to the window bottom. */
export function usePaging<T>(items: readonly T[], options: PagingOptions<T>): Paging<T> {
  const { resetKey, focusIndex = -1, onPageChange, views = false } = options;
  const pageSize = usePageSize(options.enabled);
  const prefs = useListPrefs();
  const [limit, setLimit] = useState(pageSize);
  const [ownPage, setOwnPage] = useState(1);
  const page = options.page ?? ownPage;
  const setPage = onPageChange ?? setOwnPage;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `resetKey` is a trigger; `options.page` only decides whether the own page is used.
  useEffect(() => {
    setLimit(pageSize);
    if (options.page === undefined) setOwnPage(1);
  }, [resetKey, pageSize]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `setPage` may be a new callback on every render; jump only when the focus changes.
  useEffect(() => {
    if (focusIndex >= 0) setPage(Math.floor(focusIndex / pageSize) + 1);
  }, [focusIndex, pageSize]);

  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(page, pages);
  const visible = prefs.scroll
    ? items.slice(0, Math.max(limit, focusIndex + 1))
    : items.slice((current - 1) * pageSize, current * pageSize);
  const position = options.position;
  const previousOrder = useRef<string[]>([]);
  const order = position ? items.map(position.key) : [];
  useListPosition(
    position?.attribute ?? '',
    [position?.filters, prefs.view, prefs.cardSize, prefs.scroll].join('|'),
    (ids) => {
      if (!position) return null;
      const indexes = new Map(items.map((item, index) => [position.key(item), index]));
      const old = previousOrder.current;
      const anchorIndex = old.indexOf(ids[0] ?? '');
      const candidates = anchorIndex < 0 ? ids : [...old.slice(anchorIndex), ...old.slice(0, anchorIndex).reverse()];
      const id = candidates.find((candidate) => indexes.has(candidate));
      const index = id === undefined ? 0 : (indexes.get(id) ?? 0);
      if (prefs.scroll) setLimit((current) => Math.max(current, pageSize * (Math.floor(index / pageSize) + 1)));
      else if (current !== Math.floor(index / pageSize) + 1) setPage(Math.floor(index / pageSize) + 1);
      return id ?? null;
    },
  );
  useLayoutEffect(() => {
    previousOrder.current = order;
  }, [order]);
  const more = useLoadMore(
    prefs.scroll && visible.length < items.length,
    () => setLimit((n) => n + pageSize),
    visible.length,
  );

  const footer = (
    <>
      {/* The invisible end of the list: when it gets close to the screen, the next portion appears. */}
      {prefs.scroll && visible.length < items.length && <Box ref={more} sx={{ height: 1 }} />}
      <ListPanel
        pageSize={pageSize}
        total={items.length}
        shown={visible.length}
        page={current}
        onPage={setPage}
        prefs={prefs}
        views={views}
      />
    </>
  );
  const turnPage = (delta: number) => {
    if (!prefs.scroll) setPage(Math.min(pages, Math.max(1, current + delta)));
  };
  return { visible, footer, view: views ? prefs.view : 'rows', cardSize: prefs.cardSize, turnPage };
}

/** Track the first visible record by stable ID, including across asynchronous list replacements. */
export function useListPosition(
  attribute: string,
  layout: string,
  locate?: (ids: string[], signal: AbortSignal) => string | null | Promise<string | null>,
) {
  const anchor = useRef<{ ids: string[]; top: number } | null>(null);
  const last = useRef(layout);
  const locateRef = useRef(locate);
  useLayoutEffect(() => {
    locateRef.current = locate;
  }, [locate]);
  useLayoutEffect(() => {
    if (!attribute) return;
    const rows = () => Array.from(document.querySelectorAll<HTMLElement>(`[${attribute}]`));
    let restoring = false;
    function remember() {
      if (restoring) return;
      const elements = rows();
      const index = elements.findIndex((el) => {
        const box = el.getBoundingClientRect();
        return box.bottom > 160 && box.top < window.innerHeight && box.height > 0;
      });
      const row = elements[index];
      if (!row) return;
      const candidates = [...elements.slice(index), ...elements.slice(0, index).reverse()];
      anchor.current = {
        ids: candidates.map((element) => element.getAttribute(attribute) ?? ''),
        top: row.getBoundingClientRect().top,
      };
    }
    let observer: MutationObserver | undefined;
    let timer: number | undefined;
    const controller = new AbortController();
    const cancel = () => {
      controller.abort();
      observer?.disconnect();
      clearTimeout(timer);
      restoring = false;
    };
    if (last.current !== layout && anchor.current) {
      const previous = anchor.current;
      restoring = true;
      const seek = locateRef.current;
      void Promise.resolve(seek ? seek(previous.ids, controller.signal) : (previous.ids[0] ?? null))
        .then((id) => {
          if (!restoring) return;
          if (!id) {
            window.scrollTo(0, 0);
            cancel();
            remember();
            return;
          }
          function restore() {
            const element = rows().find((el) => el.getAttribute(attribute) === id);
            if (element) window.scrollBy(0, element.getBoundingClientRect().top - previous.top);
          }
          observer = new MutationObserver(restore);
          observer.observe(document.body, { childList: true, subtree: true });
          timer = window.setTimeout(() => {
            cancel();
            remember();
          }, 1500);
          restore();
        })
        .catch(cancel);
    }
    last.current = layout;
    remember();
    window.addEventListener('wheel', cancel);
    window.addEventListener('scroll', remember, true);
    return () => {
      window.removeEventListener('wheel', cancel);
      window.removeEventListener('scroll', remember, true);
      cancel();
    };
  }, [attribute, layout]);
}
