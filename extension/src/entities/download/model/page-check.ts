import { browser } from '@/shared/browser';
import { errorText } from '@/shared/lib';
import { type ChannelCheck, type Check, checkChannel, checkVideo } from '../api/downloads';
import type { PageKind } from './pages';

const PREFIX = 'tabsurd.pageCheck.';
const ALARM = 'tabsurd.pageCheckCleanup';
const TTL_MS = 10 * 60_000;
const MESSAGE = 'tabsurd:check-page';
const MAX_CONCURRENT_CHECKS = 3;

type PageCheck = {
  url: string;
  kind: PageKind;
  expiresAt: number;
  pending?: true;
  queued?: true;
  error?: string;
  data?: Check | ChannelCheck;
};

type Job = { url: string; kind: PageKind; interactive: boolean; result: Promise<PageCheck> };
const running = new Map<number, Job>();
let storageWork: Promise<unknown> = Promise.resolve();
let activeChecks = 0;
const waiting: { job: Job; ready: () => void }[] = [];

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

/** Start the same check from the background when a site banner is about to be displayed. */
export function checkBannerPage(tabId: number, url: string, kind: PageKind): Promise<PageCheck> {
  return ensureCheck(tabId, url, kind, false, false);
}

function ensureCheck(
  tabId: number,
  url: string,
  kind: PageKind,
  retry: boolean,
  interactive: boolean,
): Promise<PageCheck> {
  const previous = running.get(tabId);
  if (previous?.url === url && previous.kind === kind) {
    previous.interactive ||= interactive;
    return previous.result;
  }

  const result: Promise<PageCheck> = Promise.resolve()
    .then(() => runCheck(tabId, job, retry))
    .finally(() => {
      if (running.get(tabId) === job) running.delete(tabId);
    });
  const job: Job = { url, kind, interactive, result };
  running.set(tabId, job);
  return result;
}

async function runCheck(tabId: number, job: Job, retry: boolean): Promise<PageCheck> {
  const { url, kind } = job;
  const key = PREFIX + tabId;
  const reusable = await serializeStorage(async () => {
    const tab = await browser.tabs.get(tabId);
    if (tab.url !== url || running.get(tabId) !== job) throw new Error('Вкладка перешла на другую страницу');
    const entry = await readPageCheck(tabId, url, kind);
    if (entry?.data || (entry?.error && !entry.pending && !retry)) {
      if (retry && tab.active && (await windowIsActive(tab.windowId))) {
        await browser.storage.session.set({ [key]: { ...entry, expiresAt: Date.now() + TTL_MS } });
      }
      return entry;
    }
    await browser.storage.session.set({
      [key]: {
        url,
        kind,
        expiresAt: Date.now() + TTL_MS,
        pending: true,
        queued: true,
        ...(entry?.error ? { error: entry.error } : {}),
      },
    });
    return undefined;
  });
  if (reusable) return reusable;

  const outcome = await withCheckSlot(job, async () => {
    await serializeStorage(async () => {
      if (running.get(tabId) !== job) throw new Error('Вкладка перешла на другую страницу');
      const entry = await readPageCheck(tabId, url, kind);
      if (entry) await browser.storage.session.set({ [key]: { ...entry, queued: undefined } });
    });
    try {
      return { data: kind === 'video' ? await checkVideo(url) : await checkChannel(url) };
    } catch (error) {
      return { error: errorText(error) };
    }
  });
  const result = { url, kind, expiresAt: Date.now() + TTL_MS, ...outcome };
  await serializeStorage(async () => {
    if (running.get(tabId) === job) await browser.storage.session.set({ [key]: result });
  });
  return result;
}

async function withCheckSlot<T>(job: Job, work: () => Promise<T>): Promise<T> {
  if (activeChecks < MAX_CONCURRENT_CHECKS) activeChecks++;
  else await new Promise<void>((ready) => waiting.push({ job, ready }));
  try {
    return await work();
  } finally {
    const priority = waiting.findIndex(({ job }) => job.interactive);
    const [next] = waiting.splice(Math.max(0, priority), 1);
    if (next) next.ready();
    else activeChecks--;
  }
}

function serializeStorage<T>(work: () => Promise<T>): Promise<T> {
  const result = storageWork.then(work);
  storageWork = result.catch(() => undefined);
  return result;
}

/** Register the background request handler, active-tab touches, and one-minute expiry sweep. */
export function startPageChecks(): void {
  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    const request = message as { type?: string; tabId?: number; url?: string; kind?: PageKind; retry?: boolean } | null;
    if (request?.type !== MESSAGE || typeof request.tabId !== 'number' || typeof request.url !== 'string') return false;
    const kind = request.kind === 'channel' ? 'channel' : 'video';
    void ensureCheck(request.tabId, request.url, kind, request.retry === true, true).then(
      sendResponse,
      (error: unknown) => sendResponse({ error: errorText(error) }),
    );
    return true;
  });
  browser.tabs.onRemoved.addListener((id) => void forget(id).catch(console.error));
  browser.tabs.onUpdated.addListener((id, change) => {
    if (change.url) void forget(id, change.url).catch(console.error);
  });
  browser.tabs.onActivated.addListener(({ windowId }) => void touchActive(windowId).catch(console.error));
  browser.windows.onFocusChanged.addListener((id) => {
    if (id !== browser.windows.WINDOW_ID_NONE) void touchActive(id).catch(console.error);
  });
  browser.windows.onBoundsChanged.addListener((window) => {
    if (window.id !== undefined) void touchActive(window.id).catch(console.error);
  });
  browser.alarms.onAlarm.addListener(({ name }) => {
    if (name === ALARM) void sweep().catch(console.error);
  });
  void browser.alarms
    .get(ALARM)
    .then(async (alarm) => {
      if (!alarm) await browser.alarms.create(ALARM, { periodInMinutes: 1 });
    })
    .catch(console.error);
}

async function forget(tabId: number, keepUrl?: string): Promise<void> {
  if (!keepUrl || running.get(tabId)?.url !== keepUrl) running.delete(tabId);
  await serializeStorage(async () => {
    const key = PREFIX + tabId;
    const entry = (await browser.storage.session.get(key))[key] as PageCheck | undefined;
    if (!keepUrl || entry?.url !== keepUrl) await browser.storage.session.remove(key);
  });
}

async function windowIsActive(windowId: number): Promise<boolean> {
  const window = await browser.windows.get(windowId);
  return window.focused && window.state !== 'minimized';
}

async function touchActive(windowId: number): Promise<void> {
  await serializeStorage(async () => {
    if (!(await windowIsActive(windowId))) return;
    const [tab] = await browser.tabs.query({ windowId, active: true });
    if (tab?.id === undefined || !tab.url) return;
    const key = PREFIX + tab.id;
    const entry = (await browser.storage.session.get(key))[key] as PageCheck | undefined;
    if (entry?.url === tab.url && !entry.pending && entry.expiresAt > Date.now()) {
      await browser.storage.session.set({ [key]: { ...entry, expiresAt: Date.now() + TTL_MS } });
    }
  });
}

async function sweep(): Promise<void> {
  await serializeStorage(async () => {
    const all = await browser.storage.session.get(null);
    const now = Date.now();
    const expired = Object.entries(all)
      .filter(([key, value]) => key.startsWith(PREFIX) && (value as PageCheck).expiresAt <= now)
      .map(([key]) => key);
    if (expired.length) await browser.storage.session.remove(expired);
  });
}
