import { describe, expect, it } from 'vitest';
import { mapBars } from './map-bars';

describe('mapBars', () => {
  it('scales the places to the most watched one and marks the replayed ones', () => {
    expect(mapBars({ length_seconds: 120, views: [0, 2, 4], replays: [0, 0, 3] })).toEqual([
      { height: 0, replayed: false },
      { height: 0.5, replayed: false },
      { height: 1, replayed: true },
    ]);
  });

  it('gives flat bars for a map nobody watched', () => {
    expect(mapBars({ length_seconds: 60, views: [0, 0], replays: [0, 0] }).every((bar) => bar.height === 0)).toBe(true);
  });
});
