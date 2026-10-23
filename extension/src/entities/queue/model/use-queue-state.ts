import { useQueueWindow } from '@/shared/api';
import { type QueueState, queueState } from './start';

/** The state of a queue for the create form, live: a window of one video, only the header of the queue matters. */
export function useQueueState(name: 'downloads' | 'recompress'): QueueState | null {
  const { window } = useQueueWindow(name, { filters: [], offset: 0, limit: 1 });
  return window ? queueState(window.queue) : null;
}
