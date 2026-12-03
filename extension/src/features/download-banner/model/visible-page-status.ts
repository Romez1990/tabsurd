import type { ServiceMessage } from '@/shared/api';
import { type Browser, browser } from '@/shared/browser';
import { errorText } from '@/shared/lib';
import {
  applyPageStatus,
  type BannerState,
  publishPageStatusError,
  readBannerState,
  refreshBannerState,
  watchBannerState,
} from './banner-state';

const PORT = 'tabsurd:visible-page-status';
const REFRESH = 'tabsurd:refresh-page-status';
const UPDATE_DELAY_MS = 2000;
type PageKind = BannerState['kind'];
type StatusSignal = Extract<ServiceMessage, { page_status: unknown }>['page_status'];
type Page = { url: string; kind: PageKind };
type Consumer = { page?: Page };

const consumers = new Set<Consumer>();
const expected = new Map<string, number>();
const initialized = new Set<string>();
const revisions = new Map<string, number>();
let acknowledged = 0;
const pending = new Set<string>();
const refreshing = new Map<string, { again: boolean; done: Promise<void> }>();
let subscribe: ((urls: string[], subscriptionId: number) => void) | undefined;
let subscriptionId = 0;
let scheduled: ReturnType<typeof setTimeout> | undefined;
let subscriptionScheduled = false;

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

/** Keep only the addresses whose popup or banner is present (queues.md, section 6). */
export function startVisiblePageStatuses(updateSubscription: (urls: string[], subscriptionId: number) => void): void {
  subscribe = updateSubscription;
  browser.runtime.onConnect.addListener((port) => {
    if (port.name !== PORT) return;
    const consumer: Consumer = {};
    consumers.add(consumer);
    port.onMessage.addListener((message: unknown) => {
      const page = message as Partial<Page> | undefined;
      if (typeof page?.url !== 'string' || (page.kind !== 'video' && page.kind !== 'channel')) return;
      const { url } = page;
      const alreadyShown =
        initialized.has(page.url) && [...consumers].some((other) => other !== consumer && other.page?.url === page.url);
      consumer.page = { url: page.url, kind: page.kind };
      if (alreadyShown || page.kind === 'channel') {
        // Refreshing a channel can leave session storage unchanged, so reply to the new consumer directly.
        const ready = page.kind === 'channel' ? refreshDisplayedPage(page.url) : Promise.resolve();
        void ready
          .then(() => readBannerState(url))
          .then((state) => {
            if (state && consumers.has(consumer) && consumer.page?.url === url) port.postMessage(state);
          })
          .catch(console.error);
      }
      scheduleSubscription();
    });
    port.onDisconnect.addListener(() => {
      consumers.delete(consumer);
      scheduleSubscription();
    });
  });
  browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    const request = message as { type?: string; url?: string } | undefined;
    if (request?.type !== REFRESH || typeof request.url !== 'string') return false;
    void refreshDisplayedPage(request.url, true).then(
      () => sendResponse(true),
      (error: unknown) => {
        console.error(error);
        sendResponse(false);
      },
    );
    return true;
  });
}

/** Refresh only subscribed addresses signalled by Tidy Reel. */
export function onPageStatusSignal(signal: StatusSignal): void {
  if (signal.subscription_id > subscriptionId) return;
  if (signal.changed.length === 0) {
    if (signal.subscription_id !== subscriptionId) return;
    if (acknowledged === subscriptionId) initialized.clear();
    acknowledged = subscriptionId;
    for (const url of expected.keys()) {
      if (initialized.has(url)) continue;
      initialized.add(url);
      void refreshDisplayedPage(url).catch(console.error);
    }
    return;
  }
  for (const { url, status } of signal.changed) {
    const subscribedSince = expected.get(url);
    if (subscribedSince === undefined || signal.subscription_id < subscribedSince) continue;
    revisions.set(url, (revisions.get(url) ?? 0) + 1);
    void applyPageStatus(url, status).catch(console.error);
  }
}

/** Refresh the subscriptions of displayed channels after a change to the subscriptions list. */
export function onVisibleChannelSubscriptionsChanged(): void {
  for (const { page } of consumers) if (page?.kind === 'channel') pending.add(page.url);
  scheduleRefresh();
}

function scheduleSubscription(): void {
  if (subscriptionScheduled) return;
  subscriptionScheduled = true;
  setTimeout(() => {
    subscriptionScheduled = false;
    const urls = new Set<string>();
    for (const { page } of consumers) if (page?.kind === 'video') urls.add(page.url);
    if (urls.size === expected.size && [...urls].every((url) => expected.has(url))) return;
    for (const url of initialized) if (!urls.has(url)) initialized.delete(url);
    ++subscriptionId;
    for (const url of expected.keys()) if (!urls.has(url)) expected.delete(url);
    for (const url of urls) if (!expected.has(url)) expected.set(url, subscriptionId);
    subscribe?.([...expected.keys()], subscriptionId);
  }, 0);
}

function scheduleRefresh(): void {
  if (scheduled !== undefined || pending.size === 0) return;
  scheduled = setTimeout(() => {
    scheduled = undefined;
    const urls = [...pending];
    pending.clear();
    for (const url of urls) void refreshDisplayedPage(url, true).catch(console.error);
  }, UPDATE_DELAY_MS);
}

function refreshDisplayedPage(url: string, changed = false): Promise<void> {
  const page = [...consumers].find(({ page }) => page?.url === url)?.page;
  if (!page) return Promise.resolve();
  const current = refreshing.get(url);
  if (current) {
    current.again ||= changed;
    return current.done;
  }
  const task = { again: false, done: Promise.resolve() };
  const revision = revisions.get(url);
  const currentRevision = () => revisions.get(url) === revision;
  task.done = refreshBannerState(url, page.kind, currentRevision)
    .catch(async (error: unknown) => {
      if (page.kind === 'video' && currentRevision()) await publishPageStatusError(url, errorText(error));
      else console.error(error);
    })
    .finally(async () => {
      refreshing.delete(url);
      if (task.again) await refreshDisplayedPage(url);
    });
  refreshing.set(url, task);
  return task.done;
}
