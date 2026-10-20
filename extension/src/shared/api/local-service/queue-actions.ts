import { connectedClient, serviceErrorText } from './connected';

/**
 * Actions on a queue, its groups and items: the same for the download and the recompress queue
 * (tidy-reel/docs/local_service/local_service.md, section 7.5.0).
 */

export type QueueName = 'downloads' | 'recompress';

export type GroupAction = 'pause' | 'resume' | 'cancel' | 'delete' | 'up' | 'down';

/** `show-original` is for the download queue only: the temporarily kept original. */
export type ItemAction = 'pause' | 'resume' | 'cancel' | 'retry' | 'skip' | 'show' | 'show-original' | 'up' | 'down';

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
  if (action === 'delete') return done(await c.DELETE('/api/{queue}/groups/{group_id}', { params }));
  done(await c.POST('/api/{queue}/groups/{group_id}/move', { params, body: { steps: action === 'up' ? -1 : 1 } }));
}

export async function queueItemAction(queue: QueueName, id: number, action: ItemAction): Promise<void> {
  const c = await client();
  const path = { queue, item_id: id };
  if (action === 'pause' || action === 'resume')
    return done(
      await c.POST('/api/{queue}/items/{item_id}/pause', { params: { path }, body: { paused: action === 'pause' } }),
    );
  if (action === 'up' || action === 'down')
    return done(
      await c.POST('/api/{queue}/items/{item_id}/move', {
        params: { path },
        body: { steps: action === 'up' ? -1 : 1 },
      }),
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
