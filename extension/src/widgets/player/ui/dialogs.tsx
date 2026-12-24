import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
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
  type FrameVersion,
  findFilesByName,
  formatPosition,
  frameInfo,
  frameUrl,
  mergeFiles,
} from '@/entities/watch';
import { formatBytes } from '@/shared/db';
import { displayPath, errorText } from '@/shared/lib';
import { CheckRow, useCheckList } from '@/shared/ui';
import { previewIndex, previewSeconds } from '../model/preview-index';

/**
 * «Выбрать превью» (docs/extension/pages/player.md, section 3.5): a frame large, the previous and the next frame, a
 * slider over the whole video, the number of the frame and the time. «Сохранить» puts the frame into the file; when the
 * file has other versions, it first lists them with «Применить и к ним» ticks, all on (tidy-reel/docs/recompress.md,
 * section 2.13.1).
 */
export function FramePicker({
  fileId,
  onClose,
  onSaved,
}: {
  fileId: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [info, setInfo] = useState<{
    fps: number;
    count: number;
    versions: FrameVersion[];
  } | null>(null);
  const [applyTo, setApplyTo] = useState<ReadonlySet<number> | null>(null);
  const [index, setIndex] = useState(0);
  const [picture, setPicture] = useState<{ index: number; url: string } | null>(null);
  const [frameError, setFrameError] = useState('');
  const ready = picture?.index === index;

  const [error, setError] = useState('');
  useEffect(() => {
    void frameInfo(fileId)
      .then((found) => {
        setInfo({
          fps: found.fps,
          count: found.frame_count,
          versions: found.versions,
        });
        setIndex(found.seconds === null ? 0 : Math.round(found.seconds * found.fps));
      })
      .catch((e: unknown) => setError(errorText(e)));
  }, [fileId]);
  useEffect(() => {
    if (!info || ready) return;
    let current = true;
    setFrameError('');
    void frameUrl(fileId, index)
      .then(async (url) => {
        let adopted = false;
        try {
          if (!current) return;
          const image = new Image();
          image.src = url;
          await image.decode();
          if (current) {
            setPicture({ index, url });
            adopted = true;
          }
        } finally {
          if (!adopted) URL.revokeObjectURL(url);
        }
      })
      .catch((e: unknown) => {
        if (current) setFrameError(errorText(e));
      });
    return () => {
      current = false;
    };
  }, [fileId, index, info, ready]);
  useEffect(
    () => () => {
      if (picture) URL.revokeObjectURL(picture.url);
    },
    [picture],
  );
  const run = (action: () => Promise<void>) =>
    void action()
      .then(() => {
        onSaved();
        onClose();
      })
      .catch((e: unknown) => setError(errorText(e)));
  const last = Math.max(0, (info?.count ?? 1) - 1);
  const save = () => {
    if (!info || !ready) return;
    if (applyTo === null && info.versions.length > 0) {
      setApplyTo(new Set(info.versions.map((version) => version.id)));
      return;
    }
    run(() => chooseFrame(fileId, index, [...(applyTo ?? [])]));
  };
  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Выбрать превью</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error">{error}</Alert>}
        {!ready && frameError && <Alert severity="error">{frameError}</Alert>}
        {applyTo && info ? (
          <VersionTicks versions={info.versions} applyTo={applyTo} onChange={setApplyTo} />
        ) : (
          <FrameView
            loading={!ready && !frameError && (!!info || !error)}
            picture={picture?.url ?? null}
            index={index}
            last={last}
            fps={info?.fps ?? 0}
            setIndex={setIndex}
          />
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Отмена</Button>
        <Button variant="contained" disabled={!ready} onClick={save}>
          Сохранить
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function FrameView({
  loading,
  picture,
  index,
  last,
  fps,
  setIndex,
}: {
  loading: boolean;
  picture: string | null;
  index: number;
  last: number;
  fps: number;
  setIndex: (index: number) => void;
}) {
  const [draft, setDraft] = useState<{ field: 'frame' | 'time'; value: string } | null>(null);
  const positionField = (field: 'frame' | 'time') => {
    const isFrame = field === 'frame';
    const value =
      draft?.field === field ? draft.value : isFrame ? String(index) : formatPosition(previewSeconds(index, fps));
    const invalid = draft?.field === field && previewIndex(field, value, fps, last) === null;
    return (
      <TextField
        size="small"
        sx={{ width: isFrame ? 120 : 150, maxWidth: '100%' }}
        label={isFrame ? 'Кадр' : 'Время'}
        disabled={!fps}
        value={value}
        error={invalid}
        placeholder={isFrame ? undefined : 'ЧЧ:ММ:СС'}
        helperText={isFrame ? `От 0 до ${last}` : `До ${formatPosition(previewSeconds(last, fps))}`}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          const value = event.target.value;
          setDraft({ field, value });
          const next = previewIndex(field, value, fps, last);
          if (next !== null) setIndex(next);
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.stopPropagation();
            setDraft(null);
          }
        }}
      />
    );
  };
  return (
    <>
      <Box
        sx={{
          position: 'relative',
          bgcolor: 'common.black',
          aspectRatio: '16 / 9',
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        {loading && (
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              display: 'grid',
              placeItems: 'center',
              bgcolor: 'rgba(0,0,0,0.45)',
              opacity: 0,
              '@keyframes revealFrameLoader': { to: { opacity: 1 } },
              animation: 'revealFrameLoader 0s 200ms forwards',
            }}
          >
            <CircularProgress aria-label="Загрузка кадра" sx={{ color: 'common.white' }} />
          </Box>
        )}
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
      <Stack direction="row" useFlexGap spacing={2} sx={{ mt: 1, flexWrap: 'wrap' }}>
        {positionField('frame')}
        {positionField('time')}
      </Stack>
    </>
  );
}

/** The other versions of the file; the ticked ones take the frame at the same time too. */
function VersionTicks({
  versions,
  applyTo,
  onChange,
}: {
  versions: FrameVersion[];
  applyTo: ReadonlySet<number>;
  onChange: (applyTo: ReadonlySet<number>) => void;
}) {
  const list = useCheckList({ rows: versions.map((version) => version.id), checked: applyTo, onChange });
  return (
    <>
      <Typography>Применить и к ним:</Typography>
      {versions.map((version) => (
        <CheckRow key={version.id} row={version.id} list={list}>
          <Typography variant="body2" noWrap>
            {displayPath(version.path)}
          </Typography>
        </CheckRow>
      ))}
    </>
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
