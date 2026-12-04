import { browser } from 'wxt/browser';

export const LOCAL_SETTINGS_KEY = 'localSettings';

export type SiteSetting = 'sitesSavedBanner' | 'sitesDownloadBanner' | 'sitesWatchTracking';

/**
 * For scripts on sites: `onOff` runs once, when the setting is switched off on this computer. What is already
 * injected cannot be unloaded, so it removes itself (docs/extension/pages/site_page.md, section 0). Returns the unsubscribe.
 */
export function whenSiteSettingOff(setting: SiteSetting, onOff: () => void): () => void {
  const listener = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    if (area !== 'local' || !(LOCAL_SETTINGS_KEY in changes)) return;
    const next = changes[LOCAL_SETTINGS_KEY]?.newValue as Partial<Record<SiteSetting, boolean>> | undefined;
    if (next?.[setting] !== false) return;
    browser.storage.onChanged.removeListener(listener);
    onOff();
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}
