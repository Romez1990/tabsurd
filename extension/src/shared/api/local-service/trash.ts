import type { LocalServiceSchemas } from './client';
import { connectedClient, serviceErrorText } from './connected';
import type { QueueName } from './queue-actions';

/** Takes things back from the trash of the local service (docs/extension/pages/trash.md). */

/** Restore a group of either queue. */
export async function restoreTrashedGroup(queue: QueueName, id: number): Promise<void> {
  const c = await client();
  done(await c.POST('/api/trash/groups/{group_id}/restore', { params: { path: { group_id: id }, query: { queue } } }));
}

export async function trashQueueJob(queue: QueueName, id: number): Promise<void> {
  const c = await client();
  done(await c.DELETE('/api/{queue}/jobs/{job_id}', { params: { path: { queue, job_id: id } } }));
}

export async function restoreTrashedJob(queue: QueueName, id: number): Promise<void> {
  const c = await client();
  done(await c.POST('/api/trash/jobs/{job_id}/restore', { params: { path: { job_id: id }, query: { queue } } }));
}

export async function restoreTrashedSubscription(id: number): Promise<void> {
  const c = await client();
  done(
    await c.POST('/api/trash/subscriptions/{subscription_id}/restore', { params: { path: { subscription_id: id } } }),
  );
}

async function client() {
  const c = await connectedClient();
  if (!c) throw new Error('Профиль не подключён к Tidy Reel (Настройки)');
  return c;
}

function done(result: { error?: unknown; response: Response }): void {
  if (!result.response.ok) throw new Error(serviceErrorText(result.response.status, result.error));
}

/**
 * A deleted best moment: the label goes back into the file name; no file — «Файл не найден» (trash.md). The answer is
 * the censored versions that did not change with it (tidy-reel/docs/hot_moments.md, section 2.1).
 */
export async function restoreTrashedMoment(id: number): Promise<LocalServiceSchemas['MomentsWarningModel'][]> {
  const c = await client();
  const result = await c.POST('/api/trash/moments/{trash_id}/restore', { params: { path: { trash_id: id } } });
  // Both are 404: the entry left the trash, or the file of the moment is gone and the entry stays.
  if (result.response.status === 404)
    throw new Error(serviceErrorText(404, result.error) === 'not in the trash' ? 'Уже не в корзине' : 'Файл не найден');
  done(result);
  return result.data?.warnings ?? [];
}
