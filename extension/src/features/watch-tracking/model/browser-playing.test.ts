import { describe, expect, it } from 'vitest';
import { isStillPlaying } from './browser-playing';

const at = '2026-10-29T12:00:00Z';
const observation = { player_id: 'p', seq: 1, at, position: 5, url: 'https://y/x' };

describe('isStillPlaying', () => {
  it('keeps a playing video and a paused one for a while, never a stopped one', () => {
    const now = Date.parse(at) + 60_000;
    expect(isStillPlaying({ ...observation, state: 'playing' }, now)).toBe(true);
    expect(isStillPlaying({ ...observation, state: 'paused' }, now)).toBe(true);
    expect(isStillPlaying({ ...observation, state: 'paused' }, now + 3_600_000)).toBe(false);
    expect(isStillPlaying({ ...observation, state: 'stopped' }, now)).toBe(false);
    expect(isStillPlaying(null, now)).toBe(false);
  });
});
