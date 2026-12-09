import { expect, it } from 'vitest';
import type { Observation } from '@/entities/observation';
import { selectBrowserPlayback } from './browser-playing';

it('keeps the most recently started video when an older tab reports progress', () => {
  const states = new Map<string, Observation['state']>();
  const first: Observation = {
    player_id: 'first',
    url: 'https://example.test/1',
    state: 'playing',
    seq: 0,
    at: '2026-12-09T12:00:00Z',
    position: 0,
  };
  const second: Observation = {
    ...first,
    player_id: 'second',
    url: 'https://example.test/2',
    at: '2026-12-09T12:00:01Z',
  };
  const previous = selectBrowserPlayback(undefined, first, 1, states);
  const selected = selectBrowserPlayback(previous, second, 2, states);
  expect(selected?.tabId).toBe(2);
  expect(selectBrowserPlayback(selected, { ...first, seq: 1, position: 2 }, 1, states)).toBeUndefined();
  expect(selectBrowserPlayback(selected, { ...second, seq: 1, position: 1 }, 2, states)?.startedAt).toBe(second.at);
  selectBrowserPlayback(selected, { ...first, state: 'paused', seq: 2 }, 1, states);
  expect(selectBrowserPlayback(selected, { ...first, seq: 3 }, 1, states)?.tabId).toBe(1);
});
