import { type Browser, browser } from 'wxt/browser';
import { type BannerState, watchBannerState } from './state';

export const PORT = 'tabsurd:visible-page-status';
export const REFRESH = 'tabsurd:refresh-page-status';
const UPDATE_DELAY_MS = 2000;
type PageKind = BannerState['kind'];

/** Share the status of a displayed page with the background (queues.md, section 6). */
export function watchVisiblePageStatus(url: string, kind: PageKind, update: (state: BannerState) => void): () => void {
  let active = true;
  let receivedUpdate = false;
  const unwatch = watchBannerState(url, (state) => {
    receivedUpdate = true;
    update(state);
  });
  let port: Browser.runtime.Port | undefined;
  let reconnect: ReturnType<typeof setTimeout> | undefined;
  const sync = () => {
    if (document.visibilityState !== 'visible') {
      const disconnected = port;
      port = undefined;
      disconnected?.disconnect();
    } else if (active && !port) {
      const connected = browser.runtime.connect({ name: PORT });
      port = connected;
      receivedUpdate = false;
      connected.onMessage.addListener((state: BannerState) => {
        if (active && port === connected && !receivedUpdate) update(state);
      });
      connected.onDisconnect.addListener(() => {
        if (port !== connected) return;
        port = undefined;
        reconnect = setTimeout(sync, UPDATE_DELAY_MS);
      });
      try {
        connected.postMessage({ url, kind });
      } catch (error) {
        console.error(error);
      }
    }
  };
  document.addEventListener('visibilitychange', sync);
  sync();
  return () => {
    active = false;
    clearTimeout(reconnect);
    document.removeEventListener('visibilitychange', sync);
    const disconnected = port;
    port = undefined;
    disconnected?.disconnect();
    unwatch();
  };
}

/** Ask the background to refresh the shared status after a user action. */
export async function requestVisiblePageStatus(url: string): Promise<void> {
  await browser.runtime.sendMessage({ type: REFRESH, url });
}
