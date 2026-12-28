/**
 * The colour of a queue element by its state (docs/extension/queues.md, section 7): the same for the videos and the
 * groups of the download queue and for groups and jobs of the compression queue.
 */
export type QueueColor = 'waiting' | 'working' | 'done' | 'paused' | 'error' | 'cancelled' | 'keeping';

const COLORS: Record<string, QueueColor> = {
  // A video of the download queue.
  counting: 'working',
  queued: 'waiting',
  paused: 'paused',
  downloading: 'working',
  checking_music: 'working',
  checking_duplicates: 'working',
  compression_queued: 'waiting',
  compressing: 'working',
  // The compressed video is ready, but the original waits for the user to confirm.
  original_waiting: 'keeping',
  // A redownload waits for the user to decide on the archive file.
  decision_waiting: 'keeping',
  done: 'done',
  duplicate: 'done',
  reupload: 'done',
  error: 'error',
  cancelled: 'cancelled',
  // Skipped, not downloaded.
  no_music: 'cancelled',
  // A job of the compression queue.
  running: 'working',
  // A group of the download queue (`state` of the group).
  waiting: 'waiting',
  working: 'working',
};

/** The colour of a state of the service (a group or job); an unknown one counts as waiting. */
export function queueColor(state: string): QueueColor {
  return COLORS[state] ?? 'waiting';
}

/** The share of a group that is ready, for its progress bar: "3 of 12" fills a quarter. */
export function readyShare(finished: number, total: number | null): number {
  return total ? Math.min(1, finished / total) : 0;
}
