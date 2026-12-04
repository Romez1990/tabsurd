import { useEffect, useState } from 'react';
import { browser } from '@/shared/browser';
import { SEEK_NOW_MESSAGE } from '@/shared/watch-messages';

/**
 * The tab of the video the player shows (docs/extension/technologies.md, section 2.7): whether it is still open,
 * going to it and seeking its video. The player never opens a tab again.
 */

/** Whether the tab still shows the page of the video: the address without `#` is the same. */
export function isSamePage(tabUrl: string | undefined, url: string): boolean {
  if (!tabUrl) return false;
  try {
    const a = new URL(tabUrl);
    const b = new URL(url);
    a.hash = '';
    b.hash = '';
    return a.href === b.href;
  } catch {
    return false; // not an address: an internal page of Chrome, nothing to compare
  }
}

/** Whether the tab is open with the page of the video; follows its closing and its navigation. */
export function useTabOpen(tabId: number | null, url: string | null): boolean {
  const [isOpen, setOpen] = useState(false);
  useEffect(() => {
    if (tabId === null || !url) {
      setOpen(false);
      return;
    }
    const check = () =>
      void browser.tabs
        .get(tabId)
        .then((tab) => setOpen(isSamePage(tab.url, url)))
        // The tab was closed: `tabs.get` fails for an id that is gone.
        .catch(() => setOpen(false));
    check();
    const onRemoved = (closed: number) => closed === tabId && setOpen(false);
    const onUpdated = (changed: number, change: { url?: string }) =>
      changed === tabId && change.url !== undefined && setOpen(isSamePage(change.url, url));
    browser.tabs.onRemoved.addListener(onRemoved);
    browser.tabs.onUpdated.addListener(onUpdated);
    return () => {
      browser.tabs.onRemoved.removeListener(onRemoved);
      browser.tabs.onUpdated.removeListener(onUpdated);
    };
  }, [tabId, url]);
  return isOpen;
}

/** «Перейти к вкладке»: the tab becomes active and its window comes to the front. */
export async function showTab(tabId: number): Promise<void> {
  const tab = await browser.tabs.update(tabId, { active: true });
  if (tab?.windowId !== undefined) await browser.windows.update(tab.windowId, { focused: true });
}

/** A click on the watch map: the script of watch tracking in every frame of the tab seeks its player. */
export async function seekTab(tabId: number, seconds: number): Promise<void> {
  await browser.tabs.sendMessage(tabId, { type: SEEK_NOW_MESSAGE, seconds });
}
