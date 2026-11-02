import CloseIcon from '@mui/icons-material/Close';
import DeleteIcon from '@mui/icons-material/Delete';
import FavoriteIcon from '@mui/icons-material/Favorite';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import RepeatOneIcon from '@mui/icons-material/RepeatOne';
import StarIcon from '@mui/icons-material/Star';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import { pink } from '@mui/material/colors';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { type ReactNode, type PointerEvent as ReactPointerEvent, useCallback, useEffect, useState } from 'react';
import {
  addMoment,
  formatInterest,
  formatPosition,
  formatWatched,
  hasSympathy,
  likeVideo,
  loopPlayer,
  type Moment,
  type MomentsWarning,
  makeMainReupload,
  playFile,
  removeMoment,
  SympathySlider,
  showFile,
  trashFile,
  type VideoCard,
  type VideoDetail,
  videoCard,
  videoDetail,
  type WatchMap,
} from '@/entities/watch';
import { restoreTrashedMoment } from '@/shared/api';
import { browser } from '@/shared/browser';
import { displayPath, errorText, formatCount } from '@/shared/lib';
import { Thumbnail } from '@/shared/ui';
import { type Load, loaded, type SectionState, sectionState } from '../model/load';
import { invalidText } from '../model/moments';
import { clampPanelWidth } from '../model/panel';
import type { Playing } from '../model/playing';
import { type PlayerControl, StepButtons } from './controls';
import { FramePicker, MergeDialog } from './dialogs';
import { PlayerMap } from './PlayerMap';

/**
 * The expanded player (docs/extension/pages/player.md, section 3): a panel beside the page, which narrows and stays
 * usable; its left edge is dragged, «Свернуть» or Esc inside it turns it back into the mini player, the cross closes
 * it. The data is the card of the video and its scores; VLC is controlled, a video of a tab is only shown.
 */
