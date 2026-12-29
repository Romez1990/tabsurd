import type { LocalServiceSchemas } from '@/shared/api';
import { parseQuery } from '@/shared/lib';

export type View = LocalServiceSchemas['QueueView'];
export const KINDS = ['video', 'channel', 'subscription', 'redownload'] as const;
export const SORTS = ['queue', 'relevance', 'date', 'name', 'priority'] as const;
export function queueView(state: QueueState): View | null {
  const { query = '', priorities = [], kinds = [], sort = 'queue', direction = 'desc' } = state;
  if (!query && !priorities.length && !kinds.length && sort === 'queue' && direction === 'desc') return null;
  return { query: parseQuery(query, 'queue'), priorities, kinds, sort, direction };
}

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
  query?: string;
  priorities?: number[];
  kinds?: View['kinds'];
  sort?: View['sort'];
  direction?: View['direction'];
  filters: QueueFilter[];
  /** From 1, as in the page switcher. */
  page: number;
}

export const DEFAULT_QUEUE_STATE: QueueState = { filters: [], page: 1 };

export function writeQueueState(state: QueueState): string {
  const params = new URLSearchParams();
  if (state.job) return `?job=${state.job}`;
  if (state.query) params.set('q', state.query);
  if (state.priorities?.length) params.set('priority', state.priorities.join(','));
  if (state.kinds?.length) params.set('kind', state.kinds.join(','));
  if (state.sort && state.sort !== 'queue') params.set('sort', state.sort);
  if (state.direction === 'asc') params.set('dir', 'asc');
  if (state.filters.length) params.set('filter', QUEUE_FILTERS.filter((f) => state.filters.includes(f)).join(','));
  if (state.page > 1) params.set('page', String(state.page));
  // Commas in the filter list stay as is: the address stays human-readable.
  const text = params.toString().replace(/%2C/g, ',');
  return text ? `?${text}` : '';
}

/** State from an address like `#downloads?…`. */
export function queueStateOfHash(hash: string): QueueState {
  const at = hash.indexOf('?');
  if (at < 0) return DEFAULT_QUEUE_STATE;
  const state = readQueueState(hash.slice(at));
  if (hash.slice(0, at) === '#recompress') delete state.kinds;
  return state;
}

export function readQueueState(search: string): QueueState {
  const params = new URLSearchParams(search);
  const job = Number(params.get('job'));
  if (Number.isSafeInteger(job) && job > 0) return { filters: [], page: 1, job };
  const filter = params.get('filter');
  const filters = filter === null ? [] : QUEUE_FILTERS.filter((f) => filter.split(',').includes(f));
  const page = Number(params.get('page'));
  const priorities = Array.from({ length: 9 }, (_, i) => i + 1).filter((p) =>
    params.get('priority')?.split(',').includes(String(p)),
  );
  const kinds = KINDS.filter((k) => params.get('kind')?.split(',').includes(k));
  const sort = SORTS.find((s) => s === params.get('sort'));
  const query = params.get('q')?.trim();
  if (query) {
    try {
      parseQuery(query, 'queue');
    } catch {
      return { filters, page: 1 };
    }
  }
  return {
    ...(query ? { query } : {}),
    ...(priorities.length ? { priorities } : {}),
    ...(kinds.length ? { kinds } : {}),
    ...(sort && sort !== 'queue' ? { sort } : {}),
    ...(params.get('dir') === 'asc' ? { direction: 'asc' as const } : {}),
    filters,
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}
