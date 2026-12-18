import { useEffect, useRef, useState } from 'react';
import { useVisibleState } from '@/shared/ui';
import { useServerStatus } from '../server-status';
import { applyWindowMessage, type QueueWindow } from './queue-window';
import { connectToService, type ServiceConnection, type ServiceMessage, type ServiceTopics } from './realtime';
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
  filters: readonly string[];
  offset: number;
  page_size: number;
}

/**
 * A page's own connection with one queue topic (docs/extension/queues.md, section 6): a snapshot of the window, then
 * diffs. Every subscription has its own number, messages of the old ones are dropped; a diff out of order means a new
 * subscription. Messages come only while the tab is visible: a hidden tab unsubscribes, a selected one subscribes
 * again and gets a fresh snapshot at once. While Tidy Reel does not answer, the page opens no connection of its own:
 * it waits for `online` and keeps the last snapshot dimmed (docs/extension/technologies.md, section 2.6.1).
 * While `hold` is on (an item is dragged), the messages are applied but the screen keeps the old window, so the rows
 * under the pointer do not move; the screen catches up when it is off.
 */
export function useQueueWindow<N extends QueueName>(
  name: N,
  params: WindowParams,
): {
  window: QueueWindow<Windows[N]['queue'], Windows[N]['group']> | null;
  online: boolean;
  error: string;
  hold: (held: boolean) => void;
} {
  type Window = QueueWindow<Windows[N]['queue'], Windows[N]['group']>;
  const [window, setWindow] = useVisibleState<Window | null>(null);
  const [online, setOnline] = useState(true);
  const [error, setError] = useState('');
  const connection = useRef<ServiceConnection | null>(null);
  const wanted = useRef<WindowParams>(params);
  const subscription = useRef(0);
  const state = useRef<Window | null>(null);
  const held = useRef(false);
  const key = JSON.stringify(params);
  // `undefined` — the status is still being read: the page does not gate on it yet.
  const status = useServerStatus('local');
  const available = status === undefined || status === 'online';

  /** A new subscription: the old window is kept on screen until the snapshot of the new one comes. */
  const subscribe = () => {
    subscription.current += 1;
    state.current = null;
    const { filters, offset, page_size } = wanted.current;
    const topics: ServiceTopics = {
      [name]: { filter: [...filters], offset, page_size, subscription_id: subscription.current },
    };
    connection.current?.subscribe(document.visibilityState === 'visible' ? topics : {});
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: `subscribe` reads only refs and `name`.
  useEffect(() => {
    if (!available) return;
    const current = connectToService({
      onMessage: (message) => {
        if (name in message) {
          const applied = applyWindowMessage<
            Windows[N]['queue'],
            Windows[N]['item'] & { new: boolean; after: number | null },
            Windows[N]['group']
          >(state.current, (message as unknown as Record<N, never>)[name], subscription.current);
          if (applied === 'resubscribe') return subscribe();
          if (applied === null) return;
          state.current = applied;
          if (!held.current) setWindow(applied);
          setError('');
        } else if ('error' in message) setError((message as Extract<ServiceMessage, { error: string }>).error);
      },
      onOnline: setOnline,
    });
    connection.current = current;
    document.addEventListener('visibilitychange', subscribe);
    return () => {
      document.removeEventListener('visibilitychange', subscribe);
      connection.current = null;
      current.close();
    };
  }, [name, available, setWindow]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `params` is a new object on every render; `key` changes only with its content.
  useEffect(() => {
    wanted.current = params;
    if (available) subscribe();
  }, [key, available]);

  const hold = (on: boolean) => {
    held.current = on;
    if (!on && state.current) setWindow(state.current);
  };

  return { window, online: available && online, error, hold };
}
