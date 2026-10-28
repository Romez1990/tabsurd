import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Slider from '@mui/material/Slider';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useEffect, useState } from 'react';
import {
  chooseFrame,
  type FoundFile,
  findFilesByName,
  formatPosition,
  frameInfo,
  frameUrl,
  mergeFiles,
  resetFrame,
} from '@/entities/watch';
import { formatBytes } from '@/shared/db';
import { displayPath, errorText } from '@/shared/lib';

/**
 * «Выбрать превью» (docs/extension/pages/player.md, section 3.5): a frame large, the previous and the next frame, a
 * slider over the whole video, the number of the frame and the time. «Сохранить» puts the frame into the file,
 * «Превью с сайта» drops the choice (tidy-reel/docs/recompress.md, section 2.13.1).
 */
export function FramePicker({ fileId, onClose }: { fileId: number; onClose: () => void }) {
  const [info, setInfo] = useState<{ fps: number; count: number } | null>(null);
  const [index, setIndex] = useState(0);
  const [picture, setPicture] = useState<string | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    void frameInfo(fileId)
      .then((found) => {
        setInfo({ fps: found.fps, count: found.frame_count });
        setIndex(found.seconds === null ? 0 : Math.round(found.seconds * found.fps));
      })
      .catch((e: unknown) => setError(errorText(e)));
  }, [fileId]);
  useEffect(() => {
    if (!info) return;
    let url: string | null = null;
    let current = true;
    void frameUrl(fileId, index)
      .then((made) => {
        url = made;
        if (current) setPicture(made);
        else URL.revokeObjectURL(made);
      })
      .catch((e: unknown) => setError(errorText(e)));
    return () => {
      current = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [fileId, index, info]);
  const run = (action: () => Promise<void>) =>
    void action()
      .then(onClose)
      .catch((e: unknown) => setError(errorText(e)));
  const last = Math.max(0, (info?.count ?? 1) - 1);
  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Выбрать превью</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error">{error}</Alert>}
        <Box sx={{ bgcolor: 'common.black', aspectRatio: '16 / 9', display: 'flex', justifyContent: 'center' }}>
          {picture && <img src={picture} alt="" style={{ maxWidth: '100%', maxHeight: '100%' }} />}
        </Box>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mt: 1 }}>
          <IconButton aria-label="Предыдущий кадр" onClick={() => setIndex(Math.max(0, index - 1))}>
            <ChevronLeftIcon />
          </IconButton>
          <Slider min={0} max={last} value={index} onChange={(_, next) => setIndex(next as number)} />
          <IconButton aria-label="Следующий кадр" onClick={() => setIndex(Math.min(last, index + 1))}>
            <ChevronRightIcon />
          </IconButton>
        </Stack>
        <Typography variant="body2" color="text.secondary">
          Кадр {index} · {formatPosition(info ? index / info.fps : 0)}
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => run(() => resetFrame(fileId))}>Превью с сайта</Button>
        <Button onClick={onClose}>Отмена</Button>
        <Button variant="contained" disabled={!info} onClick={() => run(() => chooseFrame(fileId, index))}>
          Сохранить
        </Button>
      </DialogActions>
    </Dialog>
  );
}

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
              Второй файл уйдёт в корзину Windows, данные о просмотрах и перезаливах объединятся.
            </Typography>
          </RadioGroup>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Отмена</Button>
        <Button
          variant="contained"
          color="warning"
          disabled={!other}
          onClick={() =>
            other &&
            void mergeFiles(fileId, other.id, keep)
              .then(onDone)
              .catch((e: unknown) => setError(errorText(e)))
          }
        >
          Объединить
        </Button>
      </DialogActions>
    </Dialog>
  );
}