export function PlayerPanel({
  playing,
  map,
  preview,
  control,
  width,
  onResize,
  onCollapse,
  onClose,
}: {
  playing: Playing;
  /** The watch map, kept fresh by the player while the video plays (section 3.1). */
  map: WatchMap | null | undefined;
  preview: string | null | undefined;
  control: PlayerControl;
  width: number;
  onResize: (width: number) => void;
  onCollapse: () => void;
  onClose: () => void;
}) {
  const [cardLoad, setCardLoad] = useState<Load<VideoCard>>('loading');
  const [detailLoad, setDetailLoad] = useState<Load<VideoDetail>>('loading');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [warnings, setWarnings] = useState<MomentsWarning[]>([]);
  const [dialog, setDialog] = useState<'frame' | 'merge' | null>(null);
  const { videoId } = playing;
  // A new video shows the placeholders; a reload after an action keeps what is shown until the answer.
  const [shownVideoId, setShownVideoId] = useState(videoId);
  if (shownVideoId !== videoId) {
    setShownVideoId(videoId);
    setCardLoad('loading');
    setDetailLoad('loading');
  }
  const reload = useCallback(() => {
    if (videoId === null) return;
    void videoCard(videoId)
      .then((data) => setCardLoad({ data }))
      .catch((e: unknown) => setCardLoad(failed(e)));
    void videoDetail(videoId)
      .then((data) => setDetailLoad({ data }))
      .catch((e: unknown) => setDetailLoad(failed(e)));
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
  const seek = (seconds: number) => control.canSeek && control.seek(seconds);
  const card = loaded(cardLoad);
  const detail = loaded(detailLoad);
  const moments = card?.moments ?? [];
  const fileId = card?.file_id ?? null;
  const length = card?.seconds ?? playing.length;

  return (
    <SidePanel width={width} onResize={onResize} onCollapse={onCollapse}>
      <Stack spacing={2}>
        <Stack direction="row" sx={{ alignItems: 'center' }}>
          <Typography variant="h6" sx={{ flex: 1, minWidth: 0 }} noWrap title={card?.title ?? playing.title}>
            {card?.title ?? playing.title}
          </Typography>
          <Tooltip title="Свернуть">
            <IconButton aria-label="Свернуть" onClick={onCollapse}>
              <KeyboardArrowDownIcon />
            </IconButton>
          </Tooltip>
          <Tooltip title="Закрыть">
            <IconButton aria-label="Закрыть" onClick={onClose}>
              <CloseIcon />
            </IconButton>
          </Tooltip>
        </Stack>
        {error && (
          <Alert severity="error" onClose={() => setError('')}>
            {error}
          </Alert>
        )}
        <Thumbnail url={preview} fluid />
        <PlayerMap
          map={map ?? null}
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
        {vlc && <QueueSection playing={playing} onStep={control.step} />}

        <Section title="Лучшие моменты" state={sectionState(cardLoad)}>
          {fileId === null ? (
            <NoData />
          ) : (
            <>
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
            </>
          )}
        </Section>

        <Section title="Статистика" state={sectionState(cardLoad, detailLoad)}>
          <Stats card={card} detail={detail} />
        </Section>

        <Section title="Перезаливы" state={sectionState(cardLoad)}>
          {!card || card.reuploads.length === 0 ? (
            <NoData />
          ) : (
            card.reuploads.map((reupload) => (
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
            ))
          )}
        </Section>

        <Section title="Действия" state={sectionState(cardLoad)}>
          <Actions
            key={videoId}
            playing={playing}
            fileId={fileId}
            sympathy={detail?.video.sympathy ?? null}
            onLoop={(on) => run(() => loopPlayer(on))}
            onShow={(id) => run(() => showFile(id))}
            onTrash={(id) =>
              window.confirm('Отправить файл в корзину Windows?') && run(() => trashFile(id), 'Файл в корзине Windows')
            }
            onLike={videoId === null ? null : (sympathy) => run(() => likeVideo(videoId, sympathy))}
            onDialog={setDialog}
          />
        </Section>

        <Section title="Похожие" state={sectionState(cardLoad)}>
          {!card || card.similar.length === 0 ? (
            <NoData />
          ) : (
            card.similar.map((similar) => (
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
            ))
          )}
        </Section>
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
    </SidePanel>
  );
}

/**
 * The column on the right: the page gets the same margin, so nothing is covered. The left edge is dragged within
 * 360 px and 70% of the window; Esc collapses only while the focus is inside, the page keeps its own Esc.
 */
function SidePanel({
  width,
  onResize,
  onCollapse,
  children,
}: {
  width: number;
  onResize: (width: number) => void;
  onCollapse: () => void;
  children: ReactNode;
}) {
  const [dragged, setDragged] = useState<number | null>(null);
  const shown = clampPanelWidth(dragged ?? width, window.innerWidth);
  useEffect(() => {
    document.body.style.marginRight = `${shown}px`;
    return () => {
      document.body.style.marginRight = '';
    };
  }, [shown]);
  const startDrag = (event: ReactPointerEvent) => {
    event.preventDefault();
    let last = shown;
    const onMove = (move: PointerEvent) => {
      last = clampPanelWidth(window.innerWidth - move.clientX, window.innerWidth);
      setDragged(last);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setDragged(null);
      onResize(last);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };
  return (
    <Paper
      square
      elevation={4}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        onCollapse();
      }}
      sx={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: shown, zIndex: 1100, outline: 'none' }}
    >
      <Box
        onPointerDown={startDrag}
        sx={{
          position: 'absolute',
          left: -3,
          top: 0,
          bottom: 0,
          width: 6,
          cursor: 'col-resize',
          zIndex: 1,
          '&:hover': { bgcolor: 'action.hover' },
        }}
      />
      <Box sx={{ height: '100%', overflowY: 'auto', p: 2 }}>{children}</Box>
    </Paper>
  );
}

const VIEWS = ['просмотр', 'просмотра', 'просмотров'] as const;
const LIKES = ['лайк', 'лайка', 'лайков'] as const;
const SIMILAR: Record<string, string> = { copy: 'Копия', part_of: 'Часть другого', shared_piece: 'Общий кусок' };

