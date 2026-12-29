import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import TextField from '@mui/material/TextField';
import { useState } from 'react';
import { AsyncButton } from '@/shared/ui';
import { addAnnotation } from '../api/service';

export type AnnotationKind = 'Добавить ярлык' | 'Добавить Hot-момент';

export function AnnotationDialog({
  kind,
  queue,
  jobId,
  onClose,
}: {
  kind: AnnotationKind;
  queue: 'downloads' | 'recompress';
  jobId: number;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const moment = kind === 'Добавить Hot-момент';
  const value = text.trim();
  const valid = value && (!moment || (/^[0-9]+$/.test(value) && Number.isSafeInteger(Number(value))));
  async function submit() {
    try {
      await addAnnotation(queue, jobId, moment ? Number(value) : value);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  }
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{kind}</DialogTitle>
      <DialogContent>
        <TextField
          autoFocus
          fullWidth
          margin="normal"
          value={text}
          onChange={(event) => setText(event.target.value)}
          label={moment ? 'Секунда исходного видео' : 'Полный путь к папке библиотеки'}
          helperText={
            moment
              ? 'После монтажа останутся только моменты из сохранённых фрагментов.'
              : 'Ярлык появится после обработки видео.'
          }
        />
        {error && <Alert severity="error">{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Отмена</Button>
        <AsyncButton disabled={!valid} onClick={submit}>
          Добавить
        </AsyncButton>
      </DialogActions>
    </Dialog>
  );
}
