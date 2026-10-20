/**
 * The window of a queue as the extension keeps it (docs/extension/queues.md, section 6;
 * tidy-reel/docs/local_service/local_service.md, section 7.7): a snapshot first, then diffs.
 * The code does not care which queue it is: a group (job) holds videos (files) of the window.
 */

export interface WindowItem {
  id: number;
  /** Only in a diff: the item was not in the window before. */
  new: boolean;
  /** Only in a diff, with `new`: the item before it in the window, null — the first. */
  after: number | null;
}

export interface WindowGroup<I extends WindowItem> {
  id: number;
  items: I[];
}

export interface WindowSnapshot<Q, G> {
  kind: 'snapshot';
  subscription_id: number;
  version: number;
  queue: Q;
  groups: G[];
}

export interface WindowDiff<Q, G> {
  kind: 'diff';
  subscription_id: number;
  version: number;
  queue: Q;
  groups: G[];
  removed: number[];
  removed_groups: number[];
}

/** What the page shows: the header of the queue and the groups with the items of the window. */
export interface QueueWindow<Q, G> {
  version: number;
  queue: Q;
  groups: G[];
}

/**
 * The window after a message of the subscription `expected`. null — the message is of another subscription and is
 * dropped; 'resubscribe' — a diff came out of order, only a new subscription gives a snapshot.
 */
export function applyWindowMessage<Q, I extends WindowItem, G extends WindowGroup<I>>(
  state: QueueWindow<Q, G> | null,
  message: WindowSnapshot<Q, G> | WindowDiff<Q, G>,
  expected: number,
): QueueWindow<Q, G> | 'resubscribe' | null {
  if (message.subscription_id !== expected) return null;
  if (message.kind === 'snapshot')
    return { version: message.version, queue: message.queue, groups: message.groups.map(plainGroup) };
  if (!state || message.version !== state.version + 1) return 'resubscribe';
  const removed = new Set(message.removed);
  const gone = new Set(message.removed_groups);
  const kept = state.groups
    .filter((group) => !gone.has(group.id))
    .map((group) => ({ ...group, items: group.items.filter((item) => !removed.has(item.id)) }));
  return {
    version: message.version,
    queue: message.queue,
    groups: message.groups.reduce<G[]>(mergeGroup, kept),
  };
}

/** The changed group in its place, or a new one after the group of the video before its first video. */
function mergeGroup<I extends WindowItem, G extends WindowGroup<I>>(groups: G[], changed: G): G[] {
  const at = groups.findIndex((group) => group.id === changed.id);
  if (at < 0) {
    const after = changed.items[0]?.after ?? null;
    const before = after === null ? -1 : groups.findIndex((group) => group.items.some((item) => item.id === after));
    return groups.toSpliced(before + 1, 0, plainGroup(changed));
  }
  const items = changed.items.reduce<I[]>(mergeItem, groups[at]?.items ?? []);
  return groups.with(at, { ...changed, items });
}

/** A known item is replaced where it stands, a new one goes after `after`, or first in its group. */
function mergeItem<I extends WindowItem>(items: I[], item: I): I[] {
  const at = items.findIndex((known) => known.id === item.id);
  if (at >= 0) return items.with(at, plain(item));
  const after = item.after === null ? -1 : items.findIndex((known) => known.id === item.after);
  return items.toSpliced(after + 1, 0, plain(item));
}

function plainGroup<I extends WindowItem, G extends WindowGroup<I>>(group: G): G {
  return { ...group, items: group.items.map(plain) };
}

/** The marks of a diff mean nothing once the item is in place. */
function plain<I extends WindowItem>(item: I): I {
  return { ...item, new: false, after: null };
}
