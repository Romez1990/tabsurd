import { describe, expect, it } from 'vitest';
import { mapOf } from './watch-map';

const map = { length_seconds: 100, views: [1, 2], replays: [0, 1] };

describe('mapOf', () => {
  it('shows the map of the video playing', () => {
    expect(mapOf({ video_id: 3, map }, 3)).toBe(map);
  });

  it('waits while the snapshot is of the video before', () => {
    expect(mapOf({ video_id: 2, map }, 3)).toBeUndefined();
    expect(mapOf(null, 3)).toBeUndefined();
  });

  it('has no map for a short video or without a video', () => {
    expect(mapOf({ video_id: 3, map: null }, 3)).toBeNull();
    expect(mapOf({ video_id: 3, map }, null)).toBeNull();
  });
});
