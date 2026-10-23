import { connectedClient, serviceErrorText } from './connected';
import type { QueueName } from './queue-actions';

/** Takes things back from the trash of the local service (docs/extension/pages/trash.md). */

/** A group of the queue, or a job of the recompress queue, comes back. */
export async function restoreTrashedGroup(queue: QueueName, id: number): Promise<void> {
  const c = await client();
  done(await c.POST('/api/trash/groups/{group_id}/restore', { params: { path: { group_id: id }, query: { queue } } }));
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
