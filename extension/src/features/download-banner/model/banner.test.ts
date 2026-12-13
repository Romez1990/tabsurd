import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OPEN_FORM_MESSAGE } from '@/shared/site-banner-messages';
import { onDownloadFormMessage, showDownloadBanner, takePendingForm } from './banner';

const { getTab, getWindow, checkPage, supported } = vi.hoisted(() => ({
  getTab: vi.fn(),
  getWindow: vi.fn(),
  checkPage: vi.fn(),
  supported: vi.fn(),
}));
vi.mock('@/entities/download', () => ({
  checkBannerPage: checkPage,
  isSupportedDownloadPage: supported,
  pageKind: () => 'video',
}));
vi.mock('@/shared/api', () => ({
  connectedClient: async () => ({}),
  getServerStatus: async () => 'online',
}));
vi.mock('@/shared/browser', () => ({
  browser: {
    storage: {
      session: {
        get: async () => ({ ...stored }),
        set: async (values: Record<string, unknown>) => Object.assign(stored, values),
        remove: async (key: string) => {
          delete stored[key];
        },
      },
    },
    action: { openPopup: async () => undefined },
    tabs: { get: getTab },
    windows: { get: getWindow },
    scripting: { executeScript: vi.fn() },
  },
  hasSiteAccess: async () => true,
}));
vi.mock('@/shared/config', () => ({
  getSettings: async () => ({ sitesDownloadBanner: true, downloadBannerSites: [] }),
}));

const stored: Record<string, unknown> = {};
const url = 'https://example.com/video';

describe('automatic banner checks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkPage.mockResolvedValue(undefined);
    supported.mockResolvedValue('video');
    vi.useFakeTimers();
  });

  afterEach(async () => {
    await vi.runAllTimersAsync();
    vi.useRealTimers();
  });

  it.each([
    [false, 'normal'],
    [true, 'minimized'],
  ])('skips hidden tabs (active: %s, window: %s)', async (active, state) => {
    getTab.mockResolvedValue({ active, url, windowId: 1 });
    getWindow.mockResolvedValue({ state });
    await showDownloadBanner(1, url);
    expect(supported).not.toHaveBeenCalled();
    expect(checkPage).not.toHaveBeenCalled();
  });

  it('starts on activation and shares the tab check', async () => {
    getTab.mockResolvedValue({ active: true, url, windowId: 1 });
    getWindow.mockResolvedValue({ state: 'normal' });
    await showDownloadBanner(1);
    await showDownloadBanner(1, url);
    expect(checkPage).toHaveBeenCalledExactlyOnceWith(1, url, 'video');
  });
});

it.each(['download', 'subscribe', 'edit'])('consumes the direct %s request exactly once', async (mode) => {
  expect(await takePendingForm()).toBeNull();
  const opened = new Promise<boolean>((resolve) =>
    onDownloadFormMessage({ type: OPEN_FORM_MESSAGE, url, kind: 'channel', mode }, resolve, { id: 5, url }),
  );
  expect(await opened).toBe(true);
  expect(await takePendingForm()).toEqual({ url, tabId: 5, kind: 'channel', mode });
  expect(await takePendingForm()).toBeNull();
});
it('does not use the extension tab for a link from the videos page', async () => {
  await new Promise<boolean>((resolve) =>
    onDownloadFormMessage({ type: OPEN_FORM_MESSAGE, url }, resolve, {
      id: 7,
      url: 'chrome-extension://example/app.html#videos',
    }),
  );
  expect((await takePendingForm())?.tabId).toBeUndefined();
});
