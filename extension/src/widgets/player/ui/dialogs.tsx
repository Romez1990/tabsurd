import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { type FoundFile, findFilesByName, mergeFiles, previewPlayerMerge } from '@/entities/watch';
import { formatBytes } from '@/shared/db';
import { displayPath, errorText } from '@/shared/lib';
import { AsyncButton, MergeConfirmation } from '@/shared/ui';

export { FramePicker } from '@/entities/watch';

/**
 * «Отметить как перезалив и объединить» (section 3.5): another archive video by its name, which one to keep, then the
 * confirmation. It is a confirmed duplicate: the other file goes to the Windows trash, the data join
 * (tidy-reel/docs/indexing.md, section 4.1).
 */
export function MergeDialog({
  fileId,
  path,
  onDone,
  onClose,
}: {
  fileId: number;
  path: string;
  onDone: () => void;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const [plan, show] = useState<Awaited<ReturnType<typeof previewPlayerMerge>>>();
  const [pending, wait] = useState(false);
  const [found, setFound] = useState<FoundFile[]>([]);
  const [other, setOther] = useState<FoundFile | null>(null);
  const [keep, setKeep] = useState<'this' | 'other'>('this');
  const [error, setError] = useState('');
  const search = () =>
    void findFilesByName(text)
      .then((videos) => setFound(videos.filter((video) => video.id !== fileId)))
      .catch((e: unknown) => setError(errorText(e)));
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      {plan && other && (
        <MergeConfirmation
          plan={plan}
          cancel={() => show(undefined)}
          busy={pending}
          accept={async () => {
            wait(true);
            try {
              await mergeFiles(fileId, other.id, keep, plan.confirmation);
              onDone();
            } catch (e) {
              setError(errorText(e));
              show(undefined);
            } finally {
              wait(false);
            }
          }}
        />
      )}
      <DialogTitle>Отметить как перезалив и объединить</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error">{error}</Alert>}
        {!other ? (
          <>
            <TextField
              autoFocus
              fullWidth
              size="small"
              label="Имя другого видео"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && search()}
              sx={{ mt: 1 }}
            />
            <List dense>
              {found.map((video) => (
                <ListItemButton key={video.id} onClick={() => setOther(video)}>
                  <ListItemText
                    primary={video.title}
                    secondary={`${displayPath(video.path)} · ${formatBytes(video.size)}`}
                  />
                </ListItemButton>
              ))}
            </List>
          </>
        ) : (
          <RadioGroup value={keep} onChange={(e) => setKeep(e.target.value as 'this' | 'other')}>
            <FormControlLabel value="this" control={<Radio />} label={`Оставить это: ${displayPath(path)}`} />
            <FormControlLabel
              value="other"
              control={<Radio />}
              label={`Оставить другое: ${displayPath(other.path)} · ${formatBytes(other.size)}`}
            />
            <Typography variant="body2" color="text.secondary">
              Перед объединением проверьте список файлов и заданий.
            </Typography>
          </RadioGroup>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Отмена</Button>
        <AsyncButton
          variant="contained"
          color="warning"
          disabled={!other}
          onClick={() =>
            other &&
            previewPlayerMerge(fileId, other.id, keep)
              .then(show)
              .catch((e: unknown) => setError(errorText(e)))
          }
        >
          Объединить
        </AsyncButton>
      </DialogActions>
    </Dialog>
  );
}
