import { PAGE_SIZE } from '@/shared/config';

/**
 * Which videos of a queue the page asks the service for (docs/extension/queues.md, section 6): by pages it is
 * `offset = 50·(p−1)`, `limit = 50`; while scrolling it is `offset = 0` and `limit = 50·k`, where `k` grows by one
 * with each portion.
 */
export function queueSlice(scroll: boolean, page: number, portions: number): { offset: number; limit: number } {
  return scroll
    ? { offset: 0, limit: PAGE_SIZE * portions }
    : { offset: PAGE_SIZE * (Math.max(1, page) - 1), limit: PAGE_SIZE };
}

/**
 * The page of the video with this place among the videos of the filters (from 0), from 1. While scrolling it is also
 * the number of portions that reach the video.
 */
export function pageOfIndex(index: number): number {
  return Math.floor(index / PAGE_SIZE) + 1;
}
