import { expect, it } from 'vitest';
import { queueView, readQueueState, writeQueueState } from './address';

it('restores a filtered queue and the full link from history', () => {
  const query = 'https://example.test/a_(b)?id=1&x=%25_#frag';
  const state = readQueueState(
    `?q=${encodeURIComponent(query)}&filter=queued&kind=channel,video&priority=7,1,3&sort=date&dir=asc&page=3`,
  );
  expect(readQueueState(writeQueueState(state))).toEqual(state);
  expect(queueView(state)).toEqual({
    query: { op: 'term', text: query, field: 'path', phrase: false },
    kinds: ['video', 'channel'],
    priorities: [1, 3, 7],
    sort: 'date',
    direction: 'asc',
  });
  expect(queueView(readQueueState(''))).toBeNull();
});
