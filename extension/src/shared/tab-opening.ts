import { browser } from 'wxt/browser';

export async function nextTabPosition(windowId?: number) {
  const scope = windowId === undefined ? { currentWindow: true } : { windowId };
  const [active] = await browser.tabs.query({ active: true, ...scope });
  return active ? { windowId: active.windowId, index: active.index + 1 } : { windowId };
}

export async function openNextTab(options: { url: string; active?: boolean }) {
  return browser.tabs.create({ ...options, ...(await nextTabPosition()) });
}