/** A section is always there: a blinking placeholder while its answers are awaited, «Не загрузилось» if they failed. */
function Section({ title, state, children }: { title: string; state: SectionState; children: ReactNode }) {
  return (
    <Box>
      <Divider sx={{ mb: 1 }} />
      <Typography variant="subtitle1" sx={{ mb: 0.5 }}>
        {title}
      </Typography>
      {state === 'loading' && (
        <>
          <Skeleton variant="text" />
          <Skeleton variant="text" width="60%" />
        </>
      )}
      {state === 'failed' && <Typography color="text.secondary">Не загрузилось</Typography>}
      {state === 'ready' && children}
    </Box>
  );
}

function NoData() {
  return <Typography color="text.secondary">Нет данных</Typography>;
}

/** The answer failed: the section says so, the error goes to the log. */
function failed(error: unknown): 'failed' {
  errorText(error);
  return 'failed';
}

/**
 * The actions in a row: «Повтор», «Показать в папке», «В корзину» and the heart, then the text buttons (section 3.5).
 * The slider is a row of its own above them: always while the sympathy is set, else by the heart; a new video starts
 * by its own sympathy, as the panel gives it a new key.
 */
function Actions({
  playing,
  fileId,
  sympathy,
  onLoop,
  onShow,
  onTrash,
  onLike,
  onDialog,
}: {
  playing: Playing;
  fileId: number | null;
  sympathy: number | null;
  onLoop: (on: boolean) => void;
  onShow: (fileId: number) => void;
  onTrash: (fileId: number) => void;
  onLike: ((sympathy: number) => void) | null;
  onDialog: (dialog: 'frame' | 'merge') => void;
}) {
  const [opened, setOpened] = useState(false);
  const isSet = hasSympathy(sympathy);
  const vlc = playing.source === 'vlc';
  return (
    <Stack spacing={1}>
      {onLike && (isSet || opened) && (
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
          <Typography variant="body2" sx={{ color: pink[600] }}>
            Симпатия
          </Typography>
          <SympathySlider label="Симпатия" value={sympathy} onChange={onLike} />
        </Stack>
      )}
      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1, alignItems: 'center' }}>
        {vlc && (
          <Tooltip title="Повтор">
            <IconButton
              aria-label="Повтор"
              aria-pressed={playing.loop}
              color={playing.loop ? 'primary' : 'default'}
              onClick={() => onLoop(!playing.loop)}
            >
              <RepeatOneIcon />
            </IconButton>
          </Tooltip>
        )}
        {fileId !== null && (
          <>
            <Tooltip title="Показать в папке">
              <IconButton aria-label="Показать в папке" onClick={() => onShow(fileId)}>
                <FolderOpenIcon />
              </IconButton>
            </Tooltip>
            <Tooltip title="В корзину">
              <IconButton
                aria-label="В корзину"
                onClick={() => onTrash(fileId)}
                sx={{
                  borderRadius: 1,
                  color: 'error.contrastText',
                  bgcolor: 'error.main',
                  '&:hover': { bgcolor: 'error.dark' },
                }}
              >
                <DeleteIcon />
              </IconButton>
            </Tooltip>
          </>
        )}
        {onLike && (
          <Tooltip title="Симпатия">
            <IconButton
              aria-label="Симпатия"
              aria-expanded={isSet || opened}
              onClick={() => !isSet && setOpened(!opened)}
              sx={{ color: pink[500] }}
            >
              {isSet ? <FavoriteIcon /> : <FavoriteBorderIcon />}
            </IconButton>
          </Tooltip>
        )}
        {fileId !== null && (
          <>
            <Button size="small" variant="outlined" onClick={() => onDialog('frame')}>
              Выбрать превью
            </Button>
            <Button size="small" variant="outlined" onClick={() => onDialog('merge')}>
              Отметить как перезалив и объединить
            </Button>
          </>
        )}
      </Stack>
    </Stack>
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

/** Where the play queue is from, if from a list, and the steps of VLC (sections 2 and 3.6). */
function QueueSection({ playing, onStep }: { playing: Playing; onStep: (direction: 'next' | 'previous') => void }) {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
        {playing.queue?.page}
      </Typography>
      <StepButtons playing={playing} onStep={onStep} />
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
