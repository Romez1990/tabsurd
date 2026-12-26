import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { channelState } from './banner-state';

const { connect } = vi.hoisted(() => ({ connect: vi.fn() }));

vi.mock('@/shared/browser', () => ({
  browser: {
    runtime: {
      onConnect: { addListener: connect },
      onMessage: { addListener: vi.fn() },
    },
  },
}));
vi.mock('wxt/browser', () => ({
  browser: {
    runtime: {
      connect: ({ name }: { name: string }) => {
        const send = vi.fn(),
          receive = vi.fn(),
          close = vi.fn();
        connect.mock.lastCall?.[0]({
          name,
          onMessage: { addListener: receive },
          onDisconnect: { addListener: close },
          postMessage: (value: unknown) => send.mock.lastCall?.[0](value),
        });
        return {
          onMessage: { addListener: send },
          onDisconnect: { addListener: vi.fn() },
          postMessage: (value: unknown) => receive.mock.lastCall?.[0](value),
          disconnect: () => close.mock.lastCall?.[0](),
        };
      },
    },
  },
}));
vi.mock('./banner-state', () => ({
  channelState: vi.fn(),
}));

const url = 'https://example.com/video';
const other = 'https://example.com/other';
const status = {
  job_queue: null,
  job_id: null,
  queue_stage: null,
  file_id: null,
  downloaded: null,
  queued: 'New',
  paused: false,
  no_music: false,
  reupload: false,
};

function openPage(address: string, kind = 'video', postMessage = vi.fn()): () => void {
  const receive = vi.fn();
  const disconnect = vi.fn();
  connect.mock.lastCall?.[0]({
    name: 'tabsurd:visible-page-status',
    postMessage,
    onMessage: { addListener: receive },
    onDisconnect: { addListener: disconnect },
  });
  receive.mock.lastCall?.[0]({ url: address, kind });
  return () => disconnect.mock.lastCall?.[0]();
}

