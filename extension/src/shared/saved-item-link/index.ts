import { browser } from 'wxt/browser';

/** Address of the "Saved" page with record `id` expanded and the tab with address `tabUrl` highlighted. */
export function savedItemPageUrl(id: string, tabUrl?: string, occurrence?: number): string {
  const tab = tabUrl ? `/${encodeURIComponent(tabUrl)}${occurrence === undefined ? '' : `/${occurrence}`}` : '';
  return `${browser.runtime.getURL('/app.html')}#saved/${encodeURIComponent(id)}${tab}`;
}
