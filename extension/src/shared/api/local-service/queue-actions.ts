import { singleFlight } from '@/shared/lib';
import { connectedClient, serviceErrorText } from './connected';
import { playbackQuery } from './playback';
import type { components } from './schema';

/**
 * Actions on a queue, its groups and items: the same for the download and the recompress queue
 * (tidy-reel/docs/local_service/local_service.md, section 7.5.0).
 */

export type QueueName = 'downloads' | 'recompress';

export type GroupAction = 'pause' | 'resume' | 'cancel' | 'delete';

/** Where a moved group or item stands: after the one with this id, first (null) or last (`end`). */
export type QueueAfter = components['schemas']['MoveRequest']['after'];

/** `show-original` shows the temporarily kept original of either queue, `show` the compressed copy or the file. */
export type ItemAction = 'pause' | 'resume' | 'cancel' | 'retry' | 'show' | 'show-original';

/** Which file of an item is meant (local_service.md, section 7.5.0): the kept original or the compressed copy. */
export type ItemFile = 'original' | 'compressed';

/** Opens the file of an item in VLC, without a play queue: what a click on its row does. */
export const playQueueItem = singleFlight(async function playQueueItem(
  queue: QueueName,
  id: number,
  which: ItemFile,
  enqueue: boolean = false,
): Promise<void> {
  done(
    await (await client()).POST('/api/{queue}/jobs/{job_id}/play', {
      params: {
        path: { queue, job_id: id },
        query: { which, ...(enqueue ? { enqueue } : {}), ...(await playbackQuery()) },
      },
    }),
  );
});

/** «Готово» at a file waiting for it: the original goes to the Recycle Bin, the copy takes its name. */
export const doneKeptOriginal = singleFlight(async function doneKeptOriginal(
  queue: QueueName,
  id: number,
): Promise<void> {
  const api = await client();
  const params = { path: { job_id: id } };
  if (queue === 'recompress') {
    done(await api.POST('/api/recompress/jobs/{job_id}/original/done', { params }));
    return;
  }
  const path = '/api/downloads/jobs/{job_id}/original/done';
  const result = await api.POST(path, { params });
  const prompt = result.error;
  if (result.response.status !== 428 || !prompt || typeof prompt !== 'object' || !('missing' in prompt)) {
    done(result);
    return;
  }
  const lines = [
    'Цензурированная версия не готова. Отсутствуют файлы',
    ...prompt.missing,
    '',
    'Отмена — вернуться к задаче. Создайте файлы и снова нажмите «Готово».',
    'ОК — продолжить без указанных файлов. Будет выполнено обычное завершение с удалением временных JPG и заменой оригинала при наличии сжатой копии.',
  ];
  if (!window.confirm(lines.join('\n'))) return;
  const retry = await api.POST(path, { params, body: { confirmation: prompt.confirmation } });
  if (retry.response.status === 428)
    throw new Error('Список файлов изменился. Проверьте файлы и снова нажмите «Готово».');
  done(retry);
});

/** Send the user's decision for the copy shown in the message (recompress.md, section 6.7). */
export const chooseCompressedCopy = singleFlight(async function chooseCompressedCopy(
  queue: QueueName,
  id: number,
  messageId: number,
  useCopy: boolean,
): Promise<void> {
  done(
    await (await client()).POST('/api/{queue}/jobs/{job_id}/compressed-copy', {
      params: { path: { queue, job_id: id } },
      body: { message_id: messageId, use_copy: useCopy },
    }),
  );
});

/** Pause the whole queue or go on. */
export const setQueuePause = singleFlight(async function setQueuePause(
  queue: QueueName,
  paused: boolean,
): Promise<void> {
  done(await (await client()).PUT('/api/{queue}/pause', { params: { path: { queue } }, body: { paused } }));
});

