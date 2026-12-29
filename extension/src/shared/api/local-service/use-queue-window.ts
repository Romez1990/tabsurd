import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useVisibleState } from '@/shared/ui';
import { useServerStatus } from '../server-status';
import type { QueueTiming } from './queue-timing';
import { applyWindowMessage, type QueueWindow, type WindowDiff, type WindowSnapshot } from './queue-window';
import { connectToService, followPageVisibility, type ServiceConnection, type ServiceTopics } from './realtime';
import type { components } from './schema';

type S = components['schemas'];

/** The queues that send a window: the header of the queue, the groups and their items by queue. */
interface Windows {
  downloads: { queue: S['DownloadQueueModel']; item: S['DownloadJobModel']; group: S['DownloadGroupModel'] };
  recompress: { queue: S['RecompressQueueModel']; item: S['RecompressJobModel']; group: S['RecompressGroupModel'] };
}
type QueueName = keyof Windows;

/** The window to ask for: the filters and a slice of the items under them (docs/extension/queues.md, section 6). */
export interface WindowParams {
  view?: S['QueueView'] | null;
  filters: readonly string[];
  offset: number;
  page_size: number;
}

/**
 * A page's own connection with one queue topic (docs/extension/queues.md, section 6): a snapshot of the window, then
 * diffs. Every subscription has its own number, messages of the old ones are dropped; a diff out of order means a new
 * subscription. Visibility only controls periodic updates.
 * While Tidy Reel does not answer, the page opens no connection of its own:
 * it waits for `online` and keeps the last snapshot dimmed (docs/extension/technologies.md, section 2.6.1).
 * While `hold` is on (an item is dragged), the messages are applied but the screen keeps the old window, so the rows
 * under the pointer do not move; the screen catches up when it is off.
 */
export function useQueueWindow<N extends QueueName>(
  name: N,
  params: WindowParams,
  timing: QueueTiming,
): {
  window: QueueWindow<Windows[N]['queue'], Windows[N]['group']> | null;
  online: boolean;
  loading: boolean;
  error: string;
  hold: (held: boolean) => void;
} {
  type Window = QueueWindow<Windows[N]['queue'], Windows[N]['group']>;
  type Update =
    | WindowSnapshot<Windows[N]['queue'], Windows[N]['group']>
    | WindowDiff<Windows[N]['queue'], Windows[N]['group']>;
  const [visible, setWindow] = useVisibleState<{ id: number; key: string; window: Window } | null>(null);
  useLayoutEffect(() => {
    if (visible) timing.committed(visible.id);
  }, [visible, timing]);
  const [loading, setLoading] = useState(false);
  useLayoutEffect(() => timing.watchWindow(setLoading), [timing]);
  const [online, setOnline] = useState(true);
  const [error, setError] = useState('');
  const connection = useRef<ServiceConnection | null>(null);
  const wanted = useRef<WindowParams>(params);
  // Separate simultaneous tabs in the service log while keeping IDs safe integers.
  const [seed] = useState(() => crypto.getRandomValues(new Uint32Array(1))[0] ?? 0);
  const subscription = useRef(seed);
  const retrying = useRef(false);
  const state = useRef<Window | null>(null);
  const held = useRef(false);
  const key = JSON.stringify(params);
  // `undefined` — the status is still being read: the page does not gate on it yet.
  const status = useServerStatus('local');
  const available = status === undefined || status === 'online';

  /** A new subscription: the old window is kept on screen until the snapshot of the new one comes. */
  const subscribe = (retry = false) => {
    subscription.current += 1;
    retrying.current = retry;
    timing.replace(subscription.current, retry);
    state.current = null;
    const { filters, offset, page_size, view } = wanted.current;
    const topics: ServiceTopics = {
      [name]: {
        filter: [...filters],
        ...(view ? { view } : {}),
        offset,
        page_size,
        subscription_id: subscription.current,
      },
    };
    connection.current?.subscribe(topics);
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: `subscribe` reads refs, `timing` and `name`.
  useEffect(() => {
    if (!available) return;
    const current = connectToService({
      onSubscribed: (sent) => timing.sent(subscription.current, sent, retrying.current),
      onInvalidMessage: () => timing.stop('error'),
      onRejected: () => {
        timing.stop('error');
        subscribe(true);
      },
      onMessage: (message, received) => {
        const update =
          name === 'downloads' && 'downloads' in message
            ? message.downloads
            : name === 'recompress' && 'recompress' in message
              ? message.recompress
              : null;
        if (update) {
          const applied = applyWindowMessage<
            Windows[N]['queue'],
            Windows[N]['item'] & { new: boolean; after: number | null },
            Windows[N]['group']
          >(state.current, update as Update, subscription.current);
          if (applied === 'resubscribe') return subscribe(true);
          if (applied === null) return;
          if (update.kind === 'snapshot') timing.snapshot(update.subscription_id, received);
          state.current = applied;
          if (!held.current)
            setWindow({ id: subscription.current, key: JSON.stringify(wanted.current), window: applied });
          setError('');
        } else if ('error' in message) {
          timing.stop('error');
          setError(message.error);
        }
      },
      onOnline: (online) => {
        if (!online) {
          timing.stop('closed');
          subscribe(true);
        }
        setOnline(online);
      },
    });
    connection.current = current;
    const stop = followPageVisibility(current);
    return () => {
      timing.stop('closed');
      stop();
      connection.current = null;
      current.close();
    };
  }, [name, available, setWindow, timing]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `params` is a new object on every render; `key` changes only with its content.
  useEffect(() => {
    wanted.current = params;
    if (available) subscribe();
    else timing.stop('closed');
  }, [key, available, timing]);

  const hold = (on: boolean) => {
    held.current = on;
    if (!on && state.current)
      setWindow({ id: subscription.current, key: JSON.stringify(wanted.current), window: state.current });
  };

  return { window: visible?.key === key ? visible.window : null, online: available && online, loading, error, hold };
}
