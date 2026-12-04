import { browser } from 'wxt/browser';
import type { LocalServiceSchemas } from '@/shared/api';

type Check = LocalServiceSchemas['local_service__schemas__downloads__CheckResponse'];
type ChannelCheck = LocalServiceSchemas['ChannelCheckResponse'];
type PageKind = 'video' | 'channel';

export const PREFIX = 'tabsurd.pageCheck.';
export const MESSAGE = 'tabsurd:check-page';

export type PageCheck = {
  url: string;
  kind: PageKind;
  expiresAt: number;
  pending?: true;
  queued?: true;
  error?: string;
  data?: Check | ChannelCheck;
};

/** Read the shared result before requesting work, so clients can retain the previous error while retrying. */
export async function readPageCheck(
  tabId: number,
  url: string,
  kind: PageKind = 'video',
): Promise<PageCheck | undefined> {
  const key = PREFIX + tabId;
  const entry = (await browser.storage.session.get(key))[key] as PageCheck | undefined;
  return entry?.url === url && entry.kind === kind && entry.expiresAt > Date.now() ? entry : undefined;
}

/** Follow only this page's progress (site_page.md, section 4). */
export function watchPageCheck(tabId: number, url: string, update: (entry: PageCheck | undefined) => void): () => void {
  const key = PREFIX + tabId;
  const listener = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    if (area !== 'session' || !changes[key]) return;
    const entry = changes[key].newValue as PageCheck | undefined;
    update(entry?.url === url ? entry : undefined);
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}

/** Request the single background check for a tab and its current page. */
export async function requestPageCheck(tabId: number, url: string, retry: boolean, kind?: 'video'): Promise<Check>;
export async function requestPageCheck(
  tabId: number,
  url: string,
  retry: boolean,
  kind: PageKind,
): Promise<Check | ChannelCheck>;
export async function requestPageCheck(tabId: number, url: string, retry: boolean, kind: PageKind = 'video') {
  const result = (await browser.runtime.sendMessage({ type: MESSAGE, tabId, url, kind, retry })) as
    | PageCheck
    | undefined;
  if (result?.data) return result.data;
  throw new Error(result?.error ?? 'Проверка страницы прервана');
}