describe('visible page statuses', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();

    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('isolates an oversized address from valid pages and temporary player lookups', async () => {
    const { startVisiblePageStatuses, lookupVideoId, onPageStatusSignal } = await import('./visible-page-status');
    const subscribe = vi.fn();
    const valid = vi.fn();
    const invalid = vi.fn();
    const limit = url.padEnd(2000, 'x');
    const oversized = `${limit}x`;
    startVisiblePageStatuses(subscribe);
    const close = openPage(limit, 'video', valid);
    openPage(oversized, 'video', invalid);
    await vi.runAllTimersAsync();
    const topics = subscribe.mock.lastCall?.[0];
    expect(topics.page_status.urls).toEqual([limit]);
    expect(topics.page_watch.urls).toEqual([limit]);
    expect(invalid).toHaveBeenCalledWith(expect.objectContaining({ error: expect.any(String) }));
    onPageStatusSignal({
      page_status: {
        subscription_id: topics.page_status.subscription_id,
        kind: 'snapshot',
        changed: [{ url: limit, status }],
        error: null,
      },
    });
    expect(valid).toHaveBeenCalledWith(expect.objectContaining({ status }));
    await expect(lookupVideoId(oversized, new AbortController().signal)).resolves.toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    close();
    await vi.runAllTimersAsync();
    expect(subscribe).toHaveBeenLastCalledWith({ page_status: null, page_watch: null });
  });

  it('reopens a visible site port after hiding and accepts snapshots again after reconnect', async () => {
    const page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
    vi.stubGlobal('document', page);
    const { startVisiblePageStatuses, watchVisiblePageStatus, onPageStatusSignal } = await import(
      './visible-page-status'
    );
    const subscribe = vi.fn(),
      render = vi.fn();
    startVisiblePageStatuses(subscribe);
    const close = watchVisiblePageStatus(url, 'video', render);
    await vi.runAllTimersAsync();
    function send(subscription_id: number, file_id: number) {
      onPageStatusSignal({
        page_status: {
          subscription_id,
          kind: 'snapshot',
          error: null,
          changed: [{ url, status: { ...status, file_id } }],
        },
      });
    }
    send(1, 1);
    expect(render.mock.lastCall?.[0].fileId).toBe(1);
    page.visibilityState = 'hidden';
    page.dispatchEvent(new Event('visibilitychange'));
    await vi.runAllTimersAsync();
    expect(subscribe.mock.lastCall?.[0]).toEqual({ page_status: null, page_watch: null });
    page.visibilityState = 'visible';
    page.dispatchEvent(new Event('visibilitychange'));
    await vi.runAllTimersAsync();
    send(1, 2);
    expect(render).toHaveBeenCalledTimes(1);
    send(3, 3);
    onPageStatusSignal(null);
    send(3, 4);
    expect(render.mock.calls.map(([state]) => state.fileId)).toEqual([1, 3, 4]);
    close();
    await vi.runAllTimersAsync();
  });

  it('sends channel status to a new banner even without a storage change', async () => {
    const { startVisiblePageStatuses } = await import('./visible-page-status');
    const state = {
      kind: 'channel' as const,
      downloaded: null,
      fileId: null,
      queued: null,
      subscriptionId: 3,
      channelFolders: ['Archive'],
      channelHasAll: true,
      watch: null,
    };
    vi.mocked(channelState).mockResolvedValueOnce(state);
    startVisiblePageStatuses(vi.fn());
    const postMessage = vi.fn();
    openPage(url, 'channel', postMessage);
    await vi.runAllTimersAsync();
    expect(postMessage).toHaveBeenCalledExactlyOnceWith(state);
  });

  it.each([true, false])('merges independent topics, watch first %s', async (first) => {
    const { startVisiblePageStatuses, onPageStatusSignal } = await import('./visible-page-status');
    const send = vi.fn(),
      subscribe = vi.fn();
    startVisiblePageStatuses(subscribe);
    const close = openPage(url, 'video', send);
    await vi.runAllTimersAsync();
    const info = {
      video_id: 3,
      channel_id: null,
      opens: 1,
      played_seconds: 2,
      interest: null,
      profile: null,
      sympathy: null,
      channel_sympathy: null,
      vlc_opens: 0,
      vlc_played_seconds: 0,
    };
    const watch = () =>
      onPageStatusSignal({
        page_watch: { subscription_id: 2, kind: 'snapshot', error: null, changed: [{ url, status: info }] },
      });
    const local = () =>
      onPageStatusSignal({
        page_status: { subscription_id: 1, kind: 'snapshot', error: null, changed: [{ url, status }] },
      });
    (first ? watch : local)();
    expect(send.mock.lastCall?.[0]).toMatchObject(first ? { watch: info } : { status });
    const second = vi.fn();
    const hide = openPage(url, 'video', second);
    await vi.runAllTimersAsync();
    expect(second.mock.lastCall).toEqual(send.mock.lastCall);
    expect(subscribe).toHaveBeenCalledTimes(1);
    (first ? local : watch)();
    expect(send.mock.lastCall?.[0]).toMatchObject({ status, watch: info });
    onPageStatusSignal({ page_watch: { subscription_id: 2, kind: 'error', error: 'failed', changed: [] } });
    expect(send.mock.lastCall?.[0]).toMatchObject({ status, watchError: 'failed' });
    onPageStatusSignal({
      page_watch: {
        subscription_id: 2,
        kind: 'snapshot',
        error: null,
        changed: [{ url, status: { ...info, video_id: null } }],
      },
    });
    expect(send.mock.lastCall?.[0]).toMatchObject({ status, watch: null });
    hide();
    await vi.runAllTimersAsync();
    expect(subscribe).toHaveBeenCalledTimes(1);
    close();
    await vi.runAllTimersAsync();
    expect(subscribe.mock.lastCall?.[0]).toEqual({ page_status: null, page_watch: null });
    openPage(other, 'video', send);
    await vi.runAllTimersAsync();
    send.mockClear();
    local();
    watch();
    expect(send).not.toHaveBeenCalled();
  });
  it.each(['timeout', 'error', 'empty', 'cancel', 'disconnect', 'found'])(
    'releases hidden lookup on %s',
    async (reason) => {
      const { startVisiblePageStatuses, onPageStatusSignal, lookupVideoId } = await import('./visible-page-status');
      const subscribe = vi.fn();
      startVisiblePageStatuses(subscribe);
      const controller = new AbortController();
      const result = lookupVideoId(url, controller.signal);
      await vi.advanceTimersByTimeAsync(1);
      expect(subscribe.mock.lastCall?.[0]).toEqual({ page_watch: { subscription_id: 1, urls: [url] } });
      if (reason === 'cancel') controller.abort();
      else if (reason === 'disconnect') onPageStatusSignal(null);
      else if (reason !== 'timeout')
        onPageStatusSignal({
          page_watch: {
            subscription_id: 1,
            kind: reason === 'error' ? 'error' : 'snapshot',
            error: reason === 'error' ? 'failed' : null,
            changed:
              reason === 'found'
                ? [
                    {
                      url,
                      status: {
                        video_id: 7,
                        channel_id: null,
                        opens: 1,
                        played_seconds: 2,
                        interest: null,
                        profile: null,
                        sympathy: null,
                        channel_sympathy: null,
                        vlc_opens: 0,
                        vlc_played_seconds: 0,
                      },
                    },
                  ]
                : [],
          },
        });
      await vi.runAllTimersAsync();
      expect(await result).toBe(reason === 'found' ? 7 : null);
      expect(subscribe.mock.lastCall?.[0]).toEqual({ page_watch: null });
    },
  );
});
