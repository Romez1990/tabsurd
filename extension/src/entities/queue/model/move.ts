import type { QueueAfter } from '@/shared/api';

/** A drop in a list on screen: the moved id and the id it now stands before (null — last on screen). */
export interface ListDrop {
  id: number;
  before: number | null;
}

/**
 * The moves to send for a drop (docs/extension/queues.md, section 9): `[id, after]` pairs, in order. The list on
 * screen is the newest first, so the service's "after" is the neighbour below. The list may end in the middle (the
 * page of the window, a group that goes on after it): to be last on screen, the item goes after the one that was
 * last, then that one goes after it.
 */
export function dropMoves(drop: ListDrop, shownIds: readonly number[], endsMidway: boolean): [number, QueueAfter][] {
  if (drop.before !== null) return [[drop.id, drop.before]];
  const last = shownIds.filter((id) => id !== drop.id).at(-1);
  if (!endsMidway || last === undefined) return [[drop.id, null]];
  return [
    [drop.id, last],
    [last, drop.id],
  ];
}

/** How a queue page moves things (docs/extension/queues.md, section 9). */
export interface QueueMoving {
  /** Only the whole queue, with no filter on, shows the order to change. */
  canMove: boolean;
  /** Holds the updates of the window while an item is dragged. */
  hold: (held: boolean) => void;
  run: (action: () => Promise<void>) => void;
}

/** Sends the moves of one drop or menu click, one after another. */
export async function sendMoves(
  move: (id: number, after: QueueAfter) => Promise<void>,
  moves: readonly [number, QueueAfter][],
): Promise<void> {
  for (const [id, after] of moves) await move(id, after);
}
