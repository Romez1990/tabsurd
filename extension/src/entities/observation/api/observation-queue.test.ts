import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { ServerUnreachableError } from '@/shared/api';
import {
  countQueuedObservations,
  type Observation,
  queueObservation,
  sendQueuedObservations,
} from './observation-queue';

const post = vi.fn();
// The table of observations in memory: the tests run without IndexedDB.
const rows = new Map<number, Record<string, unknown>>();
let nextId = 1;
vi.mock('@/shared/db', () => ({
  db: {
    observations: {
      add: async (row: Record<string, unknown>) => rows.set(nextId, { ...row, id: nextId++ }),
      count: async () => rows.size,
      orderBy: () => ({ limit: (n: number) => ({ toArray: async () => [...rows.values()].slice(0, n) }) }),
      bulkDelete: async (ids: number[]) => {
        for (const id of ids) rows.delete(id);
      },
    },
  },
}));
vi.mock('@/shared/api', async (original) => ({
  ...(await original<typeof import('@/shared/api')>()),
  connectedClient: async () => ({ POST: post }),
}));

function observation(seq: number, player = 'p1'): Observation {
  return { player_id: player, seq, at: '2026-10-17T12:00:00Z', state: 'playing', position: seq, url: 'https://y/x' };
}

describe('observation queue', () => {
  afterEach(async () => {
    post.mockReset();
    fakeBrowser.reset();
    rows.clear();
  });

  it('sends the queue in order and forgets what was sent', async () => {
    await queueObservation(observation(0));
    await queueObservation(observation(1));
    post.mockResolvedValue({ data: { accepted: { p1: 1 } }, response: new Response() });
    expect(await sendQueuedObservations()).toBe(2);
    expect(post.mock.calls[0]?.[1].body.observations.map((o: Observation) => o.seq)).toEqual([0, 1]);
    expect(await countQueuedObservations()).toBe(0);
  });

  it('keeps the queue while the service does not answer', async () => {
    await queueObservation(observation(0));
    post.mockRejectedValue(new ServerUnreachableError('local', new TypeError('Failed to fetch')));
    await expect(sendQueuedObservations()).rejects.toBeInstanceOf(ServerUnreachableError);
    expect(await countQueuedObservations()).toBe(1);
  });
});
