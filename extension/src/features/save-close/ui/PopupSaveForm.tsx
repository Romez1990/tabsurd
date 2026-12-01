import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { type FormEvent, useEffect, useState } from 'react';
import type { Browser } from '@/shared/browser';
import { errorText } from '@/shared/lib';
import { loadPopupSaveTarget, PopupTabsCloseError, saveAndClosePopupTabs } from '../model/save-close';

/** Save the highlighted tabs or current window from the popup (docs/extension/pages/popup.md). */
export function PopupSaveForm({
  onDone,
  onTabs,
}: {
  onDone: () => void;
  onTabs?: (tabs: readonly Browser.tabs.Tab[]) => void;
}) {
  const [target, setTarget] = useState<Awaited<ReturnType<typeof loadPopupSaveTarget>>>();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    void loadPopupSaveTarget().then(
      (next) => {
        setTarget(next);
        onTabs?.(next?.tabs ?? []);
      },
      (e: unknown) => setError(errorText(e)),
    );
  }, [onTabs]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!target || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await saveAndClosePopupTabs(target, name);
      onDone();
    } catch (e) {
      if (e instanceof PopupTabsCloseError) setTarget(null);
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack component="form" spacing={1.5} onSubmit={handleSubmit} sx={{ px: 2, py: 1.5 }}>
      {target && (
        <Typography color="text.secondary" variant="body2">
          {target.hasSelection ? `Выделенные вкладки · ${target.tabs.length}` : `Текущее окно · ${target.tabs.length}`}
        </Typography>
      )}
      <TextField
        disabled={!target || busy}
        label="Название группы"
        onChange={(event) => setName(event.target.value)}
        placeholder={target?.defaultTitle}
        size="small"
        slotProps={{ inputLabel: { shrink: true } }}
        value={name}
      />
      <Button disabled={!target || busy} type="submit" variant="contained" sx={{ alignSelf: 'flex-end' }}>
        Сохранить и закрыть
      </Button>
      {error && <Alert severity="error">{error}</Alert>}
    </Stack>
  );
}
