import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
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
import { restoreTrashedGroup, restoreTrashedSubscription, useServiceTopic } from '@/shared/api';
import { useSettings } from '@/shared/config';
import { errorText, formatDateTime } from '@/shared/lib';
import { usePaging } from '@/shared/ui';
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
    () => trashEntries(saved, snapshot?.groups ?? [], snapshot?.subscriptions ?? []),
    [saved, snapshot],
  );
  const { visible, footer } = usePaging(entries, {});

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
      {connected && !online && <Alert severity="warning">Локальный сервис Tidy Reel не отвечает</Alert>}
      {entries.length === 0 && <Typography color="text.secondary">Корзина пуста.</Typography>}
      {visible.map((entry) => (
        <Paper key={entry.key} variant="outlined" sx={{ px: 1.5, py: 1 }}>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <Stack sx={{ flex: 1, minWidth: 0 }}>
              <Typography noWrap title={entry.title}>
                {entry.title}
              </Typography>
              <Typography variant="body2" color="text.secondary" noWrap>
                {entry.place} · удалено {formatDateTime(entry.deletedAt)}
              </Typography>
            </Stack>
            <Button size="small" onClick={() => void restore(entry)}>
              Восстановить
            </Button>
          </Stack>
        </Paper>
      ))}
      {footer}
    </Stack>
  );
}

/** Brings the entry back to where it was deleted from. */
async function restoreEntry(entry: TrashEntry): Promise<void> {
  if (entry.kind === 'saved') return restoreSavedItem(entry.id);
  if (entry.kind === 'group') return restoreTrashedGroup(entry.queue, entry.id);
  if (entry.kind === 'subscription') return restoreTrashedSubscription(entry.id);
  const item = await getSaved(entry.id);
  if (item) await addSaved(restoreSavedTab(item, entry.index));
}
