import { connectedClient, type LocalServiceSchemas, saveNotifyMinutes, serviceErrorText } from '@/shared/api';

/**
 * Shared by both queues of the local service (tidy-reel/docs/local_service/local_service.md,
 * section 7.6): muting the "Needs your decision" cases and queue settings. The cases themselves
 * come over the WebSocket (`attention-store.ts`).
 */

/** With `defaults`: the initial values of every field, for «Вернуть по умолчанию» (local_service.md, section 7.6). */
export type QueueSettings = LocalServiceSchemas['SettingsResponse'];

/** "Mute": the sound notification for the current cases no longer plays. */
export async function muteAttention(): Promise<void> {
  const { response, error } = await (await client()).POST('/api/attention/mute');
  if (!response.ok) throw new Error(serviceErrorText(response.status, error));
}

async function client() {
  const c = await connectedClient();
  if (!c) throw new Error('Профиль не подключён к Tidy Reel (Настройки)');
  return c;
}

export async function getQueueSettings(): Promise<QueueSettings> {
  const { data, error, response } = await (await client()).GET('/api/settings');
  if (!data) throw new Error(serviceErrorText(response.status, error));
  return data;
}

export async function saveQueueSettings(settings: QueueSettings): Promise<QueueSettings> {
  const { data, error, response } = await (await client()).PUT('/api/settings', { body: settings });
  if (!data) throw new Error(serviceErrorText(response.status, error));
  await saveNotifyMinutes(data.notify_every_minutes);
  return data;
}

export async function addAnnotation(queue: 'downloads' | 'recompress', jobId: number, value: string | number) {
  const { response, error } = await (await client()).POST('/api/files/queue/{queue}/{job_id}/annotations', {
    params: { path: { queue, job_id: jobId } },
    body: { value },
  });
  if (!response.ok) throw new Error(serviceErrorText(response.status, error));
}

/** Grant one attempt to the worker and job identified by this wait. */
export async function runOnce(token: string): Promise<void> {
  const { response, error } = await (await client()).POST('/api/queues/run-once', { body: { token } });
  if (!response.ok) throw new Error(serviceErrorText(response.status, error));
}
