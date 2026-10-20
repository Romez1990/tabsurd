import { describe, expect, it } from 'vitest';
import {
  applyWindowMessage,
  type QueueWindow,
  type WindowDiff,
  type WindowGroup,
  type WindowItem,
  type WindowSnapshot,
} from './queue-window';

interface Item extends WindowItem {
  text: string;
}
interface Group extends WindowGroup<Item> {
  title: string;
  continued: boolean;
}
interface Queue {
  total: number;
}

const ID = 4;

const item = (id: number, text = ''): Item => ({ id, text, new: false, after: null });
const added = (id: number, after: number | null): Item => ({ id, text: '', new: true, after });
const group = (id: number, items: Item[], title = '', continued = false): Group => ({ id, title, continued, items });

const snapshot = (groups: Group[], total = 0): WindowSnapshot<Queue, Group> => ({
  kind: 'snapshot',
  subscription_id: ID,
  version: 1,
  queue: { total },
  groups,
});

const diff = (
  version: number,
  groups: Group[],
  more: Partial<WindowDiff<Queue, Group>> = {},
): WindowDiff<Queue, Group> => ({
  kind: 'diff',
  subscription_id: ID,
  version,
  queue: { total: 0 },
  groups,
  removed: [],
  removed_groups: [],
  ...more,
});

function apply(
  state: QueueWindow<Queue, Group> | null,
  message: WindowSnapshot<Queue, Group> | WindowDiff<Queue, Group>,
) {
  return applyWindowMessage<Queue, Item, Group>(state, message, ID);
}

function window(...groups: Group[]): QueueWindow<Queue, Group> {
  const state = apply(null, snapshot(groups));
  if (state === null || state === 'resubscribe') throw new Error('a snapshot must give a window');
  return state;
}

const ids = (state: QueueWindow<Queue, Group> | 'resubscribe' | null) =>
  state === null || state === 'resubscribe' ? state : state.groups.map((g) => [g.id, g.items.map((i) => i.id)]);

describe('applyWindowMessage', () => {
  it('takes a snapshot whole and starts the versions', () => {
    const state = window(group(1, [item(1), item(2)]), group(2, [item(3)]));
    expect(ids(state)).toEqual([
      [1, [1, 2]],
      [2, [3]],
    ]);
    expect(state.version).toBe(1);
  });

  it('drops a message of another subscription', () => {
    const state = window(group(1, [item(1)]));
    expect(applyWindowMessage<Queue, Item, Group>(state, { ...diff(2, []), subscription_id: 3 }, ID)).toBeNull();
    expect(applyWindowMessage<Queue, Item, Group>(null, { ...snapshot([]), subscription_id: 3 }, ID)).toBeNull();
  });

  it('asks to subscribe again when a diff is out of order or has no snapshot before it', () => {
    const state = window(group(1, [item(1)]));
    expect(apply(state, diff(3, []))).toBe('resubscribe');
    expect(apply(null, diff(2, []))).toBe('resubscribe');
  });

  it('replaces the header of the queue and the changed items in place', () => {
    const state = window(group(1, [item(1), item(2, 'a')], 'old'));
    const next = apply(state, {
      ...diff(2, [group(1, [item(2, 'b')], 'new', true)]),
      queue: { total: 7 },
    });
    if (next === null || next === 'resubscribe') throw new Error('applied');
    expect(next.queue.total).toBe(7);
    expect(next.version).toBe(2);
    const [first] = next.groups;
    expect(first).toMatchObject({ title: 'new', continued: true });
    expect(first?.items.map((i) => [i.id, i.text])).toEqual([
      [1, ''],
      [2, 'b'],
    ]);
  });

  it('puts a new item after the one before it, or first when nothing is before it', () => {
    const state = window(group(1, [item(2), item(4)]));
    const next = apply(state, diff(2, [group(1, [added(1, null), added(3, 2), added(5, 4)])]));
    expect(ids(next)).toEqual([[1, [1, 2, 3, 4, 5]]]);
  });

  it('puts the first new item of a group first when the item before it is of the previous group', () => {
    const state = window(group(1, [item(1)]), group(2, [item(3)]));
    const next = apply(state, diff(2, [group(2, [added(2, 1)])]));
    expect(ids(next)).toEqual([
      [1, [1]],
      [2, [2, 3]],
    ]);
  });

  it('removes items and groups', () => {
    const state = window(group(1, [item(1), item(2)]), group(2, [item(3)]), group(3, [item(4)]));
    const next = apply(state, diff(2, [], { removed: [1, 3], removed_groups: [2] }));
    expect(ids(next)).toEqual([
      [1, [2]],
      [3, [4]],
    ]);
  });

  it('puts a group that came into the window after the group of the video before it', () => {
    const state = window(group(1, [item(1)]), group(3, [item(5)]));
    const next = apply(state, diff(2, [group(2, [added(2, 1), added(3, 2)])]));
    expect(ids(next)).toEqual([
      [1, [1]],
      [2, [2, 3]],
      [3, [5]],
    ]);
    const first = apply(state, diff(2, [group(0, [added(0, null)])]));
    expect(ids(first)).toEqual([
      [0, [0]],
      [1, [1]],
      [3, [5]],
    ]);
  });

  it('keeps no marks of a diff on the items', () => {
    const state = window(group(1, [item(1)]));
    const next = apply(state, diff(2, [group(1, [added(2, 1)])]));
    if (next === null || next === 'resubscribe') throw new Error('applied');
    expect(next.groups[0]?.items.every((i) => !i.new && i.after === null)).toBe(true);
  });

  it('keeps the old window when the diff is dropped', () => {
    const state = window(group(1, [item(1)]));
    apply(state, diff(2, [group(1, [added(2, 1)])]));
    expect(ids(state)).toEqual([[1, [1]]]);
  });
});
