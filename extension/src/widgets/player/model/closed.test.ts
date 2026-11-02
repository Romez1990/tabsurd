import { describe, expect, it } from 'vitest';
import { closedAfter } from './closed';

const nothing = { vlc: null, browser: null };

describe('closedAfter', () => {
  it('keeps the player closed while the same video plays on', () => {
    const closed = { vlc: '3:Training', browser: null };
    expect(closedAfter(closed, closed)).toEqual(closed);
  });

  it.each([
    ['another video in VLC', { vlc: '3:Training', browser: null }, { vlc: '4:Song', browser: null }],
    ['a video in a tab', { vlc: '3:Training', browser: null }, { vlc: '3:Training', browser: 'https://y/x' }],
    ['anything after nothing played', nothing, { vlc: '3:Training', browser: null }],
  ])('shows the player again on %s', (_, closed, live) => {
    expect(closedAfter(closed, live)).toBeNull();
  });

  it('shows the player again when the same video plays after a pause', () => {
    const closed = { vlc: '3:Training', browser: null };
    const paused = closedAfter(closed, nothing);
    expect(paused).toEqual(nothing);
    expect(closedAfter(paused!, closed)).toBeNull();
  });
});
