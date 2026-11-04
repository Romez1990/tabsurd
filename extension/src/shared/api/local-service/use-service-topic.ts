import { useEffect, useRef, useState } from 'react';
import { useVisibleState } from '@/shared/ui';
import { useServerStatus } from '../server-status';
import { connectToService, type ServiceConnection, type ServiceMessage, type ServiceTopics } from './realtime';

/** Topics that send a snapshot whole; the queues send windows (`useQueueWindow`). */
type TopicName = 'subscriptions' | 'trash' | 'now_playing' | 'watch_map' | 'encoding_speed';
type Snapshot<T extends TopicName> = Extract<ServiceMessage, Record<T, unknown>>[T];

/**
 * A page's own connection with one topic (docs/extension/queues.md, section 6): snapshots come
 * only while the tab is visible — selected in its window, even if the window is not focused.
 * A hidden tab unsubscribes; selected again, it subscribes and gets a fresh snapshot at once.
 * While Tidy Reel does not answer, the page opens no connection of its own: it waits for `online`
 * and keeps the last snapshot dimmed (docs/extension/technologies.md, section 2.6.1).
 */
export function useServiceTopic<T extends TopicName>(
  name: T,
  params: ServiceTopics[T],
): { snapshot: Snapshot<T> | null; online: boolean; error: string } {
  const [snapshot, setSnapshot] = useVisibleState<Snapshot<T> | null>(null);
  const [online, setOnline] = useState(true);
  const [error, setError] = useState('');
  const connection = useRef<ServiceConnection | null>(null);
  const topics = useRef<ServiceTopics>({});
  const key = JSON.stringify(params);
  // `undefined` — the status is still being read: the page does not gate on it yet.
  const status = useServerStatus('local');
  const available = status === undefined || status === 'online';

  useEffect(() => {
    if (!available) return;
    const current = connectToService({
      onMessage: (message) => {
        if (name in message) {
          setSnapshot((message as unknown as Record<T, Snapshot<T>>)[name]);
          setError('');
        } else if ('error' in message) setError(message.error);
      },
      onOnline: setOnline,
    });
    connection.current = current;
    const onVisibility = () => current.subscribe(document.visibilityState === 'visible' ? topics.current : {});
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      connection.current = null;
      current.close();
    };
  }, [name, available, setSnapshot]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `params` is a new object on every render; `key` changes only with its content.
  useEffect(() => {
    topics.current = { [name]: params };
    if (available && document.visibilityState === 'visible') connection.current?.subscribe(topics.current);
  }, [name, key, available]);

  return { snapshot, online: available && online, error };
}
