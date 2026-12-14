import Box from '@mui/material/Box';
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { type ListView, PAGE_SIZE } from '@/shared/config';
import { ListPanel } from './ListPanel';
import { useListPrefs } from './use-list-prefs';
import { useLoadMore } from './use-load-more';

/**
 * Pages and scrolling for a list that is all in memory, one component for all pages
 * (docs/extension/specification.md, section 2); the list the service pages itself (the queues) uses `ListPanel`.
 */

export interface PagingOptions {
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
export function usePaging<T>(items: readonly T[], options: PagingOptions): Paging<T> {
  const { resetKey, focusIndex = -1, onPageChange, views = false } = options;
  const prefs = useListPrefs();
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [ownPage, setOwnPage] = useState(1);
  const page = options.page ?? ownPage;
  const setPage = onPageChange ?? setOwnPage;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `resetKey` is a trigger; `options.page` only decides whether the own page is used.
  useEffect(() => {
    setLimit(PAGE_SIZE);
    if (options.page === undefined) setOwnPage(1);
  }, [resetKey]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `setPage` may be a new callback on every render; jump only when the focus changes.
  useEffect(() => {
    if (focusIndex >= 0) setPage(Math.floor(focusIndex / PAGE_SIZE) + 1);
  }, [focusIndex]);

  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const visible = prefs.scroll
    ? items.slice(0, Math.max(limit, focusIndex + 1))
    : items.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const more = useLoadMore(
    prefs.scroll && visible.length < items.length,
    () => setLimit((n) => n + PAGE_SIZE),
    visible.length,
  );

  const footer = (
    <>
      {/* The invisible end of the list: when it gets close to the screen, the next portion appears. */}
      {prefs.scroll && visible.length < items.length && <Box ref={more} sx={{ height: 1 }} />}
      <ListPanel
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
export function useListPosition(attribute: string, layout: string) {
  const anchor = useRef<{ id: string; top: number } | null>(null);
  const last = useRef(layout);
  useLayoutEffect(() => {
    const rows = () => Array.from(document.querySelectorAll<HTMLElement>(`[${attribute}]`));
    function remember() {
      const row = rows().find((el) => {
        const box = el.getBoundingClientRect();
        return box.bottom > 160 && box.top < window.innerHeight && box.height > 0;
      });
      if (row) anchor.current = { id: row.getAttribute(attribute) ?? '', top: row.getBoundingClientRect().top };
    }
    let observer: MutationObserver | undefined;
    let timer: number | undefined;
    if (last.current !== layout && anchor.current) {
      const previous = anchor.current;
      const restore = () => {
        const element = rows().find((el) => el.getAttribute(attribute) === previous.id);
        if (element) window.scrollBy(0, element.getBoundingClientRect().top - previous.top);
      };
      observer = new MutationObserver(restore);
      observer.observe(document.body, { childList: true, subtree: true });
      timer = window.setTimeout(() => observer?.disconnect(), 1500);
      restore();
    }
    last.current = layout;
    remember();
    const manual = () => observer?.disconnect();
    window.addEventListener('wheel', manual);
    window.addEventListener('scroll', remember, true);
    return () => {
      window.removeEventListener('wheel', manual);
      window.removeEventListener('scroll', remember, true);
      observer?.disconnect();
      clearTimeout(timer);
    };
  }, [attribute, layout]);
}
