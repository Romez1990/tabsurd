import { describe, expect, it } from 'vitest';
import type { Found } from './collect';
import { numbersLine } from './numbers-line';

type Video = Extract<Found, { source: 'archive' }>;

function video(numbers: Pick<Video, 'viewCount' | 'likeCount' | 'popularity'>): Video {
  return {
    source: 'archive',
    key: 'a',
    title: 'a',
    path: 'a',
    date: 0,
    rank: 0,
    fileId: 1,
    shortcuts: [],
    thumbnailUrl: '',
    pageUrl: null,
    ...numbers,
  };
}

describe('numbersLine', () => {
  it('joins what the site gave', () => {
    expect(numbersLine(video({ viewCount: 3, likeCount: 5, popularity: 91.6 }))).toBe(
      '3 просмотра · 5 лайков · популярность 92',
    );
  });

  it('leaves out what the site did not give', () => {
    expect(numbersLine(video({ viewCount: null, likeCount: 1, popularity: null }))).toBe('1 лайк');
    expect(numbersLine(video({ viewCount: null, likeCount: null, popularity: null }))).toBe('');
  });
});
