import {
  connectedClient,
  type GroupAction,
  type ItemAction,
  type LocalServiceSchemas,
  moveQueueGroup,
  moveQueueItem,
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
export type JobGroup = S['JobGroupModel'];
export type Job = S['JobModel'];
export type JobFile = S['JobFileModel'];
export type JobCheck = S['local_service__routes__recompress__CheckResponse'];
export type FileCheck = S['FileCheckModel'];

export type { GroupAction, ItemAction };

/** What happens to each file of the folder, and per-file warnings, before the job is created; `files` — only those. */
export async function checkJob(folder: string, preset: RunPreset, files?: string[]): Promise<JobCheck> {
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

export async function createJob(
  folder: string,
  preset: RunPreset,
  confirmed: string[],
  files: string[],
  { start, pauseNew }: { start: boolean; pauseNew: boolean },
): Promise<Job> {
  const job = unwrap(
    await (await client()).POST('/api/recompress', { body: { folder, ...preset, confirmed, files, start } }),
  );
  // A working queue goes on; only the new job waits (docs/extension/queues.md, section 2).
  if (pauseNew) await queueGroupAction('recompress', job.id, 'pause');
  return job;
}

export async function nextItem(
  kind: string,
  after: number | null,
  filters: readonly string[],
): Promise<{ id: number; index: number } | null> {
  return unwrap(
    await (await client()).GET('/api/recompress/items/next', {
      params: { query: { kind, after, filter: filters.join(',') } },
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

/** A job is a group of the queue (tidy-reel/docs/local_service/local_service.md, section 7.5.0). */
export function groupAction(id: number, action: GroupAction): Promise<void> {
  return queueGroupAction('recompress', id, action);
}

/** A file of a job is an item of the queue: the same actions as for a video of the download queue. */
export function itemAction(id: number, action: ItemAction): Promise<void> {
  return queueItemAction('recompress', id, action);
}

export function moveGroup(id: number, after: QueueAfter): Promise<void> {
  return moveQueueGroup('recompress', id, after);
}

export function moveItem(id: number, after: QueueAfter): Promise<void> {
  return moveQueueItem('recompress', id, after);
}
