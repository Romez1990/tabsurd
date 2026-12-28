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
import IconButton from '@mui/material/IconButton';
import Slider from '@mui/material/Slider';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { displayPath, errorText } from '@/shared/lib';
import { AsyncButton, CheckRow, useCheckList } from '@/shared/ui';
import { chooseFrame, type FrameVersion, frameInfo, frameUrl } from '../api/player';

import { chosenIndex, previewIndex, previewTime } from '../model/preview-index';

type Selection = {
  token: string;
  title: string;
  start: (fps: number, count: number, times?: number[] | null) => number;
  choose: (index: number) => void;
  render: (url: string, width: number, height: number) => ReactNode;
};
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
  selection,
}: {
  fileId: number;
  onClose: () => void;
  onSaved?: () => void;
  selection?: Selection;
}) {
  const [initialSelection] = useState(selection);
  const [info, setInfo] = useState<{
    times: number[] | null | undefined;
    fps: number;
    count: number;
    token: string | undefined;
    width: number;
    height: number;
    versions: FrameVersion[];
  } | null>(null);
  const [applyTo, setApplyTo] = useState<ReadonlySet<number> | null>(null);
  const [index, setIndex] = useState(0);
  const [picture, setPicture] = useState<{ index: number; url: string } | null>(null);
  const [frameError, setFrameError] = useState('');
  const ready = picture?.index === index;

  const [error, setError] = useState('');
  useEffect(() => {
    void frameInfo(fileId, initialSelection?.token)
      .then((found) => {
        setInfo({
          times: found.frame_times,
          fps: found.fps,
          count: found.frame_count,
          token: found.token ?? undefined,
          width: found.width ?? 0,
          height: found.height ?? 0,
          versions: found.versions,
        });
        setIndex(
          initialSelection
            ? initialSelection.start(found.fps, found.frame_count, found.frame_times)
            : Math.min(found.frame_count - 1, chosenIndex(found.seconds ?? 0, found.fps, found.frame_times)),
        );
      })
      .catch((e: unknown) => setError(errorText(e)));
  }, [fileId, initialSelection]);
  useEffect(() => {
    if (!info || ready) return;
    let current = true;
    setFrameError('');
    void frameUrl(fileId, index, info.token)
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
    action()
      .then(() => {
        onSaved?.();
        onClose();
      })
      .catch((e: unknown) => setError(errorText(e)));
  const last = Math.max(0, (info?.count ?? 1) - 1);
  const save = () => {
    if (!info || !ready) return;
    if (selection) {
      selection.choose(index);
      onClose();
      return;
    }
    if (applyTo === null && info.versions.length > 0) {
      setApplyTo(new Set(info.versions.map((version) => version.id)));
      return;
    }
    return run(() => chooseFrame(fileId, index, [...(applyTo ?? [])]));
  };
  return (
    <Dialog
      open
      onClose={onClose}
      maxWidth="md"
      fullWidth
      onKeyDown={(e) => {
        if (e.target instanceof HTMLInputElement || applyTo || !info) return;
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          setIndex((i) => Math.max(0, Math.min(last, i + (e.key === 'ArrowLeft' ? -1 : 1))));
        }
      }}
    >
      <DialogTitle>{selection?.title ?? 'Выбрать превью'}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error">{error}</Alert>}
        {!ready && frameError && <Alert severity="error">{frameError}</Alert>}
        {applyTo && info ? (
          <VersionTicks versions={info.versions} applyTo={applyTo} onChange={setApplyTo} />
        ) : (
          <FrameView
            loading={!ready && !frameError && (!!info || !error)}
            picture={picture?.url ?? null}
            custom={picture && info && selection ? selection.render(picture.url, info.width, info.height) : null}
            index={index}
            last={last}
            times={info?.times}
            fps={info?.fps ?? 0}
            setIndex={setIndex}
          />
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Отмена</Button>
        <AsyncButton variant="contained" disabled={!ready} onClick={save}>
          {selection ? 'Выбрать' : 'Сохранить'}
        </AsyncButton>
      </DialogActions>
    </Dialog>
  );
}

function FrameView({
  loading,
  picture,
  custom,
  index,
  last,
  times,
  fps,
  setIndex,
}: {
  loading: boolean;
  picture: string | null;
  custom: ReactNode;
  index: number;
  last: number;
  times: number[] | null | undefined;
  fps: number;
  setIndex: (index: number) => void;
}) {
  const [draft, setDraft] = useState<{ field: 'frame' | 'time'; value: string } | null>(null);
  const positionField = (field: 'frame' | 'time') => {
    const isFrame = field === 'frame';
    const value = draft?.field === field ? draft.value : isFrame ? String(index) : previewTime(index, fps, times);
    const invalid = draft?.field === field && previewIndex(field, value, fps, last, times) === null;
    return (
      <TextField
        size="small"
        sx={{ width: isFrame ? 120 : 150, maxWidth: '100%' }}
        label={isFrame ? 'Кадр' : 'Время'}
        disabled={!fps}
        value={value}
        error={invalid}
        placeholder={isFrame ? undefined : 'ЧЧ:ММ:СС'}
        helperText={isFrame ? `От 0 до ${last}` : `До ${previewTime(last, fps, times)}`}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          const value = event.target.value;
          setDraft({ field, value });
          const next = previewIndex(field, value, fps, last, times);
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
          overflow: 'auto',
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
        {custom ?? (picture && <img src={picture} alt="" style={{ maxWidth: '100%', maxHeight: '100%' }} />)}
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
