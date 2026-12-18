import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyPageStatus, readBannerState, refreshBannerState } from './banner-state';

const { connect } = vi.hoisted(() => ({ connect: vi.fn() }));

vi.mock('@/shared/browser', () => ({
  browser: {
    runtime: {
      onConnect: { addListener: connect },
      onMessage: { addListener: vi.fn() },
    },
  },
}));
vi.mock('./banner-state', () => ({
  applyPageStatus: vi.fn(async () => {}),
  readBannerState: vi.fn(),
  refreshBannerState: vi.fn(),
}));

const url = 'https://example.com/video';
const other = 'https://example.com/other';
const status = { downloaded: null, queued: 'New', paused: false, no_music: false, reupload: false };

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
    vi.mocked(refreshBannerState).mockResolvedValue(undefined);
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('shares one subscription and request for popup and banner until both close', async () => {
    const { startVisiblePageStatuses, onPageStatusSignal } = await import('./visible-page-status');
    const subscribe = vi.fn();
    startVisiblePageStatuses(subscribe);
    const closePopup = openPage(url);
    const closeBanner = openPage(url);
    await vi.runAllTimersAsync();
    expect(subscribe.mock.calls).toEqual([[[url], 1]]);
    onPageStatusSignal({ subscription_id: 1, changed: [] });
    expect(refreshBannerState).toHaveBeenCalledExactlyOnceWith(url, 'video', expect.any(Function));

    closePopup();
    await vi.runAllTimersAsync();
    expect(subscribe).toHaveBeenCalledTimes(1);
    closeBanner();
    await vi.runAllTimersAsync();
    expect(subscribe.mock.lastCall).toEqual([[], 2]);
    onPageStatusSignal({ subscription_id: 1, changed: [{ url, status }] });
    await vi.runAllTimersAsync();
    expect(refreshBannerState).toHaveBeenCalledTimes(1);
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
    vi.mocked(readBannerState).mockResolvedValueOnce(state);
    startVisiblePageStatuses(vi.fn());
    const postMessage = vi.fn();
    openPage(url, 'channel', postMessage);
    await vi.runAllTimersAsync();
    expect(postMessage).toHaveBeenCalledExactlyOnceWith(state);
  });

  it('applies the pushed status without another HTTP request during initial loading', async () => {
    const { startVisiblePageStatuses, onPageStatusSignal } = await import('./visible-page-status');
    startVisiblePageStatuses(vi.fn());
    openPage(url);
    await vi.runAllTimersAsync();
    let finish!: () => void;
    vi.mocked(refreshBannerState).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    onPageStatusSignal({ subscription_id: 1, changed: [] });
    onPageStatusSignal({
      subscription_id: 1,
      changed: [
        { url, status },
        { url: other, status },
      ],
    });
    onPageStatusSignal({ subscription_id: 1, changed: [{ url, status }] });
    await vi.runAllTimersAsync();
    expect(refreshBannerState).toHaveBeenCalledTimes(1);
    finish();
    await vi.runAllTimersAsync();
    expect(refreshBannerState).toHaveBeenCalledTimes(1);
    expect(applyPageStatus).toHaveBeenCalledWith(url, status);
    expect(applyPageStatus).not.toHaveBeenCalledWith(other, status);
    expect(vi.mocked(refreshBannerState).mock.calls[0]?.[2]?.()).toBe(false);
  });
});
