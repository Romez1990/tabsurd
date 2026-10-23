import { describe, expect, it } from 'vitest';
import type { SavedItem } from '@/entities/saved';
import { trashEntries } from './entries';

const record = (id: string, deletedAt: number | undefined, tabDeletedAt?: number): SavedItem => ({
  id,
  kind: 'group',
  title: id,
  savedAt: 0,
  reason: 'manual',
  deletedAt,
  window: {
    uid: '',
    focused: false,
    state: 'normal',
    groups: [],
    tabs: [
      { url: 'a', title: 'A', pinned: false, active: false, group: -1, deletedAt: tabDeletedAt },
      { url: 'b', title: 'B', pinned: false, active: false, group: -1 },
    ],
  },
});

describe('trashEntries', () => {
  it('lists records, tabs, groups and subscriptions, the newest first', () => {
    const entries = trashEntries(
      [record('r1', 10), record('r2', undefined, 30)],
      [{ queue: 'downloads', id: 7, title: 'G', kind: 'channel', videos: 2, deleted_at: new Date(20).toISOString() }],
      [{ id: 3, title: 'S', channel_url: 'u', deleted_at: new Date(40).toISOString() }],
    );
    expect(entries.map((e) => e.key)).toEqual(['subscription:3', 'tab:r2:0', 'group:downloads:7', 'saved:r1']);
  });

  it('does not list the tabs of a record in the trash', () => {
    expect(trashEntries([record('r', 10, 5)], [], []).map((e) => e.kind)).toEqual(['saved']);
  });
});
