import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { refreshBannerState } from './banner-state';

const { connect } = vi.hoisted(() => ({ connect: vi.fn() }));

vi.mock('@/shared/browser', () => ({
  browser: {
    runtime: {
      onConnect: { addListener: connect },
      onMessage: { addListener: vi.fn() },
    },
  },
}));
vi.mock('./banner-state', () => ({ refreshBannerState: vi.fn() }));

const url = 'https://example.com/video';
const other = 'https://example.com/other';

function openPage(address: string): () => void {
  const receive = vi.fn();
  const disconnect = vi.fn();
  connect.mock.lastCall?.[0]({
    name: 'tabsurd:visible-page-status',
    onMessage: { addListener: receive },
    onDisconnect: { addListener: disconnect },
  });
  receive.mock.lastCall?.[0]({ url: address, kind: 'video' });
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
    expect(refreshBannerState).toHaveBeenCalledExactlyOnceWith(url, 'video');

    closePopup();
    await vi.runAllTimersAsync();
    expect(subscribe).toHaveBeenCalledTimes(1);
    closeBanner();
    await vi.runAllTimersAsync();
    expect(subscribe.mock.lastCall).toEqual([[], 2]);
    onPageStatusSignal({ subscription_id: 1, changed: [url] });
    await vi.runAllTimersAsync();
    expect(refreshBannerState).toHaveBeenCalledTimes(1);
  });

  it('runs one follow-up when the visible address changes during a request', async () => {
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
    onPageStatusSignal({ subscription_id: 1, changed: [url, other] });
    onPageStatusSignal({ subscription_id: 1, changed: [url] });
    await vi.runAllTimersAsync();
    expect(refreshBannerState).toHaveBeenCalledTimes(1);
    finish();
    await vi.runAllTimersAsync();
    expect(vi.mocked(refreshBannerState).mock.calls).toEqual([
      [url, 'video'],
      [url, 'video'],
    ]);
  });
});
