/**
 * Queue filters and page in the address (docs/extension/queues.md, section 5), like search:
 * `#downloads?filter=decision,errors&page=2`, only what differs from the defaults. No filters is the default: everything.
 */

export const QUEUE_FILTERS = [
  'working',
  'paused',
  'queued',
  'cancelled',
  'original_waiting',
  'decision',
  'unread',
  'errors',
  'done',
] as const;
export type QueueFilter = (typeof QUEUE_FILTERS)[number];

export const FILTER_TITLES: Record<QueueFilter, string> = {
  working: 'В работе',
  paused: 'На паузе',
  queued: 'В очереди',
  cancelled: 'Отменённые',
  original_waiting: 'Ожидают удаления оригинала',
  decision: 'Нужно решение',
  unread: 'Непрочитанные сообщения',
  errors: 'С ошибками',
  done: 'Выполненные',
};

export interface QueueState {
  job?: number;
  filters: QueueFilter[];
  /** From 1, as in the page switcher. */
  page: number;
}

export const DEFAULT_QUEUE_STATE: QueueState = { filters: [], page: 1 };

export function writeQueueState(state: QueueState): string {
  const params = new URLSearchParams();
  if (state.job) return `?job=${state.job}`;
  if (state.filters.length) params.set('filter', QUEUE_FILTERS.filter((f) => state.filters.includes(f)).join(','));
  if (state.page > 1) params.set('page', String(state.page));
  // Commas in the filter list stay as is: the address stays human-readable.
  const text = params.toString().replace(/%2C/g, ',');
  return text ? `?${text}` : '';
}

/** State from an address like `#downloads?…`. */
export function queueStateOfHash(hash: string): QueueState {
  const at = hash.indexOf('?');
  return at < 0 ? DEFAULT_QUEUE_STATE : readQueueState(hash.slice(at));
}

export function readQueueState(search: string): QueueState {
  const params = new URLSearchParams(search);
  const job = Number(params.get('job'));
  if (Number.isSafeInteger(job) && job > 0) return { filters: [], page: 1, job };
  const filter = params.get('filter');
  const filters = filter === null ? [] : QUEUE_FILTERS.filter((f) => filter.split(',').includes(f));
  const page = Number(params.get('page'));
  return {
    filters,
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}
