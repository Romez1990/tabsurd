import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { checkSubscriptionsNow, type Subscription, unsubscribe, updateSubscription } from '@/entities/download';
import { restoreTrashedSubscription, useServiceTopic } from '@/shared/api';
import { displayPath, errorText, formatDateTime } from '@/shared/lib';
import { AsyncButton, ServiceDown, useUndo } from '@/shared/ui';
import { DownloadForm } from '@/widgets/download-form';
import { describeFilters } from '../model/filters';

/** "Subscriptions" (docs/extension/pages/downloads.md, section 2): filters, pause, "Check now". */
export function SubscriptionsPage() {
  // The list comes over the WebSocket: after an action the service sends a new snapshot itself.
  const { snapshot: subscriptions, online } = useServiceTopic('subscriptions', true);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  /** The subscription whose settings dialog is open (docs/extension/pages/downloads.md, section 2). */
  const [editing, setEditing] = useState<Subscription | null>(null);

  const { offerUndo, undoNotice } = useUndo((e) => setMessage({ text: errorText(e), error: true }));

  const run = (action: () => Promise<unknown>, done?: string) =>
    action()
      .then(() => {
        if (done) setMessage({ text: done, error: false });
      })
      .catch((e: unknown) => setMessage({ text: errorText(e), error: true }));

  /** Unsubscribing asks nothing: the subscription goes to the trash and the notice offers to take it back. */
  const unsubscribeWithUndo = async (s: Subscription) => {
    await unsubscribe(s.id);
    offerUndo(`«${s.title}» в корзине`, () => restoreTrashedSubscription(s.id));
  };

  return (
    <Stack spacing={1}>
      {message && (
        <Alert severity={message.error ? 'error' : 'success'} onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}
      {/* While the service is down the last snapshot stays, dimmed (docs/extension/queues.md, section 6). */}
      <ServiceDown online={online}>
        <Stack spacing={1}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography variant="body2" color="text.secondary">
              Каналы проверяются раз в 3 дня, пока работает Tidy Reel. Подписаться — на странице канала.
            </Typography>
            <AsyncButton
              onClick={() => run(() => checkSubscriptionsNow(), 'Подписки будут проверены в ближайшие секунды')}
            >
              Проверить все сейчас
            </AsyncButton>
          </Stack>
          {subscriptions?.length === 0 && <Typography color="text.secondary">Подписок нет.</Typography>}
          {subscriptions?.map((s) => (
            <Paper key={s.id} variant="outlined" sx={{ px: 1.5, py: 1 }}>
              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                <Stack sx={{ flex: 1, minWidth: 0 }}>
                  <Typography noWrap>
                    {s.title}
                    {s.paused ? ' — на паузе' : ''}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" noWrap title={displayPath(s.folder)}>
                    {displayPath(s.folder)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {describeFilters(s.filters)}
                    {s.last_error
                      ? null
                      : s.checked_at
                        ? ` · проверена ${formatDateTime(Date.parse(s.checked_at))}, новых: ${s.last_found ?? 0}`
                        : ' · проверка скоро'}
                  </Typography>
                  {s.last_error && (
                    <Typography variant="body2" color="error">
                      Не удалось проверить канал: {s.last_error}
                    </Typography>
                  )}
                </Stack>
                <AsyncButton
                  size="small"
                  onClick={() =>
                    run(() => checkSubscriptionsNow(s.id), `«${s.title}» будет проверена в ближайшие секунды`)
                  }
                >
                  Проверить сейчас
                </AsyncButton>
                <Button size="small" onClick={() => setEditing(s)}>
                  Параметры
                </Button>
                <AsyncButton size="small" onClick={() => run(() => updateSubscription(s.id, { paused: !s.paused }))}>
                  {s.paused ? 'Продолжить' : 'Пауза'}
                </AsyncButton>
                <AsyncButton size="small" color="warning" onClick={() => run(() => unsubscribeWithUndo(s))}>
                  Отписаться
                </AsyncButton>
              </Stack>
            </Paper>
          ))}
        </Stack>
      </ServiceDown>
      <Dialog open={editing !== null} onClose={() => setEditing(null)} fullWidth maxWidth="md">
        {editing && (
          <Box sx={{ height: 600, display: 'flex', flexDirection: 'column' }}>
            <DownloadForm
              url={editing.channel_url}
              mode="edit"
              subscription={editing}
              onDone={(result) => {
                setEditing(null);
                if (result.action === 'unsubscribed')
                  offerUndo(`«${editing.title}» в корзине`, () => restoreTrashedSubscription(editing.id));
              }}
              onClose={() => setEditing(null)}
            />
          </Box>
        )}
      </Dialog>
      {undoNotice}
    </Stack>
  );
}
