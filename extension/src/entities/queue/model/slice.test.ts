import { describe, expect, it } from 'vitest';
import { pageOfIndex, queueSlice } from './slice';

describe('queueSlice', () => {
  it('asks for a page of 50 by pages', () => {
    expect(queueSlice(false, 1, 7)).toEqual({ offset: 0, page_size: 50 });
    expect(queueSlice(false, 3, 7)).toEqual({ offset: 100, page_size: 50 });
  });

  it('asks for everything from the start while scrolling, 50 more with each portion', () => {
    expect(queueSlice(true, 3, 1)).toEqual({ offset: 0, page_size: 50 });
    expect(queueSlice(true, 3, 4)).toEqual({ offset: 0, page_size: 200 });
  });
});

describe('pageOfIndex', () => {
  it.each([
    [0, 1],
    [49, 1],
    [50, 2],
    [149, 3],
  ])('puts the video %d on page %d', (index, page) => {
    expect(pageOfIndex(index)).toBe(page);
  });
});
