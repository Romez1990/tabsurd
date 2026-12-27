import { getSettings } from '@/shared/config';
import type { components } from './schema';

/**
 * The WebSocket `/api/ws` of the local service (docs/extension/queues.md, section 6;
 * tidy-reel/docs/local_service/local_service.md, section 7.7): the key first, then the topics;
 * the service sends snapshots and events itself. Reconnects after 5 seconds, then less often,
 * up to once a minute; the background script asks for a fixed 5-second pause (section 2.6.1).
 */

type S = components['schemas'];
export type PlayerTopic = S['NowPlayingTopic'];
export type BrowserPlayback = S['BrowserPlayback'];
export type NowPlayingMessage = S['NowPlayingMessage'];
/** Fields with defaults may be left out: the generator marks them required. */
export type QueueTopic = Partial<S['QueueTopic']>;
export type ServiceTopics = Partial<Omit<S['Topics'], 'downloads' | 'recompress'>> & {
  downloads?: QueueTopic | null;
  recompress?: QueueTopic | null;
};
export type ServiceMessage =
  | S['AttentionMessage']
  | S['DownloadsMessage']
  | S['RecompressMessage']
  | S['SubscriptionsMessage']
  | S['PageStatusMessage']
  | S['PageWatchMessage']
  | S['TrashMessage']
  | S['UnfinishedMessage']
  | S['NeedCookiesMessage']
  | S['SubscriptionFoundMessage']
  | S['SubscriptionDownloadedMessage']
  | S['PrimeTimeMessage']
  | S['EncodingSpeedMessage']
  | S['NowPlayingMessage']
  | S['PingMessage']
  | S['ErrorMessage'];

export const FIRST_RETRY_MS = 5_000;
export const LAST_RETRY_MS = 60_000;

export interface RealtimeHandlers {
  onMessage: (message: ServiceMessage, received: number) => void;
  onSubscribed?: (sent: number) => void;
  onInvalidMessage?: () => void;
  /** The service accepted the key: any message arrived. `false` — the connection is gone. */
  onOnline?: (online: boolean) => void;
  /** The service closed the connection before any message: it does not accept this key. */
  onRejected?: () => void;
}

export interface ServiceConnection {
  /** Replace the topics; `{}` — the service only pings. */
  subscribe(topics: ServiceTopics): void;
  setPeriodic(enabled: boolean): void;
  sendBrowserPlayback(playback: BrowserPlayback): void;
  close(): void;
  /** Connect at once, not waiting out the current pause: a page opened and asked for a check (section 2.6.1). */
  reopen(): void;
}

/** Open the connection; without a key in the settings it waits as if the service did not answer. */
export function connectToService(
  handlers: RealtimeHandlers,
  retryDelay: (last: number | null) => number = nextRetryDelay,
): ServiceConnection {
  let topics: ServiceTopics = {};
  let periodic = true;
  let socket: WebSocket | null = null;
  let retry: number | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;

  const send = (message: object) => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  };

  const sendTopics = (initial: boolean) => {
    if (socket?.readyState !== WebSocket.OPEN) return;
    const payload = JSON.stringify(initial ? { subscribe: topics, periodic } : { subscribe: topics });
    const sent = performance.now();
    socket.send(payload);
    handlers.onSubscribed?.(sent);
  };

  const scheduleRetry = () => {
    if (closed) return;
    retry = retryDelay(retry);
    timer = setTimeout(() => void open(), retry);
  };

  const open = async () => {
    const { localServicePort, localServiceKey } = await getSettings();
    if (closed) return;
    if (!localServiceKey) return scheduleRetry();
    const next = new WebSocket(`ws://127.0.0.1:${localServicePort}/api/ws`);
    socket = next;
    let opened = false;
    let gotMessage = false;
    next.onopen = () => {
      if (socket !== next) return;
      opened = true;
      retry = null;
      next.send(JSON.stringify({ auth: localServiceKey }));
      sendTopics(true);
    };
    next.onmessage = (event) => {
      if (socket !== next) return;
      const received = performance.now();
      if (!gotMessage) {
        gotMessage = true;
        handlers.onOnline?.(true);
      }
      let message: ServiceMessage;
      try {
        message = JSON.parse(String(event.data)) as ServiceMessage;
      } catch {
        handlers.onInvalidMessage?.();
        console.error('Invalid Tidy Reel message');
        return;
      }
      handlers.onMessage(message, received);
    };
    next.onclose = () => {
      if (socket !== next) return;
      socket = null;
      // Closed at once with no message: the key was not accepted (section 2.6.1, `revoked`).
      if (opened && !gotMessage) handlers.onRejected?.();
      else handlers.onOnline?.(false);
      scheduleRetry();
    };
  };

  void open();
  return {
    subscribe(next) {
      topics = next;
      sendTopics(false);
    },
    setPeriodic(enabled) {
      if (enabled === periodic) return;
      periodic = enabled;
      send({ periodic });
    },
    sendBrowserPlayback(playback) {
      send({ browser_playback: playback });
    },
    close() {
      closed = true;
      clearTimeout(timer);
      socket?.close();
      socket = null;
    },
    reopen() {
      // A healthy connection is not touched: the check is only for one that is down or waiting.
      if (socket?.readyState === WebSocket.OPEN) return;
      clearTimeout(timer);
      retry = null;
      socket?.close();
      socket = null;
      void open();
    },
  };
}

/** The pause before the next try: twice the last one, from 5 seconds up to a minute. */
export function nextRetryDelay(last: number | null): number {
  return last === null ? FIRST_RETRY_MS : Math.min(LAST_RETRY_MS, last * 2);
}

/** Only page-owned connections follow the document (queues.md, section 6). */
export function followPageVisibility(connection: ServiceConnection): () => void {
  const sync = () => connection.setPeriodic(document.visibilityState === 'visible');
  document.addEventListener('visibilitychange', sync);
  sync();
  return () => document.removeEventListener('visibilitychange', sync);
}
