import CloseIcon from '@mui/icons-material/Close';
import StarIcon from '@mui/icons-material/Star';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Drawer from '@mui/material/Drawer';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import {
  addMoment,
  formatInterest,
  formatPosition,
  formatWatched,
  likeVideo,
  loopPlayer,
  type Moment,
  type MomentsWarning,
  makeMainReupload,
  playFile,
  removeMoment,
  SympathyControl,
  seekPlayer,
  showFile,
  stepPlayer,
  trashFile,
  type VideoCard,
  type VideoDetail,
  videoCard,
  videoDetail,
  type WatchMap,
  watchMap,
} from '@/entities/watch';
import { openPageAt } from '@/features/watch-tracking';
import { restoreTrashedMoment } from '@/shared/api';
import { browser } from '@/shared/browser';
import { displayPath, errorText, formatCount } from '@/shared/lib';
import { invalidText } from '../model/moments';
import type { Playing } from '../model/playing';
import { FramePicker, MergeDialog } from './dialogs';
import { PlayerMap } from './PlayerMap';

/**
 * The expanded player (docs/extension/pages/player.md, section 3): half of the screen on the right, closed by the
 * cross or Esc. The data is the card of the video and its scores; VLC is controlled, a video of a tab is only shown.
 */
export function PlayerPanel({ playing, onClose }: { playing: Playing; onClose: () => void }) {
  const [card, setCard] = useState<VideoCard | null>(null);
  const [detail, setDetail] = useState<VideoDetail | null>(null);
  const [map, setMap] = useState<WatchMap | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [warnings, setWarnings] = useState<MomentsWarning[]>([]);
  const [dialog, setDialog] = useState<'frame' | 'merge' | null>(null);
  const { videoId } = playing;
  const reload = useCallback(() => {
    if (videoId === null) return;
    const report = (e: unknown) => setError(errorText(e));
    void videoCard(videoId).then(setCard).catch(report);
    void videoDetail(videoId).then(setDetail).catch(report);
    void watchMap(videoId)
      .then(setMap)
      .catch(() => setMap(null));
  }, [videoId]);
  useEffect(reload, [reload]);

  const vlc = playing.source === 'vlc';
  const run = (action: () => Promise<unknown>, done?: string) =>
    void action()
      .then(() => {
        if (done) setNotice({ text: done });
        reload();
      })
      .catch((e: unknown) => setError(errorText(e)));
  const seek = (seconds: number) =>
    vlc
      ? run(() => seekPlayer(seconds))
      : playing.url && void openPageAt(playing.url, seconds).catch((e: unknown) => setError(errorText(e)));
  const moments = (card?.moments ?? []) as Moment[];
  const fileId = card?.file_id ?? null;
  const length = card?.seconds ?? playing.length;

  return (
    <Drawer anchor="right" open onClose={onClose} slotProps={{ paper: { sx: { width: '50vw', p: 2 } } }}>
      <Stack spacing={2}>
        <Stack direction="row" sx={{ alignItems: 'center' }}>
          <Typography variant="h6" sx={{ flex: 1, minWidth: 0 }} noWrap title={card?.title ?? playing.title}>
            {card?.title ?? playing.title}
          </Typography>
          <IconButton aria-label="Закрыть" onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </Stack>
        {error && (
          <Alert severity="error" onClose={() => setError('')}>
            {error}
          </Alert>
        )}
        <PlayerMap
          map={map}
          length={length}
          position={playing.position}
          moments={moments}
          songs={card?.songs ?? []}
          hovered={hovered}
          onHover={setHovered}
          onSeek={seek}
        />
        <Typography variant="body2" color="text.secondary">
          {formatPosition(playing.position)} / {formatPosition(length)}
        </Typography>
        {vlc && playing.queue && <QueueSection queue={playing.queue} onStep={(d) => run(() => stepPlayer(d))} />}

        {fileId !== null && (
          <Section title="Лучшие моменты">
            {moments.length === 0 && <Typography color="text.secondary">Моментов нет</Typography>}
            {moments.map((moment) => (
              <MomentLine
                key={moment.seconds}
                moment={moment}
                lit={hovered === moment.seconds}
                onHover={setHovered}
                onSeek={() => seek(moment.seconds)}
                onRemove={() => {
                  if (!window.confirm(`Удалить момент ${moment.label}?`)) return;
                  void removeMoment(fileId, moment.seconds)
                    .then((change) => {
                      reload();
                      setWarnings(change.warnings);
                      const trashId = change.trash_id;
                      setNotice({
                        text: `Момент ${moment.label} в корзине`,
                        ...(trashId == null
                          ? {}
                          : { undo: () => run(() => restoreTrashedMoment(trashId).then(setWarnings)) }),
                      });
                    })
                    .catch((e: unknown) => setError(errorText(e)));
                }}
              />
            ))}
            {vlc && (
              <Box>
                <Button
                  size="small"
                  onClick={() =>
                    void addMoment(fileId, playing.position)
                      .then((change) => {
                        reload();
                        setWarnings(change.warnings);
                        // Closer than 2 s to a recorded one: nothing is added, the one there is lit.
                        if (change.existing != null) setHovered(change.existing);
                      })
                      .catch((e: unknown) => setError(errorText(e)))
                  }
                >
                  Добавить текущий момент
                </Button>
              </Box>
            )}
            <MomentWarnings warnings={warnings} onClose={() => setWarnings([])} />
          </Section>
        )}

        <Section title="Статистика">
          <Stats card={card} detail={detail} />
        </Section>

        {card && card.reuploads.length > 0 && (
          <Section title="Перезаливы">
            {card.reuploads.map((reupload) => (
              <Stack
                key={`${reupload.site}:${reupload.video_id}`}
                direction="row"
                spacing={1}
                sx={{ alignItems: 'center' }}
              >
                {reupload.main && (
                  <Tooltip title="Главный">
                    <StarIcon fontSize="small" color="warning" />
                  </Tooltip>
                )}
                <Typography
                  variant="body2"
                  sx={{ flex: 1, cursor: 'pointer' }}
                  onClick={() => void browser.tabs.create({ url: reupload.url })}
                >
                  {[
                    reupload.site,
                    reupload.channel,
                    reupload.published_at,
                    reupload.view_count == null ? null : formatCount(reupload.view_count, VIEWS),
                    reupload.like_count == null ? null : formatCount(reupload.like_count, LIKES),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Typography>
                {!reupload.main && fileId !== null && (
                  <Button
                    size="small"
                    onClick={() => run(() => makeMainReupload(fileId, reupload.site, reupload.video_id))}
                  >
                    Сделать главным
                  </Button>
                )}
              </Stack>
            ))}
          </Section>
        )}

        <Section title="Действия">
          {videoId !== null && (
            <SympathyControl
              label="Симпатия"
              value={detail?.video.sympathy ?? null}
              onChange={(sympathy) => run(() => likeVideo(videoId, sympathy))}
            />
          )}
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1, mt: 1 }}>
            {fileId !== null && (
              <>
                <Button size="small" variant="outlined" onClick={() => run(() => showFile(fileId))}>
                  Показать в папке
                </Button>
                <Button size="small" variant="outlined" onClick={() => setDialog('frame')}>
                  Выбрать превью
                </Button>
                <Button size="small" variant="outlined" onClick={() => setDialog('merge')}>
                  Отметить как перезалив и объединить
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  color="error"
                  onClick={() =>
                    window.confirm('Отправить файл в корзину Windows?') &&
                    run(() => trashFile(fileId), 'Файл в корзине Windows')
                  }
                >
                  В корзину
                </Button>
              </>
            )}
            {vlc && (
              <FormControlLabel
                control={<Switch checked={playing.loop} onChange={(_, on) => run(() => loopPlayer(on))} />}
                label="Повтор"
              />
            )}
          </Stack>
        </Section>

        {card && card.similar.length > 0 && (
          <Section title="Похожие">
            {card.similar.map((similar) => (
              <Stack key={`${similar.kind}:${similar.path}`} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }} noWrap title={displayPath(similar.path)}>
                  {SIMILAR[similar.kind] ?? similar.kind}: {similar.title}
                </Typography>
                {similar.file_id !== null && (
                  <>
                    <Button size="small" onClick={() => run(() => playFile(similar.file_id as number))}>
                      Открыть
                    </Button>
                    <Button size="small" onClick={() => run(() => showFile(similar.file_id as number))}>
                      Показать в папке
                    </Button>
                  </>
                )}
              </Stack>
            ))}
          </Section>
        )}
      </Stack>
      {dialog === 'frame' && fileId !== null && <FramePicker fileId={fileId} onClose={() => setDialog(null)} />}
      {dialog === 'merge' && fileId !== null && (
        <MergeDialog
          fileId={fileId}
          path={card?.title ?? ''}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            setNotice({ text: 'Видео объединены' });
            reload();
          }}
        />
      )}
      <Snackbar
        open={Boolean(notice)}
        autoHideDuration={8000}
        onClose={() => setNotice(null)}
        message={notice?.text}
        action={
          notice?.undo && (
            <Button
              size="small"
              onClick={() => {
                notice.undo?.();
                setNotice(null);
              }}
            >
              Отменить
            </Button>
          )
        }
      />
    </Drawer>
  );
}

