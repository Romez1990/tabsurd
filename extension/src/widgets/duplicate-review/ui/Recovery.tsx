import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { createContext, type ReactNode, useState } from 'react';
import { useServiceTopic } from '@/shared/api';
import { errorText } from '@/shared/lib';
import { AsyncButton } from '@/shared/ui';
import { type RecoveryAction, resumeMerge, type StoppedMerge } from '../api/files';

export const Pending = createContext<StoppedMerge[]>([]);
export function QueueRecovery({ children }: { children: ReactNode }) {
  const { snapshot } = useServiceTopic('unfinished', true);
  return <Pending.Provider value={snapshot ?? []}>{children}</Pending.Provider>;
}
export function Recovery({ item }: { item: StoppedMerge }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function send(action: RecoveryAction, path = '') {
    setBusy(true);
    setError('');
    try {
      await resumeMerge(item.id, action, path);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Stack spacing={1} sx={{ overflowWrap: 'anywhere' }}>
      <Typography>
        {item.source} → {item.target}
      </Typography>
      <Alert severity="warning">{item.error}</Alert>
      {item.missing && <Typography>Прежний путь — {item.missing}</Typography>}
      {item.candidate && <Typography>Новый путь — {item.candidate}</Typography>}
      <Stack direction="row" sx={{ flexWrap: 'wrap' }}>
        {item.missing && (
          <>
            <AsyncButton disabled={busy} onClick={() => send('deleted', item.missing ?? '')}>
              Файл удалён
            </AsyncButton>
            <AsyncButton disabled={busy} onClick={() => send('locate')}>
              Указать новый путь
            </AsyncButton>
          </>
        )}
        {item.candidate && (
          <AsyncButton disabled={busy} color="error" onClick={() => send('approve', item.candidate ?? '')}>
            Переместить в корзину
          </AsyncButton>
        )}
        <AsyncButton disabled={busy} onClick={() => send('continue')}>
          Продолжить
        </AsyncButton>
      </Stack>
      {error && error !== item.error && <Alert severity="error">{error}</Alert>}
    </Stack>
  );
}
