import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import LinearProgress from '@mui/material/LinearProgress';

import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { playerRemoval, type RemovalPlan } from '@/entities/watch';

import { errorText } from '@/shared/lib';
import { FileLabel, QueueImpact, usePendingAction } from '@/shared/ui';
import { toggleVersion } from '../model/removal';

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
                  label={<span title={path}>{path.split(/[\\/]/).at(-1)}</span>}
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
                    <QueueImpact job={job} key={job.queue + job.id} effect="Отмена" />
                  ))}
                </Stack>
              )}
              {plan.permanent.length > 0 && (
                <Alert severity="warning">
                  <Typography variant="subtitle2">Будут удалены безвозвратно</Typography>
                  {plan.permanent.map((path) => (
                    <div key={path}>
                      <FileLabel path={path} others={[...plan.recycle, ...plan.permanent]} />
                    </div>
                  ))}
                </Alert>
              )}
              {plan.recycle.length > 0 && (
                <Stack>
                  <Typography variant="subtitle2">В корзину Windows</Typography>
                  {plan.recycle.map((path) => (
                    <Typography variant="body2" key={path}>
                      <FileLabel path={path} others={[...plan.recycle, ...plan.permanent]} />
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
