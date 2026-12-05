import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import { useState } from 'react';
import { useSettings } from '@/shared/config';
import { reindexModels } from '../model/reindex';

/**
 * The "Обновить модели" button of settings (docs/extension/pages/settings.md, section 1); shows itself only when
 * the profile is connected to Tidy Reel.
 */
export function ReindexModels() {
  const settings = useSettings();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (!settings?.localServiceKey) return null;

  const reindex = async () => {
    setBusy(true);
    setError(undefined);
    const result = await reindexModels(settings.localServicePort, settings.localServiceKey);
    setBusy(false);
    if (result.ok) return;
    if (result.reason === 'unreachable') {
      setError(`Tidy Reel не отвечает на порту ${settings.localServicePort}: запущен ли локальный сервис?`);
    } else {
      setError(`Не удалось обновить модели: ${result.message}`);
    }
  };

  return (
    <>
      {error && <Alert severity="error">{error}</Alert>}
      <Button variant="outlined" disabled={busy} onClick={() => void reindex()}>
        {busy ? 'Обновляется…' : 'Обновить модели'}
      </Button>
    </>
  );
}
