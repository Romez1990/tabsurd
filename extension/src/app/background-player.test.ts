import { describe, expect, it, vi } from 'vitest';
import type { NowPlayingMessage } from '@/shared/api';

const mock = vi.hoisted(() => ({
  connect: vi.fn(),
  recorded: vi.fn(),
  playback: vi.fn(),
  lookup: vi.fn(async (_url: string, _signal: AbortSignal): Promise<number | null> => null),
  forward: vi.fn(),
  changed: vi.fn(),
  stored: {} as Record<string, unknown>,
  subscribe: vi.fn(),
  periodic: vi.fn(),
  videoCard: vi.fn(async (id: number) => ({ title: `Card ${id}` })),
}));

vi.mock('@/entities/watch', () => ({
  PLAYER_PORT: 'shared-player',
  PLAYER_STATE_KEY: 'player',
  remainsClosed: () => false,
  videoCard: mock.videoCard,
}));
vi.mock('@/features/download-banner', () => ({ lookupVideoId: mock.lookup }));
vi.mock('@/features/service-events', () => ({
  sendBrowserPlayback: mock.forward,
  subscribeToPlayer: mock.subscribe,
  setPlayerPeriodic: mock.periodic,
}));
vi.mock('@/features/watch-tracking', () => ({
  BROWSER_PLAYING_KEY: 'browserPlaying',
  onBrowserPlayback: mock.playback,
  onBrowserObservationsRecorded: mock.recorded,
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
  const postMessage = vi.fn();
  const disconnect = vi.fn();
  mock.connect.mock.calls[0]?.[0]({
    name: 'shared-player',
    postMessage,
    sender: { url: 'chrome-extension://test/main.html' },
    onMessage: { addListener: receive },
    onDisconnect: { addListener: disconnect },
  });
  return {
    postMessage,
    send: (value: unknown) => receive.mock.calls[0]?.[0](value),
    close: () => disconnect.mock.calls[0]?.[0](),
  };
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
  it('shares one card and keeps one full subscription across panel visibility changes', async () => {
    const { startSharedPlayer, onPlayerSnapshot } = await import('./background-player');
    startSharedPlayer();
    await vi.waitFor(() =>
      expect(mock.subscribe).toHaveBeenLastCalledWith({
        source: 'vlc',
        subscription_id: 1,
      }),
    );
    onPlayerSnapshot(snapshot(1, 'a', 1));
    await vi.waitFor(() => expect(mock.stored.player).toMatchObject({ card: { data: { title: 'Card 1' } } }));

    const first = page();
    const second = page();
    const third = page();
    const send = (position: number, periodic: boolean, state = 'playing') => {
      const current = snapshot(1, 'a', 1);
      onPlayerSnapshot({
        ...current,
        periodic,
        now_playing: {
          video: current.now_playing!.video,
          position,
          state,
          length: 60,
          queue: null,
          has_next: false,
          has_previous: false,
          loop: false,
        },
      });
    };
    first.send('visible');
    second.send('hidden');
    third.send('visible');
    send(1, true);
    await vi.waitFor(() => expect(third.postMessage).toHaveBeenCalledTimes(1));
    expect(first.postMessage).toHaveBeenCalledTimes(1);
    expect(second.postMessage).not.toHaveBeenCalled();
    second.send('visible');
    first.send('hidden');
    await vi.waitFor(() => expect(second.postMessage).toHaveBeenCalledWith(expect.objectContaining({ position: 1 })));
    send(2, true);
    await vi.waitFor(() => expect(second.postMessage).toHaveBeenCalledTimes(2));
    expect(first.postMessage).toHaveBeenCalledTimes(1);
    second.send('hidden');
    third.send('hidden');
    await vi.waitFor(() => expect(mock.periodic.mock.calls).toEqual([[true], [false]]));
    send(3, true);
    send(4, false, 'paused');
    send(20, false, 'paused');
    send(20, false);
    await vi.waitFor(() => expect(first.postMessage).toHaveBeenCalledTimes(4));
    for (const tab of [first, second, third]) {
      expect(tab.postMessage.mock.calls.slice(-3).map(([v]) => [v.position, v.state])).toEqual([
        [4, 'paused'],
        [20, 'paused'],
        [20, 'playing'],
      ]);
    }
    third.postMessage.mockClear();
    second.postMessage.mockClear();
    third.send('visible');
    await vi.waitFor(() => expect(mock.periodic.mock.calls).toEqual([[true], [false], [true]]));
    expect(third.postMessage).not.toHaveBeenCalled();
    second.send('visible');
    send(45, true);
    await vi.waitFor(() => expect(second.postMessage).toHaveBeenCalledTimes(1));
    expect(third.postMessage).toHaveBeenCalledTimes(1);
    expect(third.postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ position: 45 }));
    second.send('hidden');
    send(46, false, 'paused');
    third.close();
    await vi.waitFor(() => expect(mock.periodic).toHaveBeenLastCalledWith(false));
    first.send('visible');
    await vi.waitFor(() => expect(first.postMessage).toHaveBeenCalledTimes(6));
    expect(first.postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ position: 46, state: 'paused' }));
    expect(mock.stored).not.toHaveProperty('live');
    second.close();
    expect(mock.videoCard).toHaveBeenCalledTimes(1);

    first.send({ close: 'vlc:a' });
    onPlayerSnapshot(snapshot(1, 'a', 1));
    await vi.waitFor(() => expect(mock.stored.player).toMatchObject({ closed: true }));
    expect(mock.periodic).toHaveBeenLastCalledWith(false);
    first.postMessage.mockClear();
    send(47, true);
    send(48, false, 'paused');
    await vi.waitFor(() => expect(first.postMessage).toHaveBeenCalledWith(expect.objectContaining({ position: 48 })));
    expect(first.postMessage).toHaveBeenCalledTimes(1);
    onPlayerSnapshot(snapshot(1, 'b', 2));
    await vi.waitFor(() => expect(mock.stored.player).toMatchObject({ closed: false, video: { key: 'vlc:b' } }));
    expect(mock.subscribe).toHaveBeenCalledTimes(1);
    expect(mock.videoCard.mock.calls).toEqual([[1], [2]]);
    expect(mock.periodic).toHaveBeenLastCalledWith(true);
  });

  it('releases the old hidden browser lookup and forwards the new video id', async () => {
    vi.resetModules();
    vi.clearAllMocks();
    mock.stored = {};
    mock.lookup
      .mockImplementationOnce(
        (_url, signal) => new Promise((resolve) => signal.addEventListener('abort', () => resolve(null))),
      )
      .mockResolvedValueOnce(12);
    const { startSharedPlayer } = await import('./background-player');
    startSharedPlayer();
    const play = mock.playback.mock.lastCall?.[0];
    const start = (url: string) =>
      play({ observation: { url, state: 'playing', position: 1 }, tabId: 1, startedAt: url }, 'update');
    start('https://example.org/a');
    await vi.waitFor(() => expect(mock.lookup).toHaveBeenCalledTimes(1));
    start('https://example.org/b');
    await vi.waitFor(() => expect(mock.videoCard).toHaveBeenCalledWith(12));
    expect(mock.lookup.mock.calls[0]?.[1].aborted).toBe(true);
    expect(mock.forward).toHaveBeenLastCalledWith(expect.objectContaining({ video_id: 12 }));
  });

  it('retries an empty lookup once when observations were saved during the request', async () => {
    vi.resetModules();
    vi.clearAllMocks();
    mock.stored = {};
    let finish!: (id: number | null) => void;
    const first = new Promise<number | null>((resolve) => {
      finish = resolve;
    });
    mock.lookup.mockReturnValueOnce(first).mockResolvedValueOnce(42);
    const { startSharedPlayer } = await import('./background-player');
    startSharedPlayer();
    const observation = { url: 'https://example.org/video', state: 'playing', position: 1 };
    mock.playback.mock.lastCall?.[0]({ observation, tabId: 1, startedAt: 'new' }, 'update');
    await vi.waitFor(() => expect(mock.lookup).toHaveBeenCalledTimes(1));
    mock.recorded.mock.lastCall?.[0]();
    mock.recorded.mock.lastCall?.[0]();
    finish(null);
    await vi.waitFor(() => expect(mock.videoCard).toHaveBeenCalledWith(42));
    expect(mock.lookup).toHaveBeenCalledTimes(2);
    expect(mock.forward).toHaveBeenLastCalledWith(expect.objectContaining({ video_id: 42 }));
  });

  it.each([null, 42])('keeps the lookup across tabs and stop with first result %s', async (firstId) => {
    vi.resetModules();
    vi.clearAllMocks();
    mock.stored = {};
    let finish!: (id: number | null) => void;
    mock.lookup
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      )
      .mockResolvedValue(42);
    const { startSharedPlayer } = await import('./background-player');
    startSharedPlayer();
    const play = mock.playback.mock.lastCall?.[0];
    const url = 'https://example.org/video';
    const start = (tabId: number, state = 'playing') =>
      play(
        {
          observation: { url, state, player_id: String(tabId), seq: state === 'playing' ? 0 : 1, position: tabId },
          tabId,
          startedAt: String(tabId),
        },
        'update',
      );
    start(1);
    await vi.waitFor(() => expect(mock.lookup).toHaveBeenCalledTimes(1));
    mock.recorded.mock.lastCall?.[0]();
    mock.recorded.mock.lastCall?.[0]();
    start(2);
    start(2, 'stopped');
    await vi.waitFor(() =>
      expect(mock.forward).toHaveBeenLastCalledWith(expect.objectContaining({ state: 'stopped' })),
    );
    expect(mock.lookup).toHaveBeenCalledTimes(1);
    finish(firstId);
    await vi.waitFor(() =>
      expect(mock.stored.player).toMatchObject({
        video: { tabId: 2, videoId: 42 },
        card: { data: { title: 'Card 42' } },
      }),
    );
    expect(mock.forward).toHaveBeenLastCalledWith(expect.objectContaining({ video_id: 42, state: 'stopped' }));
    expect(mock.videoCard).toHaveBeenCalledTimes(1);
    expect(mock.lookup).toHaveBeenCalledTimes(firstId === null ? 2 : 1);
    mock.lookup.mockReset();
  });

  it('looks up the same URL again on a new player after an empty answer', async () => {
    vi.resetModules();
    vi.clearAllMocks();
    mock.stored = {};
    mock.lookup.mockResolvedValueOnce(null).mockResolvedValueOnce(42);
    const { startSharedPlayer } = await import('./background-player');
    startSharedPlayer();
    const play = mock.playback.mock.lastCall?.[0];
    const start = (player_id: string) => {
      const observation = { url: 'https://example.org/video', state: 'playing', player_id, seq: 0, position: 0 };
      play({ observation, tabId: 1, startedAt: 'same timestamp' }, 'update');
    };
    start('first');
    await vi.waitFor(() => expect(mock.lookup).toHaveBeenCalledTimes(1));
    start('second');
    await vi.waitFor(() => expect(mock.videoCard).toHaveBeenCalledWith(42));
    expect(mock.lookup).toHaveBeenCalledTimes(2);
  });

  it('ignores a stale result after switching away and back to the same URL', async () => {
    vi.resetModules();
    vi.clearAllMocks();
    mock.stored = {};
    let finish!: (id: number) => void;
    mock.lookup
      .mockImplementationOnce(
        () =>
          new Promise<number>((resolve) => {
            finish = resolve;
          }),
      )
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(42);
    const { startSharedPlayer } = await import('./background-player');
    startSharedPlayer();
    const play = mock.playback.mock.lastCall?.[0];
    const start = (url: string, startedAt: string) =>
      play({ observation: { url, state: 'playing', position: 1 }, tabId: 1, startedAt }, 'update');
    start('https://example.org/a', '1');
    mock.recorded.mock.lastCall?.[0]();
    start('https://example.org/b', '2');
    start('https://example.org/a', '3');
    await vi.waitFor(() => expect(mock.videoCard).toHaveBeenCalledWith(42));
    finish(99);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mock.lookup.mock.calls[0]?.[1].aborted).toBe(true);
    expect(mock.lookup).toHaveBeenCalledTimes(3);
    expect(mock.videoCard.mock.calls).toEqual([[42]]);
    expect(mock.stored.player).toMatchObject({ video: { videoId: 42 } });
  });

  it('restores active playback on worker restart and switches sources while hidden', async () => {
    vi.resetModules();
    vi.clearAllMocks();
    const url = 'https://example.org/video';
    const observation = { url, state: 'playing', position: 10 };
    mock.stored = {
      player: { video: { source: 'browser', key: `browser:${url}`, url, videoId: 1 }, closed: false, card: 'failed' },
      browserPlaying: { observation, tabId: 1 },
    };
    const { startSharedPlayer, onPlayerSnapshot } = await import('./background-player');
    startSharedPlayer();
    const tab = page();
    tab.send('hidden');
    await vi.waitFor(() => expect(mock.forward).toHaveBeenCalledWith(expect.objectContaining({ position: 10 })));
    onPlayerSnapshot(snapshot(1, 'a', 1));
    await vi.waitFor(() => expect(mock.subscribe).toHaveBeenLastCalledWith({ source: 'vlc', subscription_id: 2 }));
    const play = mock.playback.mock.calls[0]?.[0];
    play({ observation, tabId: 1, startedAt: 'new' }, 'update');
    play({ observation: { ...observation, position: 30 }, tabId: 1, startedAt: 'new' }, 'progress');
    await vi.waitFor(() => expect(mock.subscribe).toHaveBeenLastCalledWith({ source: 'browser', subscription_id: 3 }));
    expect(mock.periodic).not.toHaveBeenCalled();
    expect(mock.forward).toHaveBeenCalledTimes(2);
    tab.send('visible');
    await vi.waitFor(() => expect(mock.periodic).toHaveBeenCalledWith(true));
    expect(mock.forward).toHaveBeenLastCalledWith(expect.objectContaining({ position: 30, reason: 'progress' }));
  });
});
