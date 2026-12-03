import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { showDownloadBanner } from './banner';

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
    tabs: { get: getTab },
    windows: { get: getWindow },
    scripting: { executeScript: vi.fn() },
  },
  hasSiteAccess: async () => true,
}));
vi.mock('@/shared/config', () => ({
  getSettings: async () => ({ sitesDownloadBanner: true, downloadBannerSites: [] }),
}));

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
