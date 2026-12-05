import { localServiceClient, ServerUnreachableError, serviceErrorText } from '@/shared/api';

/**
 * Rebuilding the index of models and channel links in Tidy Reel (docs/extension/pages/settings.md, section 1;
 * tidy-reel/docs/downloader.md, section 4). The service does it itself once an hour; the traversal takes minutes
 * and the request waits for its end.
 */

export type ReindexResult =
  | { ok: true }
  /** The service is down: the request never reached it. */
  | { ok: false; reason: 'unreachable' }
  | { ok: false; reason: 'error'; message: string };

export async function reindexModels(port: number, key: string): Promise<ReindexResult> {
  try {
    const { error, response } = await localServiceClient(port, key).POST('/api/library/models/reindex');
    if (response.ok) return { ok: true };
    return { ok: false, reason: 'error', message: serviceErrorText(response.status, error) };
  } catch (error) {
    if (error instanceof ServerUnreachableError) return { ok: false, reason: 'unreachable' };
    throw error;
  }
}

/** What the settings tell about a finished request; nothing when the index is rebuilt. */
export function reindexErrorText(result: ReindexResult, port: number): string | undefined {
  if (result.ok) return undefined;
  if (result.reason === 'unreachable') return `Tidy Reel не отвечает на порту ${port}: запущен ли локальный сервис?`;
  return `Не удалось обновить модели: ${result.message}`;
}
