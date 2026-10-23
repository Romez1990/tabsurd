import Box from '@mui/material/Box';
import { useEffect, useState } from 'react';
import { PAGE_SIZE } from '@/shared/config';
import { ListPanel, type ListPrefs, useListPrefs, useLoadMore } from '@/shared/ui';
import type { QueueState } from '../model/address';
import { pageOfIndex, queueSlice } from '../model/slice';

/** What a queue page needs for the slice of the queue it asks for and for the panel under the list. */
export interface QueueSlice {
  offset: number;
  limit: number;
  prefs: ListPrefs;
  page: number;
  setPage: (page: number) => void;
  /** `←`/`→` over `total` videos: another page; does nothing while the list scrolls on. */
  turnPage: (delta: number, total: number) => void;
  /** The scroll mode asks for one more portion. */
  more: () => void;
  /** Make the video with this place among the videos of the filters appear: its page, or enough portions. */
  show: (index: number) => void;
}

/**
 * The slice of a queue (docs/extension/queues.md, section 6): the page of the address, or the portions that the scroll
 * mode has asked for so far. Changing the filters or the mode starts the portions over.
 */
export function useQueueSlice(address: QueueState, setAddress: (next: QueueState) => void): QueueSlice {
  const prefs = useListPrefs();
  const [portions, setPortions] = useState(1);
  const filters = address.filters.join(',');
  // biome-ignore lint/correctness/useExhaustiveDependencies: the filters and the mode are triggers.
  useEffect(() => setPortions(1), [filters, prefs.scroll]);
  const setPage = (page: number) => setAddress({ ...address, page });
  return {
    ...queueSlice(prefs.scroll, address.page, portions),
    prefs,
    page: address.page,
    setPage,
    turnPage(delta, total) {
      if (prefs.scroll) return;
      const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      setPage(Math.min(pages, Math.max(1, address.page + delta)));
    },
    more: () => setPortions((n) => n + 1),
    show(index) {
      const page = pageOfIndex(index);
      if (prefs.scroll) setPortions((n) => Math.max(n, page));
      else if (page !== address.page) setPage(page);
    },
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
      <ListPanel total={total} shown={shown} page={slice.page} onPage={slice.setPage} prefs={prefs} views={views} />
    </>
  );
}
