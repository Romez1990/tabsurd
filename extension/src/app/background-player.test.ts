import { describe, expect, it, vi } from 'vitest';
import type { NowPlayingMessage } from '@/shared/api';

const mock = vi.hoisted(() => ({
  connect: vi.fn(),
  changed: vi.fn(),
  stored: {} as Record<string, unknown>,
  subscribe: vi.fn(),
  videoCard: vi.fn(async (id: number) => ({ title: `Card ${id}` })),
}));

vi.mock('@/entities/watch', () => ({
  PLAYER_LIVE_KEY: 'live',
  PLAYER_PORT: 'shared-player',
  PLAYER_STATE_KEY: 'player',
  remainsClosed: () => false,
  videoCard: mock.videoCard,
}));
vi.mock('@/features/service-events', () => ({
  sendBrowserPlayback: vi.fn(),
  subscribeToPlayer: mock.subscribe,
}));
vi.mock('@/features/watch-tracking', () => ({
  BROWSER_PLAYING_KEY: 'browserPlaying',
  onBrowserPlayback: vi.fn(),
  onBrowserObservationsRecorded: vi.fn(),
}));
vi.mock('@/shared/browser', () => ({
  browser: {
    runtime: { getURL: () => 'chrome-extension://test/', onConnect: { addListener: mock.connect } },
    storage: {
      onChanged: { addListener: mock.changed },
      session: {
        get: async () => ({ ...mock.stored }),
        set: async (values: Record<string, unknown>) => Object.assign(mock.stored, values),
        remove: async (key: string) => delete mock.stored[key],
      },
    },
  },
}));

function page() {
  const receive = vi.fn();
  const disconnect = vi.fn();
  mock.connect.mock.calls[0]?.[0]({
    name: 'shared-player',
    sender: { url: 'chrome-extension://test/main.html' },
    onMessage: { addListener: receive },
    onDisconnect: { addListener: disconnect },
  });
  return { send: (value: unknown) => receive.mock.calls[0]?.[0](value), close: () => disconnect.mock.calls[0]?.[0]() };
}

function snapshot(subscription_id: number, key: string, id: number): NowPlayingMessage {
  return {
    subscription_id,
    periodic: false,
    browser: null,
    map: null,
    now_playing: { video: { key, id, content_id: id, file_id: id, title: 'Clip', preview: '/preview' } },
  };
}

describe('background player', () => {
  it('shares one card and toggles one live subscription for two visible panels', async () => {
    const { startSharedPlayer, onPlayerSnapshot } = await import('./background-player');
    startSharedPlayer();
    await vi.waitFor(() =>
      expect(mock.subscribe).toHaveBeenLastCalledWith({
        mode: 'video',
        source: 'vlc',
        subscription_id: 1,
      }),
    );
    onPlayerSnapshot(snapshot(1, 'a', 1));
    await vi.waitFor(() => expect(mock.stored.player).toMatchObject({ card: { data: { title: 'Card 1' } } }));

    const first = page();
    const second = page();
    first.send('visible');
    second.send('visible');
    await vi.waitFor(() =>
      expect(mock.subscribe).toHaveBeenLastCalledWith({
        mode: 'live',
        source: 'vlc',
        subscription_id: 2,
      }),
    );

    first.send('hidden');
    await vi.waitFor(() => expect(mock.subscribe).toHaveBeenCalledTimes(2));
    second.close();
    await vi.waitFor(() =>
      expect(mock.subscribe).toHaveBeenLastCalledWith({
        mode: 'video',
        source: 'vlc',
        subscription_id: 3,
      }),
    );
    expect(mock.videoCard).toHaveBeenCalledTimes(1);

    first.send({ close: 'vlc:a' });
    onPlayerSnapshot(snapshot(3, 'a', 1));
    await vi.waitFor(() => expect(mock.stored.player).toMatchObject({ closed: true }));
    onPlayerSnapshot(snapshot(3, 'b', 2));
    await vi.waitFor(() => expect(mock.stored.player).toMatchObject({ closed: false, video: { key: 'vlc:b' } }));
    expect(mock.videoCard.mock.calls).toEqual([[1], [2]]);
  });
});
