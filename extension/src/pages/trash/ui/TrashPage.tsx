import Alert from '@mui/material/Alert';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addSaved,
  getSaved,
  listTrashedSaved,
  restoreSavedItem,
  restoreSavedTab,
  type SavedItem,
  TRASH_DAYS,
} from '@/entities/saved';
import {
  playQueueItem,
  restoreTrashedGroup,
  restoreTrashedJob,
  restoreTrashedMoment,
  restoreTrashedSubscription,
  useServiceTopic,
} from '@/shared/api';
import { useSettings } from '@/shared/config';
import { errorText, formatDateTime, type Hotkey, hotkeyTitle, playbackMenu, singleFlight } from '@/shared/lib';
import {
  AsyncButton,
  LIST_ITEM_ATTRIBUTE,
  SELECTED_ROW_SX,
  ServiceDown,
  selectionHotkeys,
  usePageHotkeys,
  usePaging,
  useRowSelection,
} from '@/shared/ui';
import { type TrashEntry, trashEntries } from '../model/entries';

/** "Trash" (docs/extension/pages/trash.md): what was deleted in the last 30 days, with "Восстановить". */
export function TrashPage() {
  const [saved, setSaved] = useState<SavedItem[]>([]);
  const [error, setError] = useState('');
  const connected = Boolean(useSettings()?.localServiceKey);
  const { snapshot, online } = useServiceTopic('trash', true);
  const reload = useCallback(() => void listTrashedSaved().then(setSaved), []);
  useEffect(reload, [reload]);
  const entries = useMemo(
    () => trashEntries(saved, snapshot?.groups ?? [], snapshot?.subscriptions ?? [], snapshot?.moments ?? []),
    [saved, snapshot],
  );
  const { visible, footer, turnPage } = usePaging(entries, {});
  const { selected, move } = useRowSelection(visible.map((entry) => entry.key));
  const hotkeys: Hotkey[] = [
    ...selectionHotkeys(move),
    {
      keys: ['Enter'],
      shown: 'Enter',
      label: 'восстановить',
      run: () => {
        const entry = visible.find((e) => e.key === selected);
        if (entry) void restore(entry);
      },
    },
    { keys: ['ArrowLeft'], shown: '← →', label: 'страницы', run: () => turnPage(-1) },
    { keys: ['ArrowRight'], shown: '→', label: 'вперёд', secondary: true, run: () => turnPage(1) },
  ];
  const { hint, help } = usePageHotkeys(hotkeys);

  async function restoreJob(queue: 'downloads' | 'recompress', id: number) {
    try {
      await restoreTrashedJob(queue, id);
    } catch (e) {
      setError(errorText(e));
    }
  }

  async function restore(entry: TrashEntry) {
    try {
      await restoreEntry(entry);
    } catch (e) {
      setError(errorText(e));
    }
    reload();
  }

  return (
    <Stack spacing={1}>
      <Typography variant="body2" color="text.secondary">
        Удалённое хранится {TRASH_DAYS} дней, потом стирается.
      </Typography>
      {error && (
        <Alert severity="error" onClose={() => setError('')}>
          {error}
        </Alert>
      )}
      {/* While the service is down the last snapshot stays, dimmed (docs/extension/queues.md, section 6). */}
      <ServiceDown online={!connected || online}>
        {entries.length === 0 && <Typography color="text.secondary">Корзина пуста.</Typography>}
        {visible.map((entry) => (
          <Paper
            key={entry.key}
            variant="outlined"
            sx={{ px: 1.5, py: 1, ...(entry.key === selected ? SELECTED_ROW_SX : {}) }}
            {...{ [LIST_ITEM_ATTRIBUTE]: entry.key }}
          >
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
              <Stack sx={{ flex: 1, minWidth: 0 }}>
                <Typography noWrap title={entry.title}>
                  {entry.title}
                </Typography>
                <Typography variant="body2" color="text.secondary" noWrap>
                  {entry.place} · удалено {formatDateTime(entry.deletedAt)}
                </Typography>
              </Stack>
              <Tooltip title={hotkeyTitle('Восстановить', 'Enter')}>
                <AsyncButton size="small" onClick={() => restore(entry)}>
                  {entry.kind === 'group' ? 'Восстановить группу' : 'Восстановить'}
                </AsyncButton>
              </Tooltip>
            </Stack>
            {entry.kind === 'group' && entry.jobs.length > 0 && (
              <Stack component="ul" sx={{ listStyle: 'none', pl: 2, my: 0.5 }}>
                {entry.jobs.map((job) => (
                  <Stack key={job.id} component="li" direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <Typography variant="body2" noWrap sx={{ flex: 1 }} title={job.title}>
                      {job.title}
                    </Typography>
                    {job.reupload_of != null && (
                      <AsyncButton
                        size="small"
                        onContextMenu={(event) =>
                          playbackMenu(event, () => playQueueItem('downloads', job.reupload_of!, 'compressed', true))
                        }
                        onClick={() =>
                          playQueueItem('downloads', job.reupload_of!, 'compressed').catch((e) =>
                            setError(errorText(e)),
                          )
                        }
                      >
                        Открыть видео № {job.reupload_of}
                      </AsyncButton>
                    )}
                    <AsyncButton size="small" onClick={() => restoreJob(entry.queue, job.id)}>
                      Восстановить
                    </AsyncButton>
                  </Stack>
                ))}
              </Stack>
            )}
          </Paper>
        ))}
        <Stack spacing={1}>{footer}</Stack>
      </ServiceDown>
      {hint}
      {help}
    </Stack>
  );
}

/** Brings the entry back to where it was deleted from. */
const restoreEntry = singleFlight(async (entry: TrashEntry): Promise<void> => {
  if (entry.kind === 'saved') return restoreSavedItem(entry.id);
  if (entry.kind === 'group') return restoreTrashedGroup(entry.queue, entry.id);
  if (entry.kind === 'subscription') return restoreTrashedSubscription(entry.id);
  // A moment whose file is gone stays in the trash with «Файл не найден» (docs/extension/pages/trash.md).
  if (entry.kind === 'moment') {
    await restoreTrashedMoment(entry.id);
    return;
  }
  const item = await getSaved(entry.id);
  if (item) await addSaved(restoreSavedTab(item, entry.index));
});
