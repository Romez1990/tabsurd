import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { whenSiteSettingOff } from '@/shared/site-settings';
import { getSettings, updateSettings } from './settings';

describe('site settings', () => {
  afterEach(() => fakeBrowser.reset());

  it('are all on by default', async () => {
    expect(await getSettings()).toMatchObject({
      sitesSavedBanner: true,
      sitesDownloadBanner: true,
      sitesWatchTracking: true,
    });
  });

  it('tells a script on a site once, when its setting is switched off', async () => {
    const onOff = vi.fn();
    whenSiteSettingOff('sitesWatchTracking', onOff);
    await updateSettings({ sitesSavedBanner: false });
    expect(onOff).not.toHaveBeenCalled();
    await updateSettings({ sitesWatchTracking: false });
    await updateSettings({ sitesWatchTracking: true });
    await updateSettings({ sitesWatchTracking: false });
    expect(onOff).toHaveBeenCalledTimes(1);
  });
});

describe('hideThumbnails', () => {
  afterEach(() => fakeBrowser.reset());

  it('is off by default and kept between computers', async () => {
    expect((await getSettings()).hideThumbnails).toBe(false);
    await updateSettings({ hideThumbnails: true });
    expect((await fakeBrowser.storage.sync.get('settings')).settings).toMatchObject({ hideThumbnails: true });
  });
});
