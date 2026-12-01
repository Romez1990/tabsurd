import { connectedClient, getServerStatus, ServerUnreachableError } from '@/shared/api';
import { browser, hasSiteAccess } from '@/shared/browser';
import { refreshBannerState } from './banner-state';

/**
 * When the banner of a page is asked again (docs/extension/pages/site_page.md, section 3): only for the active tab of
 * a window that is not minimized. The queue changes are throttled, a switch to the tab or to its window is at once.
 */
const REFRESH_DELAY_MS = 2000;
const QUEUE_CHANGE_KEY = 'tabsurd.pageQueueChanged';

let scheduled: ReturnType<typeof setTimeout> | undefined;

/**
 * The queue or the subscriptions changed. The first change starts the timer and the rest wait for it: progress changes
 * the queue every second, and a timer restarted by each change would never fire.
 */
export function scheduleBannerRefresh(): void {
  if (scheduled !== undefined) return;
  scheduled = setTimeout(() => {
    scheduled = undefined;
    void refreshAfterQueueChange().catch(console.error);
  }, REFRESH_DELAY_MS);
}

/** Refresh popup rows on the same throttled queue changes used by the banner. */
export function watchPageQueueChanges(refresh: () => void): () => void {
  const listener = (changes: Record<string, unknown>, area: string) => {
    if (area === 'session' && QUEUE_CHANGE_KEY in changes) refresh();
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}

async function refreshAfterQueueChange(): Promise<void> {
  await browser.storage.session.set({ [QUEUE_CHANGE_KEY]: Date.now() });
  await refreshVisibleTabs();
}

/** The active tab of every window that is not minimized. */
async function refreshVisibleTabs(): Promise<void> {
  const windows = await browser.windows.getAll({ populate: true });
  for (const window of windows) {
    if (window.state === 'minimized') continue;
    const active = window.tabs?.find((tab) => tab.active);
    await refreshTabBanner(active?.url);
  }
}

/** The tab became active in its window. */
export async function onBannerTabActivated(info: { tabId: number }): Promise<void> {
  const tab = await browser.tabs.get(info.tabId).catch(() => undefined);
  await refreshTabBanner(tab?.url);
}

/** A window came back into focus: its active tab may have changed while it was away. */
export async function onBannerWindowFocused(windowId: number): Promise<void> {
  if (windowId === browser.windows.WINDOW_ID_NONE) return;
  const [tab] = await browser.tabs.query({ active: true, windowId });
  await refreshTabBanner(tab?.url);
}

async function refreshTabBanner(url: string | undefined): Promise<void> {
  if (!url || !/^https?:/i.test(url) || !(await hasSiteAccess()) || !(await connectedClient())) return;
  // While the service is down there is no banner to refresh (docs/extension/technologies.md, section 2.6.1).
  if ((await getServerStatus('local')) !== 'online') return;
  try {
    await refreshBannerState(url);
  } catch (error) {
    // The service is not running: the banner keeps what it showed. Anything else is a bug.
    if (!(error instanceof ServerUnreachableError)) throw error;
  }
}