const VIEWS = ['просмотр', 'просмотра', 'просмотров'] as const;
const LIKES = ['лайк', 'лайка', 'лайков'] as const;
const SIMILAR: Record<string, string> = { copy: 'Копия', part_of: 'Часть другого', shared_piece: 'Общий кусок' };

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box>
      <Divider sx={{ mb: 1 }} />
      <Typography variant="subtitle1" sx={{ mb: 0.5 }}>
        {title}
      </Typography>
      {children}
    </Box>
  );
}

/** One moment by time; an invalid one is red with what is wrong and «Удалить»; the cross shows on hover. */
function MomentLine({
  moment,
  lit,
  onHover,
  onSeek,
  onRemove,
}: {
  moment: Moment;
  lit: boolean;
  onHover: (seconds: number | null) => void;
  onSeek: () => void;
  onRemove: () => void;
}) {
  const wrong = invalidText(moment.invalid);
  return (
    <Stack
      direction="row"
      spacing={1}
      onMouseEnter={() => onHover(moment.seconds)}
      onMouseLeave={() => onHover(null)}
      sx={{
        alignItems: 'center',
        px: 0.5,
        borderRadius: 0.5,
        bgcolor: lit ? 'action.selected' : undefined,
        '&:hover .moment-remove': { visibility: 'visible' },
      }}
    >
      <Tooltip title={wrong ?? ''}>
        <Typography
          variant="body2"
          color={wrong ? 'error' : 'text.primary'}
          onClick={wrong ? undefined : onSeek}
          sx={{ cursor: wrong ? 'default' : 'pointer', flex: 1 }}
        >
          {moment.label}
          {wrong ? ` — ${wrong}` : ''}
        </Typography>
      </Tooltip>
      {wrong ? (
        <Button size="small" color="error" onClick={onRemove}>
          Удалить
        </Button>
      ) : (
        <IconButton
          size="small"
          aria-label="Удалить"
          className="moment-remove"
          sx={{ visibility: 'hidden' }}
          onClick={onRemove}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      )}
    </Stack>
  );
}

