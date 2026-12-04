import { browser } from 'wxt/browser';
import { hideDownloadBanner, mountDownloadBanner } from '@/app/site-banners';
import { HIDE_BANNER_MESSAGE } from '@/shared/site-banner-messages';

// The "Download" banner. Not in the manifest: the background script injects it (features/download-banner).
export default defineContentScript({
  registration: 'runtime',
  main() {
    mountDownloadBanner();
    // Tidy Reel stopped answering: the banner goes away and the page is not watched, so the site is not
    // loaded (docs/extension/technologies.md, section 2.6.1).
    browser.runtime.onMessage.addListener((message: unknown) => {
      if ((message as { type?: string } | undefined)?.type === HIDE_BANNER_MESSAGE) hideDownloadBanner();
    });
  },
});
