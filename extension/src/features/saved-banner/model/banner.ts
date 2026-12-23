import { findSavedByUrl, type SavedMatch, savedItemPageUrl } from '@/entities/saved';
import { browser, hasSiteAccess } from '@/shared/browser';
import { getSettings } from '@/shared/config';
import { MATCHES_GLOBAL } from '@/shared/site-banner-messages';
import { openNextTab } from '@/shared/tab-opening';

export type { BannerFrameMessage } from '@/shared/site-banner-messages';

/**
 * The "Already saved" banner on a site (docs/extension/pages/saved.md, section 1). Its script is not listed
 * in the manifest: the background script injects it only when the tab address is saved and there is site access.
 * The banner itself is the extension page `saved-banner.html` in an iframe; the found records are passed in its address
 * so the database is not read twice. The banner is injected as soon as the tab starts loading a new address,
 * without waiting for images and the rest.
 */

const BANNER_SCRIPT = '/content-scripts/saved-banner-loader.js';

/** Opens "Saved" with the record expanded and tab `tabUrl` highlighted, from the banner and from the popup. */
export async function openSavedItem(id: string, tabUrl: string): Promise<void> {
  await openNextTab({ url: savedItemPageUrl(id, tabUrl) });
}

/** Shows saved matches after download eligibility has been ruled out (site_page.md, section 1). */
export async function showBannerIfSaved(tabId: number, url: string): Promise<void> {
  if (!(await getSettings()).sitesSavedBanner || !(await hasSiteAccess())) return;
  const matches = await findSavedByUrl(url);
  if (matches.length === 0) return;
  try {
    await browser.scripting.executeScript({
      target: { tabId },
      injectImmediately: true,
      func: (name: string, value: SavedMatch[], url: string) => {
        (globalThis as Record<string, unknown>)[name] = { matches: value, url };
      },
      args: [MATCHES_GLOBAL, matches, url],
    });
    await browser.scripting.executeScript({
      target: { tabId },
      injectImmediately: true,
      files: [BANNER_SCRIPT as '/content-scripts/saved-banner-loader.js'],
    });
  } catch {
    // The page closed or scripts cannot be injected into it (Chrome Web Store and the like).
  }
}
