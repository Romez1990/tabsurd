import Alert from '@mui/material/Alert';
import { useState } from 'react';
import { useSettings } from '@/shared/config';
import { AsyncButton } from '@/shared/ui';
import { reindexErrorText, reindexModels } from '../model/reindex';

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
    const result = await reindexModels(settings.localServicePort, settings.localServiceKey).finally(() =>
      setBusy(false),
    );
    setError(reindexErrorText(result, settings.localServicePort));
  };

  return <ReindexModelsButton busy={busy} error={error} onReindex={reindex} />;
}

/** The button in its three states (settings.md, section 1): ready, rebuilding until the service answers, failed. */
export function ReindexModelsButton({
  busy,
  error,
  onReindex,
}: {
  busy: boolean;
  error: string | undefined;
  onReindex: () => void;
}) {
  return (
    <>
      {error && <Alert severity="error">{error}</Alert>}
      <AsyncButton variant="outlined" disabled={busy} sx={{ minWidth: '19ch' }} onClick={onReindex}>
        {busy ? 'Обновляется…' : 'Обновить модели'}
      </AsyncButton>
    </>
  );
}
