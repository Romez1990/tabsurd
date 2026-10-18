import { type FormMode, knownDownload, type PageKind, pageKind } from '@/entities/download';
import { connectedClient, ServiceUnreachableError } from '@/shared/api';
import { browser, hasSiteAccess } from '@/shared/browser';
import { displayPath } from '@/shared/lib';

/**
 * The "Download" banner on video and channel pages of known sites (docs/extension/pages/site_page.md,
 * section 3). Like "Already saved", its script is injected by the background script; the banner itself is the
 * extension page `download-banner.html` in an iframe at the bottom right. "Already downloaded" is asked from the service by address,
 * without contacting the site.
 */
const BANNER_SCRIPT = '/content-scripts/download-banner-loader.js';
export const DOWNLOAD_BANNER_PAGE = '/download-banner.html';
export const DOWNLOAD_INFO_GLOBAL = '__tabsurdDownloadInfo';

export interface DownloadBannerInfo {
  kind: PageKind;
  /** Where the already downloaded video is now. */
  downloaded: string | null;
}

export type DownloadFrameMessage =
  | { tabsurd: 'download-banner-height'; height: number }
  | { tabsurd: 'download-banner-close' };

const recent = new Set<string>();

const OPEN_FORM_MESSAGE = 'tabsurd:open-download-form';
const PENDING_FORM_KEY = 'tabsurd.downloadForm';
const QUEUED_NOTE_KEY = 'tabsurd.downloadQueued';
/** A mark older than this is a leftover of an earlier attempt, not a request to show the form. */
const PENDING_FORM_TTL = 15_000;

/** The form the popup shows at once: for which address and in which mode (docs/extension/pages/downloads.md, section 0.1). */
export interface PendingForm {
  url: string;
  mode: FormMode;
}

/**
 * Opens the popup straight with the form (docs/extension/pages/downloads.md, section 0): the background script
 * leaves a mark for the popup in `storage.session` and opens it. False if the browser did not open the popup.
 */
export async function openDownloadForm(url: string, mode: FormMode = 'download'): Promise<boolean> {
  await browser.storage.session.set({ [PENDING_FORM_KEY]: { url, mode, at: Date.now() } });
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
  return Date.now() - stored.at <= PENDING_FORM_TTL ? { url: stored.url, mode: stored.mode } : null;
}

/** From the banner (an extension page in a frame): the background script opens the popup with the form. */
export async function requestDownloadForm(url: string, mode: FormMode = 'download'): Promise<boolean> {
  return Boolean(await browser.runtime.sendMessage({ type: OPEN_FORM_MESSAGE, url, mode }));
}

/** Background script: answers `requestDownloadForm`. */
export function onDownloadFormMessage(message: unknown, sendResponse: (opened: boolean) => void): boolean {
  const request = message as { type?: string; url?: string; mode?: FormMode } | undefined;
  if (request?.type !== OPEN_FORM_MESSAGE || !request.url) return false;
  void openDownloadForm(request.url, request.mode).then(sendResponse);
  return true;
}

/** The first and the last path parts of the folder as "Model/Tag", for the line "In the queue". */
function queuedLabel(folder: string): string {
  return displayPath(folder).split('/').filter(Boolean).slice(-2).join('/');
}

/** After queueing: the banner of the page shows "In the queue" (the popup closes and cannot tell the page itself). */
export async function noteQueued(url: string, folder: string): Promise<void> {
  await browser.storage.session.set({ [QUEUED_NOTE_KEY]: { url, text: `✓ В очереди: ${queuedLabel(folder)}` } });
}

/** The banner follows the note about its own page; returns the unsubscribe function. */
export function watchQueuedNote(url: string, onNote: (text: string) => void): () => void {
  const listener = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    const note = changes[QUEUED_NOTE_KEY]?.newValue as { url: string; text: string } | undefined;
    if (area === 'session' && note?.url === url) onNote(note.text);
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}

export async function showDownloadBanner(tabId: number, url: string | undefined): Promise<void> {
  if (!url || !/^https?:/i.test(url)) return;
  const kind = pageKind(url);
  if (!kind) return;
  // An address change and load completion often come back to back: the banner is injected once.
  const key = `${tabId} ${url}`;
  if (recent.has(key)) return;
  recent.add(key);
  setTimeout(() => recent.delete(key), 2000);
  if (!(await hasSiteAccess()) || !(await connectedClient())) return;
  const downloaded =
    kind === 'video' ? ((await knownDownload(url).catch(nullIfUnreachable))?.downloaded ?? null) : null;
  const info: DownloadBannerInfo = { kind, downloaded };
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
}

/** The banner still shows when the service is down, just without "Already downloaded". */
function nullIfUnreachable(error: unknown): null {
  if (error instanceof ServiceUnreachableError) return null;
  throw error;
}
