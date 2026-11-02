import { describe, expect, it } from 'vitest';
import { livePlaybackOf, playingOf } from './playing';

const vlc = {
  video: { id: 3, content_id: 9, file_id: 4, title: 'Training', preview: '/p' },
  state: 'playing',
  position: 12,
  length: 300,
  loop: false,
  queue: null,
  has_next: true,
  has_previous: false,
};
const stoppedVlc = { ...vlc, state: 'stopped', position: 280 };
const observation = {
  player_id: 'p',
  seq: 1,
  at: '2026-10-29T12:00:00Z',
  state: 'playing' as const,
  position: 40,
  length: 120,
  url: 'https://y/x',
  title: 'Clip',
  thumbnail_url: 'https://i/x.jpg',
};

const tab = { observation, tabId: 7 };

describe('playingOf', () => {
  it('prefers VLC to a tab of the browser by default', () => {
    expect(playingOf(vlc, tab, 5)).toMatchObject({
      source: 'vlc',
      videoId: 3,
      title: 'Training',
      position: 12,
      hasNext: true,
      hasPrevious: false,
    });
  });

  it('shows the one that started later while both play', () => {
    expect(playingOf(vlc, tab, 5, 'browser')).toMatchObject({ source: 'browser', title: 'Clip' });
    expect(playingOf(vlc, tab, 5, 'vlc')).toMatchObject({ source: 'vlc' });
  });

  it('shows the tab when VLC is stopped, with the video known by its address', () => {
    expect(playingOf(stoppedVlc, tab, 5)).toMatchObject({
      source: 'browser',
      videoId: 5,
      preview: 'https://i/x.jpg',
      url: 'https://y/x',
      tabId: 7,
    });
    expect(playingOf(null, null, null)).toBeNull();
  });

  it('keeps the last video of a stopped VLC where it stopped', () => {
    expect(playingOf(stoppedVlc, null, null)).toMatchObject({ source: 'vlc', title: 'Training', position: 280 });
  });
});

describe('livePlaybackOf', () => {
  it('names what plays in VLC and in a tab', () => {
    expect(livePlaybackOf(vlc, tab)).toEqual({ vlc: '3:Training', browser: 'https://y/x' });
  });

  it('plays nothing in a stopped VLC or a paused tab', () => {
    const pausedTab = { observation: { ...observation, state: 'paused' as const }, tabId: 7 };
    expect(livePlaybackOf(stoppedVlc, pausedTab)).toEqual({ vlc: null, browser: null });
  });
});
