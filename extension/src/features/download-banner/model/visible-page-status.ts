import { type BannerState, PORT, REFRESH } from '@/shared/page-status';

export { requestVisiblePageStatus, watchVisiblePageStatus } from '@/shared/page-status';

import type { ServiceMessage, ServiceTopics } from '@/shared/api';
import { browser } from '@/shared/browser';
import { channelState } from './banner-state';

type Page = { url: string; kind: BannerState['kind'] };
type Consumer = { page?: Page; send: (value: BannerState) => void };
type Topics = Pick<ServiceTopics, 'page_status' | 'page_watch'>;
type Signal = Extract<ServiceMessage, { page_status: unknown } | { page_watch: unknown }>;
const consumers = new Set<Consumer>();
const states = new Map<string, BannerState>();
const answered = new Set<string>();
const waiting = new Map<string, Set<(id: number | null) => void>>();
const topics: Topics = {};
let subscribe: ((pages: Topics) => void) | undefined;
let scheduled = false;
let generation = 0;
const pending = new Set<string>();
let channelTimer: ReturnType<typeof setTimeout> | undefined;
const refreshing = new Map<string, Promise<void>>();

// PageStatusTopic validates Unicode code points on the service.
const MAX_URL_LENGTH = 2000;

function acceptsPageUrl(url: string): boolean {
  return url.length > 0 && (url.length <= MAX_URL_LENGTH || Array.from(url).length <= MAX_URL_LENGTH);
}

function publish(url: string, state: BannerState) {
  if (state.kind === 'video') states.set(url, state);
  for (const consumer of consumers) {
    if (consumer.page?.url === url && consumer.page.kind === state.kind) consumer.send(state);
  }
}

export function startVisiblePageStatuses(update: (pages: Topics) => void): void {
  subscribe = update;
  browser.runtime.onConnect.addListener((port) => {
    if (port.name !== PORT) return;
    const consumer: Consumer = {
      send: (state) => {
        try {
          port.postMessage(state);
        } catch {
          consumers.delete(consumer);
          scheduleSubscription();
        }
      },
    };
    consumers.add(consumer);
    port.onMessage.addListener((message: unknown) => {
      const page = message as Partial<Page> | undefined;
      if (typeof page?.url !== 'string' || (page.kind !== 'video' && page.kind !== 'channel')) return;
      if (page.kind === 'video' && !acceptsPageUrl(page.url)) {
        delete consumer.page;
        consumer.send({
          kind: 'video',
          downloaded: null,
          fileId: null,
          queued: null,
          subscriptionId: null,
          watch: null,
          error: 'Адрес страницы должен содержать от 1 до 2000 символов',
        });
        scheduleSubscription();
        return;
      }
      consumer.page = { url: page.url, kind: page.kind };
      if (page.kind === 'channel') void refreshChannel(page.url);
      else {
        const current = states.get(page.url);
        if (current) consumer.send(current);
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
    const url = request.url;
    if ([...consumers].some((c) => c.page?.url === url && c.page.kind === 'channel')) {
      void refreshChannel(url, true).then(() => sendResponse(true));
      return true;
    }
    const state = states.get(url);
    if (state?.error || state?.watchError)
      sync(state.error && state.watchError ? 'both' : state.error ? 'page_status' : 'page_watch');
    sendResponse(true);
    return false;
  });
}

function scheduleSubscription() {
  if (scheduled) return;
  scheduled = true;
  setTimeout(() => {
    scheduled = false;
    sync(false);
  }, 0);
}

function sync(retry: false | 'both' | 'page_watch' | 'page_status') {
  const visible = new Set<string>();
  for (const { page } of consumers) if (page?.kind === 'video') visible.add(page.url);
  for (const url of states.keys()) if (!visible.has(url)) states.delete(url);
  const watch = new Set([...visible, ...waiting.keys()]);
  let changed = false;
  for (const key of ['page_status', 'page_watch'] as const) {
    const urls = key === 'page_status' ? visible : watch;
    const old = topics[key]?.urls ?? [];
    if (
      ((retry !== key && retry !== 'both') || !urls.size) &&
      old.length === urls.size &&
      old.every((url) => urls.has(url))
    )
      continue;
    if (key === 'page_watch') answered.clear();
    topics[key] = urls.size ? { urls: [...urls], subscription_id: ++generation } : null;
    changed = true;
  }
  if (changed) subscribe?.({ ...topics });
}

function finish(url: string, id: number | null) {
  for (const done of waiting.get(url) ?? []) done(id);
}

export function lookupVideoId(url: string, signal: AbortSignal): Promise<number | null> {
  if (!acceptsPageUrl(url)) return Promise.resolve(null);
  const known = states.get(url)?.watch?.video_id;
  if (signal.aborted || known != null) return Promise.resolve(signal.aborted ? null : (known ?? null));
  return new Promise((resolve) => {
    const group = waiting.get(url) ?? new Set();
    const cancel = () => done(null);
    const timer = setTimeout(cancel, 10000);
    const done = (id: number | null) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      group.delete(done);
      if (!group.size) waiting.delete(url);
      scheduleSubscription();
      resolve(id);
    };
    signal.addEventListener('abort', cancel);
    group.add(done);
    waiting.set(url, group);
    if (answered.has(url)) sync('page_watch');
    else scheduleSubscription();
  });
}

export function onPageStatusSignal(message: Signal | null): void {
  if (!message) {
    answered.clear();
    states.clear();
    for (const url of waiting.keys()) finish(url, null);
    return;
  }
  const watch = 'page_watch' in message;
  const signal = watch ? message.page_watch : message.page_status;
  const topic = watch ? topics.page_watch : topics.page_status;
  if (!topic || topic.subscription_id !== signal.subscription_id) return;
  const changed = new Map(signal.changed.map((row) => [row.url, row.status] as const));
  for (const url of topic.urls) {
    if (signal.kind === 'update' && !changed.has(url)) continue;
    const value = changed.get(url);
    const error = signal.error ?? undefined;
    const previous: BannerState = states.get(url) ?? {
      kind: 'video',
      downloaded: null,
      fileId: null,
      queued: null,
      subscriptionId: null,
      watch: null,
    };
    if (watch) {
      answered.add(url);
      const info = value && 'video_id' in value ? value : null;
      if (topics.page_status?.urls.includes(url))
        publish(url, {
          ...previous,
          watchError: error,
          watch: error ? previous.watch : info?.video_id == null ? null : info,
        });
      finish(url, info?.video_id ?? null);
    } else if (value && 'downloaded' in value) {
      publish(url, {
        ...previous,
        error: undefined,
        status: value,
        downloaded: value.downloaded,
        fileId: value.file_id ?? null,
        queued: value.queued,
      });
    } else if (error) publish(url, { ...previous, error });
  }
}

export function onVisibleChannelSubscriptionsChanged(): void {
  for (const { page } of consumers) if (page?.kind === 'channel') pending.add(page.url);
  if (!pending.size || channelTimer !== undefined) return;
  channelTimer = setTimeout(() => {
    channelTimer = undefined;
    for (const url of pending) void refreshChannel(url, true);
    pending.clear();
  }, 2000);
}

function refreshChannel(url: string, again = false): Promise<void> {
  if (![...consumers].some((c) => c.page?.kind === 'channel' && c.page.url === url)) return Promise.resolve();
  const current = refreshing.get(url);
  if (current) return again ? current.then(() => refreshChannel(url)) : current;
  const task = channelState(url)
    .then((state) => publish(url, state))
    .catch((error: unknown) => console.error(error))
    .finally(() => refreshing.delete(url));
  refreshing.set(url, task);
  return task;
}
