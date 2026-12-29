import {
  connectedClient,
  doneKeptOriginal,
  type GroupAction,
  type ItemAction,
  type LocalServiceSchemas,
  moveQueueGroup,
  moveQueueItem,
  playQueueItem,
  type QueueAfter,
  queueGroupAction,
  queueItemAction,
  type RunPreset,
  serviceErrorText,
  setQueuePause,
} from '@/shared/api';

/** Archive compression queue in the local service (tidy-reel/docs/local_service/local_service.md, section 7.5). */

type S = LocalServiceSchemas;
export type RecompressQueue = S['RecompressQueueModel'];
export type RecompressGroup = S['RecompressGroupModel'];
export type RecompressGroupSummary = S['RecompressGroupSummaryModel'];
export type RecompressJob = S['RecompressJobModel'];
export type GroupCheck = S['local_service__routes__recompress__CheckResponse'];
export type FileCheck = S['FileCheckModel'];

export type { GroupAction, ItemAction };

/** The actions of the queue, «Открыть» by a click on the row and «Готово» at a file waiting for it. */
export type RecompressAction = ItemAction | 'play' | 'original-done';

/** What happens to each file of the folder, and per-file warnings, before the group is created; `files` — only those. */
export async function checkGroup(folder: string, preset: RunPreset, files?: string[]): Promise<GroupCheck> {
  return unwrap(
    await (await client()).POST('/api/recompress/check', { body: { folder, ...preset, files: files ?? null } }),
  );
}

function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T {
  if (result.data === undefined) throw new Error(serviceErrorText(result.response.status, result.error));
  return result.data;
}

async function client() {
  const c = await connectedClient();
  if (!c) throw new Error('Профиль не подключён к Tidy Reel (Настройки)');
  return c;
}

export async function createRecompressGroup(
  folder: string,
  preset: RunPreset,
  confirmed: string[],
  files: string[],
  options: { paused: boolean; priority: number; keepOriginal: boolean },
): Promise<RecompressGroupSummary> {
  return unwrap(
    await (await client()).POST('/api/recompress', {
      body: {
        folder,
        ...preset,
        confirmed,
        files,
        paused: options.paused,
        priority: options.priority,
        keep_original: options.keepOriginal,
      },
    }),
  );
}

export async function nextItem(
  kind: string,
  after: number | null,
  filters: readonly string[],
  view?: import('@/shared/api').LocalServiceSchemas['QueueView'] | null,
): Promise<{ id: number; index: number } | null> {
  return unwrap(
    await (await client()).GET('/api/recompress/jobs/next', {
      params: { query: { kind, after, filter: filters.join(','), ...(view ? { view: JSON.stringify(view) } : {}) } },
    }),
  );
}

export function pauseQueue(paused: boolean): Promise<void> {
  return setQueuePause('recompress', paused);
}

function done(result: { error?: unknown; response: Response }): void {
  if (!result.response.ok) throw new Error(serviceErrorText(result.response.status, result.error));
}

export async function readMessage(id: number): Promise<void> {
  done(
    await (await client()).POST('/api/recompress/messages/{message_id}/read', { params: { path: { message_id: id } } }),
  );
}

/** Actions on a group of the queue (tidy-reel/docs/local_service/local_service.md, section 7.5.0). */
export function groupAction(id: number, action: GroupAction): Promise<void> {
  return queueGroupAction('recompress', id, action);
}

/**
 * A compression job is a file in its group: it has the same actions as a video of the download queue. A click opens
 * the compressed copy, or the original when there is no copy (recompress.md, section 6).
 */
export async function itemAction(id: number, action: RecompressAction): Promise<void> {
  if (action === 'play') return playQueueItem('recompress', id, 'compressed');
  if (action === 'original-done') return doneKeptOriginal('recompress', id);
  return queueItemAction('recompress', id, action);
}

export function moveGroup(id: number, after: QueueAfter): Promise<void> {
  return moveQueueGroup('recompress', id, after);
}

export function moveItem(id: number, after: QueueAfter): Promise<void> {
  return moveQueueItem('recompress', id, after);
}
