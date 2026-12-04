import { connectedClient, serviceErrorText } from './connected';
import type { components } from './schema';

/**
 * Actions on a queue, its groups and items: the same for the download and the recompress queue
 * (tidy-reel/docs/local_service/local_service.md, section 7.5.0).
 */

export type QueueName = 'downloads' | 'recompress';

export type GroupAction = 'pause' | 'resume' | 'cancel' | 'delete';

/** Where a moved group or item stands: after the one with this id, first (null) or last (`end`). */
export type QueueAfter = components['schemas']['MoveRequest']['after'];

/** `show-original` is for the download queue only: the temporarily kept original. */
export type ItemAction = 'pause' | 'resume' | 'cancel' | 'retry' | 'skip' | 'show' | 'show-original';

/** Pause the whole queue or go on. */
export async function setQueuePause(queue: QueueName, paused: boolean): Promise<void> {
  done(await (await client()).PUT('/api/{queue}/pause', { params: { path: { queue } }, body: { paused } }));
}

export async function queueGroupAction(queue: QueueName, id: number, action: GroupAction): Promise<void> {
  const c = await client();
  const params = { path: { queue, group_id: id } };
  if (action === 'pause' || action === 'resume')
    return done(await c.POST('/api/{queue}/groups/{group_id}/pause', { params, body: { paused: action === 'pause' } }));
  if (action === 'cancel') return done(await c.POST('/api/{queue}/groups/{group_id}/cancel', { params }));
  done(await c.DELETE('/api/{queue}/groups/{group_id}', { params }));
}

/** Set a group's priority without moving it in the list. */
export async function setQueueGroupPriority(queue: QueueName, id: number, priority: number): Promise<void> {
  const params = { path: { queue, group_id: id } };
  done(await (await client()).PUT('/api/{queue}/groups/{group_id}/priority', { params, body: { priority } }));
}

/** Puts a group after another one (docs/extension/queues.md, section 9); the subscribers get a snapshot. */
export async function moveQueueGroup(queue: QueueName, id: number, after: QueueAfter): Promise<void> {
  const params = { path: { queue, group_id: id } };
  done(await (await client()).POST('/api/{queue}/groups/{group_id}/move', { params, body: { after } }));
}

/** Puts an item after another one of its group; an item of another group is refused. */
export async function moveQueueItem(queue: QueueName, id: number, after: QueueAfter): Promise<void> {
  const params = { path: { queue, item_id: id } };
  done(await (await client()).POST('/api/{queue}/items/{item_id}/move', { params, body: { after } }));
}

export async function queueItemAction(queue: QueueName, id: number, action: ItemAction): Promise<void> {
  const c = await client();
  const path = { queue, item_id: id };
  if (action === 'pause' || action === 'resume')
    return done(
      await c.POST('/api/{queue}/items/{item_id}/pause', { params: { path }, body: { paused: action === 'pause' } }),
    );
  if (action === 'show' || action === 'show-original')
    return done(
      await c.POST('/api/{queue}/items/{item_id}/show', {
        params: { path, query: { which: action === 'show' ? 'compressed' : 'original' } },
      }),
    );
  const route = {
    cancel: '/api/{queue}/items/{item_id}/cancel',
    retry: '/api/{queue}/items/{item_id}/retry',
    skip: '/api/{queue}/items/{item_id}/skip',
  } as const;
  done(await c.POST(route[action], { params: { path } }));
}

async function client() {
  const c = await connectedClient();
  if (!c) throw new Error('Профиль не подключён к Tidy Reel (Настройки)');
  return c;
}

function done(result: { error?: unknown; response: Response }): void {
  if (!result.response.ok) throw new Error(serviceErrorText(result.response.status, result.error));
}
