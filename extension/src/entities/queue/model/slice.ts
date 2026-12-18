import { PAGE_SIZE } from '@/shared/config';

/**
 * Which videos of a queue the page asks the service for (docs/extension/queues.md, section 6): by pages it is
 * `offset = size·(p−1)`, `page_size = size`; while scrolling it is `offset = 0` and `page_size = size·k`, where `k` grows by one
 * with each portion.
 */
export function queueSlice(
  scroll: boolean,
  page: number,
  portions: number,
  size = PAGE_SIZE,
): { offset: number; page_size: number } {
  return scroll
    ? { offset: 0, page_size: size * portions }
    : { offset: size * (Math.max(1, page) - 1), page_size: size };
}

/**
 * The page of the video with this place among the videos of the filters (from 0), from 1. While scrolling it is also
 * the number of portions that reach the video.
 */
export function pageOfIndex(index: number, size = PAGE_SIZE): number {
  return Math.floor(index / size) + 1;
}
