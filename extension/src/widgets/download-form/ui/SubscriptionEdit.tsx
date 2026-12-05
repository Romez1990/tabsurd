import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useCallback, useEffect, useState } from 'react';
import {
  type Filters,
  knownSubscription,
  linkModel,
  type Subscription,
  unsubscribe,
  updateSubscription,
} from '@/entities/download';
import { CreateFooter, QueuePriorityField } from '@/entities/queue';
import { PresetSection } from '@/features/recompress-presets';
import { type RunPreset, useServiceTopic } from '@/shared/api';
import { errorText } from '@/shared/lib';
import type { FormResult } from '../model/result';
import { ChannelTarget } from './ChannelTarget';
import { FiltersForm } from './FiltersForm';

/**
 * The form in the "edit a subscription" mode (docs/extension/pages/downloads.md, section 0.1): no site is asked, the
 * name comes from the subscription. `subscription` is given in the dialog of the "Subscriptions" page; the popup only
 * knows the address and finds the subscription by it.
 */
export function SubscriptionEdit({
  url,
  subscription,
  onDone,
  onClose,
}: {
  url: string;
  subscription: Subscription | undefined;
  onDone: (result: FormResult) => void;
  onClose: () => void;
}) {
  const found = useSubscription(url, subscription);
  if (found === 'missing') return <Alert severity="warning">Подписки на этот канал нет</Alert>;
  if (!found) return null;
  return <EditFields key={found.id} subscription={found} onDone={onDone} onClose={onClose} />;
}

/** The given subscription, or the one to the channel at the address (the service tells the id, the topic the rest). */
function useSubscription(url: string, given: Subscription | undefined): Subscription | 'missing' | null {
  const [id, setId] = useState<number | null | undefined>(given?.id);
  const { snapshot } = useServiceTopic('subscriptions', true);
  useEffect(() => {
    if (given) return;
    void knownSubscription(url)
      .then(setId)
      .catch((e: unknown) => {
        console.error(e);
        setId(null);
      });
  }, [url, given]);
  if (given) return given;
  if (id === null) return 'missing';
  return snapshot?.find((s) => s.id === id) ?? null;
}

function EditFields({
  subscription,
  onDone,
  onClose,
}: {
  subscription: Subscription;
  onDone: (result: FormResult) => void;
  onClose: () => void;
}) {
  const [filters, setFilters] = useState<Filters>(subscription.filters);
  const [preset, setPreset] = useState<RunPreset>({
    preset_id: subscription.preset_id,
    preset_edits: subscription.preset_edits,
  });
  const [folder, setFolder] = useState<string | null>(subscription.folder);
  const [linkTo, setLinkTo] = useState<string | null>(null);
  const [paused, setPaused] = useState(subscription.paused);
  // The settings of the groups the checks make from now on (tidy-reel/docs/downloader.md, section 7).
  const [keepOriginal, setKeepOriginal] = useState(subscription.keep_original);
  const [groupPaused, setGroupPaused] = useState(subscription.group_paused);
  const [priority, setPriority] = useState(subscription.priority);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // A created model gets the link from the service; one picked by name gets it when the form is saved.
  const onTarget = useCallback((model: string | null, link: string | null) => {
    setFolder(model);
    setLinkTo(link);
  }, []);

  async function save() {
    if (!folder) return;
    await run(async () => {
      if (linkTo) await linkModel(linkTo, subscription.channel_url);
      await updateSubscription(subscription.id, {
        filters,
        ...preset,
        folder,
        paused,
        keep_original: keepOriginal,
        group_paused: groupPaused,
        priority,
      });
      onDone({ action: 'saved' });
    });
  }

  async function leave() {
    setConfirming(false);
    await run(async () => {
      await unsubscribe(subscription.id);
      onDone({ action: 'unsubscribed' });
    });
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  // Enter saves (in a text field only: a focused button handles Enter itself); Esc closes the popup or the dialog.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirming) onClose();
      if (e.key !== 'Enter' || e.isComposing || !(e.target instanceof HTMLInputElement) || busy || confirming) return;
      if (e.target.type === 'checkbox' || e.target.type === 'radio') return;
      // Enter picks a suggestion of the model field while its list is open.
      if (e.target.getAttribute('aria-expanded') === 'true') return;
      void save();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  return (
    <Stack sx={{ height: '100%', minHeight: 0 }}>
      <Stack spacing={2} sx={{ flex: 1, overflowY: 'auto', p: 2 }}>
        {error && <Alert severity="error">{error}</Alert>}
        <Paper variant="outlined" sx={{ p: 1.5 }}>
          <Typography>{subscription.title}</Typography>
          <Typography variant="body2" color="text.secondary" noWrap title={subscription.channel_url}>
            {subscription.channel_url}
          </Typography>
        </Paper>
        <ChannelTarget
          found={{ models: [subscription.folder], found_by: 'links' }}
          channelUrl={subscription.channel_url}
          channelName={subscription.title}
          onChange={onTarget}
        />
        <FiltersForm filters={filters} onChange={setFilters} />
        <PresetSection value={preset} onChange={setPreset} bySite url={subscription.channel_url} />
        {/* The pause of the check is its own: it does not touch the groups (section 0.1). */}
        <FormControlLabel
          control={<Checkbox size="small" checked={paused} onChange={(_, value) => setPaused(value)} />}
          label="Пауза: канал не проверяется"
        />
        <FormControlLabel
          control={<Checkbox size="small" checked={keepOriginal} onChange={(_, value) => setKeepOriginal(value)} />}
          label="Временно сохранить оригинал"
        />
        <Typography variant="body2" color="text.secondary">
          Эти настройки применяются к новым видео канала, когда проверка найдёт их.
        </Typography>
      </Stack>
      <Box sx={{ borderTop: 1, borderColor: 'divider', bgcolor: 'background.paper', px: 2, py: 1 }}>
        <CreateFooter paused={groupPaused} onPaused={setGroupPaused}>
          <QueuePriorityField value={priority} onChange={setPriority} />
          <Button variant="contained" disabled={!folder || busy} onClick={() => void save()}>
            Сохранить
          </Button>
          <Button color="warning" disabled={busy} onClick={() => setConfirming(true)}>
            Отписаться
          </Button>
        </CreateFooter>
      </Box>
      <Dialog open={confirming} onClose={() => setConfirming(false)}>
        <DialogTitle>Отписаться от «{subscription.title}»?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Подписка уйдёт в корзину и перестанет проверяться. Скачанные видео и очередь останутся.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirming(false)}>Отмена</Button>
          <Button color="warning" onClick={() => void leave()}>
            Отписаться
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
