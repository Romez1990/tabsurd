import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { getSettings, updateSettings, whenSiteSettingOff } from './settings';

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
