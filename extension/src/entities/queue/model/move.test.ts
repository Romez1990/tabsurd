import { describe, expect, it } from 'vitest';
import { dropMoves } from './move';

describe('dropMoves', () => {
  it('puts the item after its new neighbour', () => {
    expect(dropMoves({ id: 3, to: 1, after: 1 }, [1, 2, 3], true)).toEqual([[3, 1]]);
  });

  it('puts the item first when the list starts at the start', () => {
    expect(dropMoves({ id: 3, to: 0, after: null }, [1, 2, 3], false)).toEqual([[3, null]]);
  });

  it('swaps with the first one shown when the list starts midway', () => {
    expect(dropMoves({ id: 3, to: 0, after: null }, [1, 2, 3], true)).toEqual([
      [3, 1],
      [1, 3],
    ]);
  });
});
