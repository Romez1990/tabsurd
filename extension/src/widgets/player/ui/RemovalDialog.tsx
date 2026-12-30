import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import LinearProgress from '@mui/material/LinearProgress';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { playerRemoval, type RemovalPlan } from '@/entities/watch';
import { browser } from '@/shared/browser';
import { errorText } from '@/shared/lib';
import { usePendingAction } from '@/shared/ui';
import { toggleVersion } from '../model/removal';

const kinds: Record<string, string> = {
  video: 'Скачивание',
  channel: 'Канал',
  subscription: 'Подписка',
  redownload: 'Перескачивание',
  recompress: 'Сжатие',
};
const states: Record<string, string> = {
  queued: 'В очереди',
  paused: 'На паузе',
  downloading: 'Скачивание',
  checking_music: 'Проверка музыки',
  checking_duplicates: 'Проверка дубликатов',
  compression_queued: 'В очереди сжатия',
  compressing: 'Сжатие',
  running: 'Сжатие',
  original_waiting: 'Ждёт «Готово»',
  decision_waiting: 'Ждёт решения',
  done: 'Готово',
  error: 'Ошибка',
};

/** Keep the confirmed target independent of VLC advancing to a different video. */
export function RemovalDialog({
  fileId,
  initial,
  onClose,
  onDone,
}: {
  fileId: number;
  initial: RemovalPlan;
  onClose: () => void;
  onDone: () => void;
}) {
  const [plan, setPlan] = useState(initial);
  const [error, setError] = useState('');
  const { pending, slow, run } = usePendingAction();
  const many = plan.videos.length > 1;
  const count = plan.selected.length;
  const update = (selected: string[] | null, confirm = false) =>
    run(async () => {
      setError('');
      if (selected?.length === 0) {
        setPlan({ ...plan, selected, jobs: [], permanent: [], recycle: [], confirmation: '' });
        return;
      }
      const result = await playerRemoval(fileId, { selected, ...(confirm ? { confirmation: plan.confirmation } : {}) });
      if (confirm) onDone();
      else setPlan(result);
    }).catch((e: unknown) => setError(errorText(e)));

  return (
    <Dialog open fullWidth maxWidth="sm" onClose={pending ? undefined : onClose} aria-labelledby="remove-video">
      <DialogTitle id="remove-video">Удалить видео?</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ overflowWrap: 'anywhere' }}>
          {many && (
            <Stack>
              {plan.videos.map((path) => (
                <FormControlLabel
                  key={path}
                  disabled={pending}
                  control={
                    <Checkbox
                      checked={plan.selected.includes(path)}
                      onChange={() => update(toggleVersion(plan, path))}
                    />
                  }
                  label={path}
                />
              ))}
              {plan.original && (
                <Typography variant="caption">Оригинал можно удалить только со всеми версиями.</Typography>
              )}
            </Stack>
          )}
          {slow && <LinearProgress />}
          {error ? (
            <Alert severity="error">{error}</Alert>
          ) : (
            <>
              {plan.jobs.length > 0 && (
                <Stack spacing={0.5}>
                  <Typography variant="subtitle2">Будут отменены задания</Typography>
                  {plan.jobs.map((job) => (
                    <Link
                      key={job.queue + job.id}
                      target="_blank"
                      rel="noopener"
                      href={`${browser.runtime.getURL('/app.html')}#${job.queue}?job=${job.id}`}
                    >
                      {kinds[job.kind] ?? 'Задание'} · Группа №{job.group_id} · {states[job.state] ?? 'В обработке'}
                    </Link>
                  ))}
                </Stack>
              )}
              {plan.permanent.length > 0 && (
                <Alert severity="warning">
                  <Typography variant="subtitle2">Будут удалены безвозвратно</Typography>
                  {plan.permanent.map((path) => (
                    <div key={path}>{path}</div>
                  ))}
                </Alert>
              )}
              {plan.recycle.length > 0 && (
                <Stack>
                  <Typography variant="subtitle2">В корзину Windows</Typography>
                  {plan.recycle.map((path) => (
                    <Typography variant="body2" key={path}>
                      {path}
                    </Typography>
                  ))}
                </Stack>
              )}
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button disabled={pending} onClick={onClose}>
          Отмена
        </Button>
        {error ? (
          <Button disabled={pending} onClick={() => update(null)}>
            Обновить список
          </Button>
        ) : (
          <Button
            variant="contained"
            color="error"
            disabled={!count || pending}
            onClick={() => update(plan.selected, true)}
          >
            {many ? `Удалить (${count})` : 'Удалить'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