/** Interest, views for all time, played, the last view, dates and the numbers of the sites (section 3.3). */
function Stats({ card, detail }: { card: VideoCard | null; detail: VideoDetail | null }) {
  const score = detail?.video.score;
  const lines = [
    score ? `Интерес ${formatInterest(score.interest)}` : null,
    score ? `Просмотров ${score.opens}, проиграно ${formatWatched(score.played_seconds)}` : null,
    detail ? `Последний просмотр ${new Date(detail.video.last_viewed).toLocaleString('ru')}` : null,
    card?.downloaded_at ? `Скачано ${card.downloaded_at}` : null,
    card?.published_at ? `Опубликовано ${card.published_at}` : null,
    [
      card?.view_count == null ? null : formatCount(card.view_count, VIEWS),
      card?.like_count == null ? null : formatCount(card.like_count, LIKES),
      card?.popularity == null ? null : `популярность ${card.popularity}`,
    ]
      .filter(Boolean)
      .join(' · ') || null,
  ].filter(Boolean);
  if (lines.length === 0) return <Typography color="text.secondary">Нет данных</Typography>;
  return (
    <>
      {lines.map((line) => (
        <Typography key={line} variant="body2">
          {line}
        </Typography>
      ))}
    </>
  );
}

/** Where the play queue is from and its steps (section 3.6). */
function QueueSection({
  queue,
  onStep,
}: {
  queue: NonNullable<Playing['queue']>;
  onStep: (direction: 'next' | 'previous') => void;
}) {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
        {queue.page}
      </Typography>
      {queue.has_previous && (
        <Button size="small" onClick={() => onStep('previous')}>
          Назад
        </Button>
      )}
      {queue.has_next && (
        <Button size="small" onClick={() => onStep('next')}>
          Дальше
        </Button>
      )}
    </Stack>
  );
}

/** Why the censored versions did not change with this file (docs/extension/pages/player.md, section 3.2). */
function MomentWarnings({ warnings, onClose }: { warnings: MomentsWarning[]; onClose: () => void }) {
  if (warnings.length === 0) return null;
  return (
    <Alert severity="warning" onClose={onClose}>
      {warnings.map((warning) => (
        <Box key={`${warning.code}:${warning.versions[0]?.path}`}>
          <Typography variant="body2">
            {warning.code === 'moments_differ'
              ? 'Метки в версиях не совпадают, изменён только этот файл'
              : 'Не удалось переименовать версию: имя занято'}
          </Typography>
          {warning.versions.map((version) => (
            <Typography key={version.path} variant="body2" color="text.secondary">
              {displayPath(version.path)}
              {warning.code === 'moments_differ' &&
                ` — ${version.moments.map((moment) => moment.label).join(', ') || 'без меток'}`}
            </Typography>
          ))}
        </Box>
      ))}
    </Alert>
  );
}
