import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { LocalServiceSchemas as S } from '@/shared/api';
import { AsyncButton } from './AsyncButton';
import { FileLabel, QueueImpact } from './QueueImpact';
export function MergeConfirmation({
  plan,
  cancel,
  accept,
  busy = false,
}: {
  plan: S['MergePreview'];
  cancel: () => void;
  accept: () => Promise<void>;
  busy?: boolean;
}) {
  return (
    <Dialog open fullWidth maxWidth="sm" onClose={() => !busy && cancel()}>
      <DialogTitle>Подтвердить объединение</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ overflowWrap: 'anywhere' }}>
          <Typography variant="subtitle2">Сохранить</Typography>
          {Object.entries(plan.moves).map(([a, b]) => {
            const [left = a, right = b] = plan.labels?.[a] ?? [a, b];
            return a === b ? (
              <div key={a}>
                <FileLabel path={a} others={Object.values(plan.moves)} />
              </div>
            ) : (
              <div key={a}>
                <FileLabel path={a} others={[]} label={left} /> → <FileLabel path={b} others={[]} label={right} />
              </div>
            );
          })}
          {plan.permanent.length > 0 && (
            <Alert severity="warning">
              Удалить безвозвратно · {plan.permanent.length}
              {plan.permanent.map((path) => (
                <div key={path}>
                  <FileLabel path={path} others={[...plan.permanent, ...plan.recycle]} />
                </div>
              ))}
            </Alert>
          )}
          {plan.recycle.length > 0 && (
            <div>
              В корзину Windows · {plan.recycle.length}
              {plan.recycle.map((path) => (
                <div key={path}>
                  <FileLabel path={path} others={[...plan.permanent, ...plan.recycle]} />
                </div>
              ))}
            </div>
          )}
          {plan.jobs.length > 0 && (
            <Stack sx={{ alignItems: 'flex-start' }}>
              <Typography variant="subtitle2">Изменения в очередях</Typography>
              {plan.jobs.map((j) => (
                <Stack key={j.queue + j.id} direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                  <FileLabel path={j.path} others={plan.jobs.map((item) => item.path)} />
                  <QueueImpact
                    job={j}
                    key={j.queue + j.id}
                    effect={
                      j.action === 'duplicate'
                        ? 'Дубликат → в корзину'
                        : j.action === 'cancel'
                          ? 'Отмена'
                          : j.state === 'paused'
                            ? 'Останется на паузе'
                            : j.state === 'original_waiting'
                              ? 'Ждёт «Готово»'
                              : j.state === 'running' || j.state === 'compressing'
                                ? 'Сжатие с начала'
                                : j.state === 'done'
                                  ? 'Сохранить результат'
                                  : 'Сохранить задачу'
                    }
                  />
                </Stack>
              ))}
            </Stack>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={() => cancel()}>
          Отмена
        </Button>
        <AsyncButton variant="contained" disabled={busy} onClick={accept}>
          Принять
        </AsyncButton>
      </DialogActions>
    </Dialog>
  );
}
