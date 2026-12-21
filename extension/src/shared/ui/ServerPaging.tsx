import Box from '@mui/material/Box';
import { useEffect, useState } from 'react';
import { errorText } from '@/shared/lib';
import { ListPanel } from './ListPanel';
import { useListPrefs } from './use-list-prefs';
import { useLoadMore } from './use-load-more';
import { usePageSize } from './use-page-size';

export interface PageRequest {
  offset: number;
  page_size: number;
}

export type PageLoader<T> = (request: PageRequest, signal: AbortSignal) => Promise<{ items: T[]; total: number }>;

interface Options {
  resetKey: string;
  enabled?: boolean;
  page?: number;
  onPageChange?: (page: number) => void;
  views?: boolean;
}

/** One request per page or scroll portion. Each list owns its position, including nested groups. */
export function useServerPaging<T>(load: PageLoader<T> | null, options: Options) {
  const size = usePageSize(options.enabled);
  const prefs = useListPrefs();
  const [revision, refresh] = useState(0);
  const positionKey = JSON.stringify([options.resetKey, size, prefs.scroll]);
  const key = JSON.stringify([positionKey, revision]);
  const [position, move] = useState({ key: positionKey, page: 1 });
  const localPage = position.key === positionKey ? position.page : 1;
  const page = prefs.scroll ? localPage : (options.page ?? localPage);
  const offset = (page - 1) * size;
  const setPage = (next: number) => {
    if (!prefs.scroll && options.onPageChange) options.onPageChange(next);
    else move({ key: positionKey, page: next });
  };
  const [data, setData] = useState<{ key: string; offset: number; items: T[]; total: number }>();
  const [error, fail] = useState('');
  const active = load !== null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: resetKey identifies the query, inline loaders change on each render.
  useEffect(() => {
    fail('');
    if (!load) return;
    const controller = new AbortController();
    const { signal } = controller;
    load({ offset, page_size: size }, signal)
      .then(({ items, total }) => {
        if (signal.aborted) return;
        const pages = Math.max(1, Math.ceil(total / size));
        if (!prefs.scroll && page > pages) {
          setPage(pages);
          return;
        }
        setData((previous) => ({
          key,
          offset,
          total,
          items:
            prefs.scroll && offset && previous?.key === key ? [...previous.items.slice(0, offset), ...items] : items,
        }));
      })
      .catch((e: unknown) => {
        if (!signal.aborted) fail(errorText(e));
      });
    return () => controller.abort();
  }, [key, offset, size, active, prefs.scroll, page]);
  const current = active && data?.key === key ? data : undefined;
  const loading = active && !error && current?.offset !== offset;
  const visible = current && (prefs.scroll || !loading) ? current.items : [];
  const total = current?.total ?? 0;
  const more = prefs.scroll && !loading && !error && visible.length < total;
  const marker = useLoadMore(more, () => setPage(page + 1), visible.length);
  const footer = current && (
    <>
      {more && <Box ref={marker} sx={{ height: 1 }} />}
      <ListPanel
        pageSize={size}
        total={total}
        shown={visible.length}
        page={page}
        onPage={setPage}
        prefs={prefs}
        views={options.views}
      />
    </>
  );
  function turnPage(delta: number) {
    if (!prefs.scroll && !loading && total) setPage(Math.max(1, Math.min(page + delta, Math.ceil(total / size))));
  }
  return {
    visible,
    total,
    loading,
    error,
    footer,
    turnPage,
    view: prefs.view,
    cardSize: prefs.cardSize,
    offset: prefs.scroll ? 0 : offset,
    reload: () => {
      if (prefs.scroll) setPage(1);
      refresh((n) => n + 1);
    },
  };
}
