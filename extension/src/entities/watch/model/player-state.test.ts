import { describe, expect, it } from 'vitest';
import { type PlayerVideo, remainsClosed, type SharedPlayer } from './player-state';

const video: PlayerVideo = {
  key: 'vlc:file1',
  source: 'vlc',
  fileId: null,
  videoId: null,
  title: 'Clip',
  preview: null,
  tabId: null,
  url: null,
};
const closed: SharedPlayer = { video, closed: true, card: 'loading' };

describe('remainsClosed', () => {
  it('keeps the player closed across a rename or a replay of the same file', () => {
    expect(remainsClosed(closed, { ...video, title: 'Another title' })).toBe(true);
    expect(remainsClosed(closed, video)).toBe(true);
  });

  it('reopens on a different file even when the titles match', () => {
    expect(remainsClosed(closed, { ...video, key: 'vlc:file2' })).toBe(false);
  });
});
