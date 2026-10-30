import { describe, expect, it } from 'vitest';
import { isSamePage } from './player-tab';

describe('isSamePage', () => {
  it.each([
    ['https://y.com/watch?v=1', 'https://y.com/watch?v=1', true],
    ['https://y.com/watch?v=1#t=40', 'https://y.com/watch?v=1', true],
    ['https://y.com/watch?v=2', 'https://y.com/watch?v=1', false],
    [undefined, 'https://y.com/watch?v=1', false],
    ['chrome://newtab', 'https://y.com/watch?v=1', false],
  ])('compares %s with %s without the hash', (tabUrl, url, expected) => {
    expect(isSamePage(tabUrl, url)).toBe(expected);
  });
});
