import type { QueuePause } from '../ui/QueuePanel';

/** What the queue is doing when something new is created (docs/extension/queues.md, section 2). */
export type QueueState = 'empty' | 'running' | 'paused';

/** How to create something new: the `start` flag the service takes, and whether to pause the new group afterwards. */
export interface StartPlan {
  start: boolean;
  pauseNew: boolean;
}

const NOTES: Record<QueueState, string> = {
  empty: 'Очередь встанет на паузу',
  running: 'Новое встанет на паузу, очередь продолжит работу',
  paused: 'Очередь и так на паузе',
};

/**
 * Paused for any reason; running if something waits or goes (a channel whose list is not got yet counts: it will have
 * videos); empty otherwise. Finished and failed videos are not counted by `remaining`.
 */
export function queueState(queue: {
  pause: QueuePause | null;
  remaining: { count: number; counting: boolean };
}): QueueState {
  if (queue.pause) return 'paused';
  return queue.remaining.count > 0 || queue.remaining.counting ? 'running' : 'empty';
}

/**
 * The create request for the "Start the queue" box. The service pauses the whole queue for `start: false`, so only an
 * empty queue uses it; a working queue gets the new group paused by the extension, a paused one is left as it is (its
 * reason, for example a full disk, must not turn into "user").
 */
export function startPlan(start: boolean, state: QueueState | null): StartPlan {
  if (start || state === null) return { start, pauseNew: false };
  if (state === 'empty') return { start: false, pauseNew: false };
  return { start: true, pauseNew: state === 'running' };
}

/** The line under the box: what will happen now; nothing while the queue is not known or the box is on. */
export function startNote(start: boolean, state: QueueState | null): string {
  return start || state === null ? '' : NOTES[state];
}
