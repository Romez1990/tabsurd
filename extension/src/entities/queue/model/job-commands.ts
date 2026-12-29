import { connectedClient, type LocalServiceSchemas, queueItemAction, serviceErrorText } from '@/shared/api';
import { singleFlight } from '@/shared/lib';
import { QUEUE_FILTERS } from './address';

type Match = LocalServiceSchemas['MatchingSelection'];
type Action = 'retry' | 'read' | 'cancel' | 'delete';
type Queue = 'downloads' | 'recompress';

export function jobCommands(match: Match) {
  const commands: { action: Action; label: string }[] = [];
  const count = match.jobs.length;
  const retries = match.retry_jobs?.length;
  const unread = Object.keys(match.unread_messages ?? {}).length;
  if (retries) commands.push({ action: 'retry', label: `Повторить (${retries})` });
  if (unread) commands.push({ action: 'read', label: `Пометить как прочитано (${unread})` });
  if (match.delete_jobs?.length) commands.push({ action: 'delete', label: `Отменить и удалить (${count})` });
  else if (count && match.cancel_jobs?.length === count)
    commands.push({ action: 'cancel', label: `Отменить (${count})` });
  return commands;
}

function check(result: { response: Response; error?: unknown }) {
  if (!result.response.ok) throw Error(serviceErrorText(result.response.status, result.error));
}

/** Recheck the ordered selection before any mutation. A changed action never falls back to another one. */
export const runJobCommand = singleFlight(
  async (
    queue: Queue,
    ids: number[],
    filters: string,
    action: Action,
    view: LocalServiceSchemas['QueueView'] | null = null,
  ) => {
    const client = await connectedClient();
    if (!client) throw Error('Профиль не подключён к Tidy Reel');
    const current = await client.POST('/api/{queue}/selection', {
      params: { path: { queue } },
      body: {
        actions: true,
        locate: false,
        groups: [],
        jobs: ids,
        view,
        filters: QUEUE_FILTERS.filter((f) => filters.split(',').includes(f)),
      },
    });
    check(current);
    const match = current.data;
    if (
      !match ||
      match.jobs.join(',') !== ids.join(',') ||
      !jobCommands(match).some((command) => command.action === action)
    )
      throw Error('Состояние выделенных видео изменилось. Откройте меню снова.');

    const failures: string[] = [];
    async function attempt(id: number, send: () => Promise<void>) {
      try {
        await send();
      } catch (error) {
        failures.push(`${id} · ${String(error)}`);
      }
    }
    if (action === 'retry') {
      for (const id of match.retry_jobs ?? []) await attempt(id, () => queueItemAction(queue, id, 'retry'));
    } else if (action === 'read') {
      for (const id of ids)
        for (const message of match.unread_messages?.[id] ?? []) {
          const params = { path: { message_id: message } };
          await attempt(id, async () =>
            check(
              queue === 'downloads'
                ? await client.POST('/api/downloads/messages/{message_id}/read', { params })
                : await client.POST('/api/recompress/messages/{message_id}/read', { params }),
            ),
          );
        }
    } else {
      // Even jobs without results need their own preview and POST. The service revalidates each file list.
      const plans = new Map<number, LocalServiceSchemas['CancelPreviewModel']>();
      for (const id of ids) {
        const preview = await client.GET('/api/{queue}/jobs/{job_id}/cancel', {
          params: { path: { queue, job_id: id } },
        });
        if (!preview.response.ok) throw Error(`${id} · ${serviceErrorText(preview.response.status, preview.error)}`);
        if (!preview.data || (preview.data.files.length && !preview.data.confirmation))
          throw Error(`Не удалось проверить файлы задания ${id}`);
        plans.set(id, preview.data);
      }
      const files = [...plans.values()].flatMap((plan) => plan.files);
      if (action === 'cancel' && (files.length || [...plans.values()].some((plan) => plan.confirmation)))
        throw Error('Список файлов изменился. Откройте меню снова.');
      if (action === 'delete') {
        const lines = [
          `Отменить все выбранные задания (${ids.length}) и удалить их результаты?`,
          `Файлов к удалению: ${files.length}`,
          ...files,
        ];
        const protectedJobs = [...plans.values()].flatMap((plan) => plan.protected);
        if (protectedJobs.length) lines.push('Защищённые задания останутся в очереди:', ...protectedJobs);
        if (!window.confirm(lines.join('\n'))) return;
      }
      for (const [id, plan] of plans) {
        await attempt(id, async () =>
          check(
            await client.POST('/api/{queue}/jobs/{job_id}/cancel', {
              params: { path: { queue, job_id: id } },
              body: { confirmation: plan.confirmation ?? null },
            }),
          ),
        );
      }
    }
    if (failures.length) throw Error(failures.join('\n'));
  },
);
