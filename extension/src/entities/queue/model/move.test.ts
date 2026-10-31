import { describe, expect, it } from 'vitest';
import { dropMoves } from './move';

describe('dropMoves', () => {
  it('puts the item after its new neighbour below', () => {
    expect(dropMoves({ id: 1, before: 3 }, [3, 2, 1], true)).toEqual([[1, 3]]);
  });

  it('puts the item first in the queue when the list ends at the end', () => {
    expect(dropMoves({ id: 3, before: null }, [3, 2, 1], false)).toEqual([[3, null]]);
  });

  it('swaps with the last one shown when the list ends midway', () => {
    expect(dropMoves({ id: 3, before: null }, [3, 2, 1], true)).toEqual([
      [3, 1],
      [1, 3],
    ]);
  });
});
