import { checkBannerPage, type FormMode, isSupportedDownloadPage, type PageKind, pageKind } from '@/entities/download';
import { connectedClient, getServerStatus, type ServerStatus, ServerUnreachableError } from '@/shared/api';
import { browser, hasSiteAccess } from '@/shared/browser';
import { getSettings } from '@/shared/config';
import {
  DOWNLOAD_INFO_GLOBAL,
  type DownloadBannerInfo,
  HIDE_BANNER_MESSAGE,
  OPEN_FORM_MESSAGE,
} from '@/shared/site-banner-messages';

export type { DownloadFrameMessage } from '@/shared/site-banner-messages';

import { downloadSiteMatches } from './site-rules';

/**
 * The "Download" banner on video and channel pages of known sites (docs/extension/pages/site_page.md,
 * section 3). Like "Already saved", its script is injected by the background script; the banner itself is the
 * extension page `download-banner.html` in an iframe at the bottom right. What it shows (queued, downloaded,
 * subscribed) is asked from the service by address, without contacting the site (`banner-state.ts`).
 * While Tidy Reel does not answer the banner disappears completely: the pages are not watched, so the
 * sites are not loaded; back online, the banner returns on the visible tabs
 * (docs/extension/technologies.md, section 2.6.1).
 */
const BANNER_SCRIPT = '/content-scripts/download-banner-loader.js';
const recent = new Map<number, { key: string }>();

const PENDING_FORM_KEY = 'tabsurd.downloadForm';
/** A mark older than this is a leftover of an earlier attempt, not a request to show the form. */
const PENDING_FORM_TTL = 15_000;

/** The form the popup shows at once: for which address and in which mode (docs/extension/pages/downloads.md, section 0.1). */
export interface PendingForm {
  tabId?: number | undefined;
  url: string;
  mode: FormMode;
  kind?: PageKind | undefined;
}

/**
 * Opens the popup straight with the form (docs/extension/pages/downloads.md, section 0): the background script
 * leaves a mark for the popup in `storage.session` and opens it. False if the browser did not open the popup.
 */
export async function openDownloadForm(
  url: string,
  mode: FormMode = 'download',
  kind?: PageKind,
  tabId?: number,
): Promise<boolean> {
  await browser.storage.session.set({ [PENDING_FORM_KEY]: { url, mode, kind, tabId, at: Date.now() } });
  try {
    await browser.action.openPopup();
    return true;
  } catch {
    // The browser window is not in focus.
    await browser.storage.session.remove(PENDING_FORM_KEY);
    return false;
  }
}

/** The popup asks what to show: the form that was requested, once. */
export async function takePendingForm(): Promise<PendingForm | null> {
  const stored = (await browser.storage.session.get(PENDING_FORM_KEY))[PENDING_FORM_KEY] as
    | (PendingForm & { at: number })
    | undefined;
  if (!stored) return null;
  await browser.storage.session.remove(PENDING_FORM_KEY);
  return Date.now() - stored.at <= PENDING_FORM_TTL
    ? { tabId: stored.tabId, url: stored.url, mode: stored.mode, kind: stored.kind }
    : null;
}

/** From the banner (an extension page in a frame): the background script opens the popup with the form. */
export async function requestDownloadForm(url: string, mode: FormMode = 'download', kind?: PageKind): Promise<boolean> {
  return Boolean(await browser.runtime.sendMessage({ type: OPEN_FORM_MESSAGE, url, mode, kind }));
}

/** Background script: answers `requestDownloadForm`. */
export function onDownloadFormMessage(
  message: unknown,
  sendResponse: (opened: boolean) => void,
  tab?: { id?: number | undefined; url?: string | undefined },
): boolean {
  const request = message as { type?: string; url?: string; mode?: FormMode; kind?: PageKind } | undefined;
  if (request?.type !== OPEN_FORM_MESSAGE || !request.url) return false;
  void openDownloadForm(request.url, request.mode, request.kind, tab?.url === request.url ? tab.id : undefined).then(
    sendResponse,
  );
  return true;
}

