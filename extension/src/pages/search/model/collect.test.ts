import { describe, expect, it } from 'vitest';
import { comparator, type Found, queuePage } from './collect';

const QUEUE = {
  page: '',
  request: {
    op: 'search' as const,
    query: { op: 'and' as const, items: [] },
    sort: 'relevance' as const,
    direction: 'desc' as const,
    page_size: 1,
  },
  offset: 0,
};

function video(id: number, viewCount: number | null, date = 0, rank = 0, interest: number | null = null): Found {
  return {
    source: 'archive',
    key: `archive:${id}`,
    title: String(id),
    path: String(id),
    date,
    rank,
    fileId: id,
    shortcuts: [],
    viewCount,
    likeCount: null,
    popularity: null,
    interest,
    videoId: interest === null ? null : id,
    lengthSeconds: null,
    queue: QUEUE,
    thumbnailUrl: '',
    pageUrl: null,
  };
}

function tab(id: number, date: number, rank: number): Found {
  return { source: 'closed', key: `closed:${id}`, title: String(id), url: '', date, rank };
}

function order(rows: Found[], sort: Parameters<typeof comparator>[0], direction: Parameters<typeof comparator>[1]) {
  return [...rows].sort(comparator(sort, direction)).map((row) => row.title);
}

describe('sorting of the combined list', () => {
  const rows = [video(1, 10), video(2, null, 5, 3), video(3, 300), tab(4, 9, 1), video(5, 20)];

  it('puts the rows without numbers last at any direction, by relevance', () => {
    expect(order(rows, 'views', 'desc')).toEqual(['3', '5', '1', '2', '4']);
    expect(order(rows, 'views', 'asc')).toEqual(['1', '5', '3', '2', '4']);
  });

  it('sorts by interest with the rows never watched last, by relevance', () => {
    const watched = [video(1, null, 0, 0, 5), video(2, null, 0, 3), video(3, null, 0, 0, 50), tab(4, 0, 1)];
    expect(order(watched, 'interest', 'desc')).toEqual(['3', '1', '2', '4']);
    expect(order(watched, 'interest', 'asc')).toEqual(['1', '3', '2', '4']);
  });

  it('reverses the date and the relevance as a whole', () => {
    const dated = [tab(1, 1, 0), tab(2, 3, 0), tab(3, 2, 0)];
    expect(order(dated, 'date', 'desc')).toEqual(['2', '3', '1']);
    expect(order(dated, 'date', 'asc')).toEqual(['1', '3', '2']);
    expect(order([tab(1, 0, 1), tab(2, 0, 4)], 'relevance', 'asc')).toEqual(['1', '2']);
  });
});

describe('queuePage', () => {
  it('names the search and its sort as the player shows them', () => {
    expect(queuePage(' Training ', 'interest')).toBe('Поиск: «Training», по интересу');
    expect(queuePage('', 'date')).toBe('Поиск: всё, по дате');
  });
});
