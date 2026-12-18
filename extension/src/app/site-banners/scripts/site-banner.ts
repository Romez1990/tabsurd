import { browser } from 'wxt/browser';
import { HIDE_BANNER_MESSAGE, PAGE_CHANGED_MESSAGE } from '@/shared/site-banner-messages';
import { whenSiteSettingOff } from '@/shared/site-settings';

type Banner = 'download' | 'saved';
interface ActiveBanner {
  kind: Banner;
  url: string;
  remove: () => void;
}

// Both independently injected loaders share the extension's isolated world.
const scope = globalThis as typeof globalThis & { __tabsurdActiveBanner?: ActiveBanner };

/** Keeps one frame and its listeners on the current page (site_page.md, section 1). */
export function attachSiteBanner(
  kind: Banner,
  frame: HTMLIFrameElement,
  onMessage: (event: MessageEvent) => void,
): void {
  const url = location.href;
  const active = scope.__tabsurdActiveBanner;
  if (active?.url === url && (active.kind === kind || active.kind === 'download')) return;
  active?.remove();

  const remove = () => {
    frame.remove();
    window.removeEventListener('message', onMessage);
    browser.runtime.onMessage.removeListener(onUpdate);
    stopSettings();
    delete scope.__tabsurdActiveBanner;
  };
  const onUpdate = (message: unknown) => {
    const type = (message as { type?: string } | undefined)?.type;
    if (type === PAGE_CHANGED_MESSAGE && url !== location.href) remove();
    if (type === HIDE_BANNER_MESSAGE && kind === 'download') remove();
  };
  const stopSettings = whenSiteSettingOff(kind === 'download' ? 'sitesDownloadBanner' : 'sitesSavedBanner', remove);
  scope.__tabsurdActiveBanner = { kind, url, remove };
  browser.runtime.onMessage.addListener(onUpdate);
  window.addEventListener('message', onMessage);
  document.documentElement.append(frame);
}

/** Closes only the banner that sent the request (site_page.md, section 1). */
export function closeSiteBanner(kind: Banner): void {
  const active = scope.__tabsurdActiveBanner;
  if (active?.kind === kind) active.remove();
}
