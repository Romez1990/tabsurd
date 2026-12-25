import { useEffect, useRef, useState } from 'react';
import { useVisibleState } from '@/shared/ui';
import { useServerStatus } from '../server-status';
import {
  connectToService,
  followPageVisibility,
  type ServiceConnection,
  type ServiceMessage,
  type ServiceTopics,
} from './realtime';

/** Topics that send a snapshot whole; the queues send windows (`useQueueWindow`). */
type TopicName = 'unfinished' | 'subscriptions' | 'trash' | 'encoding_speed';
type Snapshot<T extends TopicName> = Extract<ServiceMessage, Record<T, unknown>>[T];

/**
 * A page's own connection with one topic (docs/extension/queues.md, section 6). Hidden pages keep receiving changes.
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
    const stop = followPageVisibility(current);
    return () => {
      stop();
      connection.current = null;
      current.close();
    };
  }, [name, available, setSnapshot]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `params` is a new object on every render; `key` changes only with its content.
  useEffect(() => {
    if (available) connection.current?.subscribe({ [name]: params });
  }, [name, key, available]);

  return { snapshot, online: available && online, error };
}
