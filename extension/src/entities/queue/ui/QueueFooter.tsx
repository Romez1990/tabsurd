import Box from '@mui/material/Box';
import { useLayoutEffect, useRef, useState } from 'react';
import { connectedClient, type QueueTiming } from '@/shared/api';
import { ListPanel, type ListPrefs, useListPosition, useListPrefs, useLoadMore, usePageSize } from '@/shared/ui';
import { type QueueState, queueView } from '../model/address';
import { pageOfIndex, queueSlice } from '../model/slice';

/** What a queue page needs for the slice of the queue it asks for and for the panel under the list. */
export interface QueueSlice {
  pageSize: number;
  offset: number;
  page_size: number;
  prefs: ListPrefs;
  page: number;
  setPage: (page: number, started: number) => void;
  /** `←`/`→` over `total` videos: another page; does nothing while the list scrolls on. */
  turnPage: (delta: number, total: number, started: number) => void;
  /** The scroll mode asks for one more portion. */
  more: () => void;
  /** Make the video with this place among the videos of the filters appear: its page, or enough portions. */
  show: (index: number, linked?: boolean) => void;
}

/**
 * The slice of a queue (docs/extension/queues.md, section 6): the page of the address, or the portions that the scroll
 * mode has asked for so far. Changing filters starts a new window; the saved visible record determines how far it opens.
 */
export function useQueueSlice(
  queue: 'downloads' | 'recompress',
  address: QueueState,
  setAddress: (next: QueueState) => void,
  timing: QueueTiming,
): QueueSlice {
  const prefs = useListPrefs();
  const pageSize = usePageSize();
  const view = queueView(address);
  const filters = JSON.stringify([pageSize, address.filters, view]);
  const previousFilters = useRef(address);
  const [window, setWindow] = useState({ filters, portions: 1 });
  const portions = window.filters === filters ? window.portions : 1;
  const setPortions = (change: (previous: number) => number) => {
    setWindow((previous) => ({
      filters,
      portions: change(previous.filters === filters ? previous.portions : 1),
    }));
  };
  const setPage = (page: number) => {
    const { job, ...rest } = address;
    setAddress({ ...rest, page });
  };
  function show(index: number, linked = false) {
    const page = pageOfIndex(index, pageSize);
    if (prefs.scroll) setPortions((n) => Math.max(n, page));
    else if (linked) setAddress({ ...address, page });
    else if (page !== address.page || address.job) setPage(page);
  }
  useListPosition('data-q-job', [filters, prefs.view, prefs.cardSize, prefs.scroll].join('|'), async (ids, signal) => {
    const finish = timing.locate();
    let resolved = false;
    try {
      const previous = previousFilters.current;
      const client = await connectedClient();
      if (!client || signal.aborted) return ids[0] ?? null;
      const { data } = await client.POST('/api/{queue}/selection', {
        params: { path: { queue } },
        body: {
          jobs: ids.map(Number),
          groups: [],
          filters: address.filters,
          actions: false,
          locate: true,
          anchor: ids[0] ? Number(ids[0]) : null,
          previous_filters: previous.filters,
          view,
          previous_view: queueView(previous),
        },
        signal,
      });
      if (signal.aborted || !data) return ids[0] ?? null;
      const id =
        data.nearest != null
          ? String(data.nearest)
          : ids.find((candidate) => data.positions?.[Number(candidate)] !== undefined);
      const index = id === undefined ? 0 : (data.positions?.[Number(id)] ?? 0);
      const page = pageOfIndex(index, pageSize);
      const changesWindow = prefs.scroll ? page > portions : page !== address.page;
      resolved = true;
      if (!finish(changesWindow)) return null;
      show(index);
      return id ?? null;
    } finally {
      if (!resolved) finish(false);
    }
  });
  useLayoutEffect(() => {
    previousFilters.current = address;
  }, [address]);
  return {
    ...queueSlice(prefs.scroll, address.page, portions, pageSize),
    pageSize,
    prefs,
    page: address.page,
    setPage(page, started) {
      if (!prefs.scroll && page !== address.page) timing.action('page', started);
      setPage(page);
    },
    turnPage(delta, total, started) {
      if (prefs.scroll) return;
      const pages = Math.max(1, Math.ceil(total / pageSize));
      const page = Math.min(pages, Math.max(1, address.page + delta));
      if (page !== address.page) timing.action('page', started);
      setPage(page);
    },
    more: () => setPortions((n) => n + 1),
    show,
  };
}

/** The end of a queue list: the marker that loads the next portion while scrolling, and the panel of the list. */
export function QueueFooter({
  slice,
  total,
  shown,
  views,
}: {
  slice: QueueSlice;
  total: number;
  shown: number;
  views?: boolean;
}) {
  const { prefs } = slice;
  const more = useLoadMore(prefs.scroll && shown < total, slice.more, shown);
  return (
    <>
      {prefs.scroll && shown < total && <Box ref={more} sx={{ height: 1 }} />}
      <ListPanel
        pageSize={slice.pageSize}
        total={total}
        shown={shown}
        page={slice.page}
        onPage={slice.setPage}
        prefs={prefs}
        views={views}
      />
    </>
  );
}