/** Returns the URL to check for saved matches only when download rules do not apply (site_page.md, section 1). */
export async function showDownloadBanner(
  tabId: number,
  expectedUrl?: string,
  phase: 'start' | 'complete' = 'start',
): Promise<string | undefined> {
  const url = await visiblePageUrl(tabId);
  if (!url || (expectedUrl && expectedUrl !== url)) return;
  const settings = await getSettings();
  const enabled = settings.sitesDownloadBanner && (await getServerStatus('local')) === 'online';
  // Deduplicate only consecutive events. Going back to the previous URL needs a new frame.
  const key = `${phase} ${enabled} ${url}`;
  if (recent.get(tabId)?.key === key) return;
  const request = { key };
  recent.set(tabId, request);
  setTimeout(() => {
    if (recent.get(tabId) === request) recent.delete(tabId);
  }, 2000);
  if (!enabled) return url;
  if (!(await hasSiteAccess())) return;
  if (!(await connectedClient())) return url;
  const custom = downloadSiteMatches(url, settings.downloadBannerSites);
  const supportedKind = custom
    ? (pageKind(url) ?? 'video')
    : await isSupportedDownloadPage(url).catch(nullIfUnreachable);
  if ((await visiblePageUrl(tabId)) !== url) {
    if (recent.get(tabId) === request) recent.delete(tabId);
    return;
  }
  if (!supportedKind) return url;
  if ((await getServerStatus('local')) !== 'online' || !(await getSettings()).sitesDownloadBanner) return url;
  const kind = supportedKind;
  void checkBannerPage(tabId, url, kind).catch(console.error);
  const info: DownloadBannerInfo = { kind, tabId, url };
  try {
    await browser.scripting.executeScript({
      target: { tabId },
      func: (name: string, value: DownloadBannerInfo) => {
        (globalThis as Record<string, unknown>)[name] = value;
      },
      args: [DOWNLOAD_INFO_GLOBAL, info],
    });
    await browser.scripting.executeScript({
      target: { tabId },
      files: [BANNER_SCRIPT as '/content-scripts/download-banner-loader.js'],
    });
  } catch {
    // The page closed or scripts cannot be injected into it.
  }
  return undefined;
}

async function visiblePageUrl(tabId: number): Promise<string | undefined> {
  const tab = await browser.tabs.get(tabId).catch(() => undefined);
  if (!tab?.active || !tab.url || !/^https?:/i.test(tab.url)) return undefined;
  const window = await browser.windows.get(tab.windowId).catch(() => undefined);
  return window && window.state !== 'minimized' ? tab.url : undefined;
}

/** A lost connection leaves the saved banner available. */
function nullIfUnreachable(error: unknown): null {
  if (error instanceof ServerUnreachableError) return null;
  throw error;
}

/**
 * The local service fell or came back (docs/extension/technologies.md, section 2.6.1): down — the
 * banners leave every tab at once; online again — the banner returns, but only on the visible tabs,
 * a hidden one checks its page when it is opened.
 */
export async function onLocalServerStatus(
  status: ServerStatus,
  showSiteBanner: (tabId: number, url?: string) => Promise<void>,
): Promise<void> {
  recent.clear();
  const tabs = await browser.tabs.query({});
  if (status !== 'online') {
    for (const tab of tabs)
      if (tab.id !== undefined && /^https?:/i.test(tab.url ?? ''))
        await browser.tabs.sendMessage(tab.id, { type: HIDE_BANNER_MESSAGE }).catch(() => undefined);
  }
  for (const tab of tabs) {
    if (tab.id === undefined || !tab.active || !/^https?:/i.test(tab.url ?? '')) continue;
    await showSiteBanner(tab.id, tab.url);
  }
}