export const queueGroupAction = singleFlight(async function queueGroupAction(
  queue: QueueName,
  id: number,
  action: GroupAction,
): Promise<void> {
  const c = await client();
  const params = { path: { queue, group_id: id } };
  if (action === 'pause' || action === 'resume')
    return done(await c.POST('/api/{queue}/groups/{group_id}/pause', { params, body: { paused: action === 'pause' } }));
  if (action === 'cancel') {
    const preview = await c.GET('/api/{queue}/groups/{group_id}/cancel', { params });
    done(preview);
    const confirmation = confirmCancellation(preview.data);
    if (confirmation === undefined) return;
    return done(await c.POST('/api/{queue}/groups/{group_id}/cancel', { params, body: { confirmation } }));
  }
  done(await c.DELETE('/api/{queue}/groups/{group_id}', { params }));
});

/** Set a group's priority without moving it in the list. */
export const setQueueGroupPriority = singleFlight(async function setQueueGroupPriority(
  queue: QueueName,
  id: number,
  priority: number,
): Promise<void> {
  const params = { path: { queue, group_id: id } };
  done(await (await client()).PUT('/api/{queue}/groups/{group_id}/priority', { params, body: { priority } }));
});

/** Puts a group after another one (docs/extension/queues.md, section 9); the subscribers get a snapshot. */
export const moveQueueGroup = singleFlight(async function moveQueueGroup(
  queue: QueueName,
  id: number,
  after: QueueAfter,
): Promise<void> {
  const params = { path: { queue, group_id: id } };
  done(await (await client()).POST('/api/{queue}/groups/{group_id}/move', { params, body: { after } }));
});

/** Puts an item after another one of its group; an item of another group is refused. */
export const moveQueueItem = singleFlight(async function moveQueueItem(
  queue: QueueName,
  id: number,
  after: QueueAfter,
): Promise<void> {
  const params = { path: { queue, job_id: id } };
  done(await (await client()).POST('/api/{queue}/jobs/{job_id}/move', { params, body: { after } }));
});

export const queueItemAction = singleFlight(async function queueItemAction(
  queue: QueueName,
  id: number,
  action: ItemAction,
): Promise<void> {
  const c = await client();
  const path = { queue, job_id: id };
  if (action === 'pause' || action === 'resume')
    return done(
      await c.POST('/api/{queue}/jobs/{job_id}/pause', { params: { path }, body: { paused: action === 'pause' } }),
    );
  if (action === 'show' || action === 'show-original')
    return done(
      await c.POST('/api/{queue}/jobs/{job_id}/show', {
        params: { path, query: { which: action === 'show' ? 'compressed' : 'original' } },
      }),
    );
  if (action === 'cancel') {
    const params = { path };
    const preview = await c.GET('/api/{queue}/jobs/{job_id}/cancel', { params });
    done(preview);
    const confirmation = confirmCancellation(preview.data);
    if (confirmation === undefined) return;
    return done(await c.POST('/api/{queue}/jobs/{job_id}/cancel', { params, body: { confirmation } }));
  }
  done(await c.POST('/api/{queue}/jobs/{job_id}/retry', { params: { path } }));
});

function confirmCancellation(
  preview: components['schemas']['CancelPreviewModel'] | undefined,
): string | null | undefined {
  if (!preview?.confirmation) return null;
  const lines = ['Отменить и удалить эти файлы?', '', ...preview.files];
  if (preview.protected.length) lines.push('', 'Задачи, которые останутся в очереди:', ...preview.protected);
  return window.confirm(lines.join('\n')) ? preview.confirmation : undefined;
}

async function client() {
  const c = await connectedClient();
  if (!c) throw new Error('Профиль не подключён к Tidy Reel (Настройки)');
  return c;
}

function done(result: { error?: unknown; response: Response }): void {
  if (!result.response.ok) throw new Error(serviceErrorText(result.response.status, result.error));
}

export const continueTransfer = singleFlight(async function continueTransfer(
  queue: QueueName,
  id: number,
  messageId: number,
  action: components['schemas']['TransferDecision']['action'],
  path: string = '',
) {
  const c = await client();
  if (action === 'locate') {
    const picked = await c.POST('/api/{queue}/pick-original', { params: { path: { queue } } });
    done(picked);
    if (!picked.data) return;
    path = picked.data;
  }
  done(
    await c.POST('/api/{queue}/jobs/{job_id}/transfer', {
      params: { path: { queue, job_id: id } },
      body: { message_id: messageId, action, path },
    }),
  );
});
