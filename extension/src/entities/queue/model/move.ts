import type { QueueAfter } from '@/shared/api';

/** A drop in a list on screen: the moved id, its new place and the id it now stands after (null — first). */
export interface ListDrop {
  id: number;
  to: number;
  after: number | null;
}

/**
 * The moves to send for a drop (docs/extension/queues.md, section 9): `[id, after]` pairs, in order. The service
 * puts an item only after another one, and the list on screen may start in the middle (the page of the window, the
 * continued group): to be first on screen, the item goes after the one that was first, then that one goes after it.
 */
export function dropMoves(drop: ListDrop, shownIds: readonly number[], startsMidway: boolean): [number, QueueAfter][] {
  const first = shownIds[0];
  if (drop.to > 0 || !startsMidway || first === undefined) return [[drop.id, drop.after]];
  return [
    [drop.id, first],
    [first, drop.id],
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
