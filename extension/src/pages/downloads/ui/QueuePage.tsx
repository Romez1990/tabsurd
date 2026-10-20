import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useRef, useState } from 'react';
import {
  type DownloadAction,
  type DownloadGroup,
  type DownloadItem,
  decideDuplicate,
  downloadAction,
  type GroupAction,
  groupAction,
  messageAction,
  nextItem,
  pauseQueue,
  readMessage,
} from '@/entities/download';
import {
  type CounterKind,
  QueueCounters,
  QueueFilters,
  QueueFooter,
  QueueItem,
  QueueItems,
  type QueueMessage,
  QueuePanel,
  queueColor,
  queueRowSx,
  readyShare,
  remainingText,
  useQueueAddress,
  useQueueSlice,
  useScrollTarget,
} from '@/entities/queue';
import { useQueueWindow } from '@/shared/api';
import type { ListView } from '@/shared/config';
import { errorText } from '@/shared/lib';
import { COMPRESSED, videoView } from '../model/video-view';

type Run = (action: () => Promise<void>) => void;

/**
 * "Download queue" (docs/extension/pages/downloads.md, section 1; docs/extension/queues.md):
 * a window of the queue over the WebSocket while the tab is visible: a snapshot, then diffs; the videos of the window
 * come by filters, by groups.
 */
export function QueuePage() {
  const [address, setAddress] = useQueueAddress('downloads');
  const slice = useQueueSlice(address, setAddress);
  const { window, online, error } = useQueueWindow('downloads', {
    filters: address.filters,
    offset: slice.offset,
    limit: slice.limit,
  });
  const queue = window?.queue ?? null;
  const groups = window?.groups ?? [];
  const shown = groups.reduce((count, group) => count + group.items.length, 0);
  const [message, setMessage] = useState('');
  const { target, setTarget } = useScrollTarget(groups.flatMap((group) => group.items.map((d) => d.id)));
  const lastJump = useRef<Partial<Record<CounterKind, number>>>({});
  const { view, cardSize } = slice.prefs;

  const run: Run = (action) => void action().catch((e: unknown) => setMessage(errorText(e)));

  /** Counter click: the page with the next such video under the current filters, wrapping around; the filter does not change. */
  const jump = (kind: CounterKind) =>
    run(async () => {
      const found = await nextItem(kind, lastJump.current[kind] ?? null, address.filters);
      if (!found) return;
      lastJump.current[kind] = found.id;
      slice.show(found.index);
      setTarget(found.id);
    });

  return (
    <Stack spacing={1}>
      {queue && <QueueCounters counters={queue.counters} onJump={jump} />}
      {!online && <Alert severity="warning">Локальный сервис Tidy Reel не отвечает</Alert>}
      {error && <Alert severity="warning">{error}</Alert>}
      {message && (
        <Alert severity="error" onClose={() => setMessage('')}>
          {message}
        </Alert>
      )}
      {queue && (
        <QueuePanel
          pause={queue.pause}
          remaining={remainingText(queue.remaining, 'video')}
          onPause={(paused) => run(() => pauseQueue(paused))}
        />
      )}
      <QueueFilters value={address.filters} onChange={(filters) => setAddress({ filters, page: 1 })} />
      {window && groups.length === 0 && (
        <Typography color="text.secondary">
          {isDefaultFilter(address.filters)
            ? 'Очередь пуста. Скачать можно кнопкой на странице видео или во всплывающем окне.'
            : 'По этим фильтрам видео нет.'}
        </Typography>
      )}
      {groups.map((group) => (
        <GroupItem key={group.id} group={group} target={target} run={run} view={view} cardSize={cardSize} />
      ))}
      {queue && <QueueFooter slice={slice} total={queue.total} shown={shown} views />}
    </Stack>
  );
}

function isDefaultFilter(filters: readonly string[]): boolean {
  return filters.length === 1 && filters[0] === 'active';
}

interface GroupItemProps {
  group: DownloadGroup;
  target: number | null;
  run: Run;
  view: ListView;
  cardSize: number;
}

function GroupItem({ group, target, run, view, cardSize }: GroupItemProps) {
  const items = group.items;
  const live = group.remaining.count > 0 || group.remaining.counting;
  const act = (action: GroupAction) => run(() => groupAction(group.id, action));
  // A group of one video looks like a plain row (tidy-reel/docs/downloader.md, section 2.1).
  if (group.kind === 'video' && group.videos === 1 && items.length === 1) {
    const only = <VideoItem download={items[0]!} target={target === items[0]!.id} run={run} view={view} />;
    return view === 'grid' ? (
      <QueueItems view={view} cardSize={cardSize}>
        {only}
      </QueueItems>
    ) : (
      <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 1, px: 1.5 }}>{only}</Box>
    );
  }
  return (
    <Accordion disableGutters variant="outlined" defaultExpanded>
      {/* The bar of the group is the share of the finished videos (docs/extension/queues.md, section 7). */}
      <AccordionSummary sx={queueRowSx(queueColor(group.state), readyShare(group.finished, group.videos))}>
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flex: 1, minWidth: 0 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography noWrap>
              {group.title}
              {group.continued && ' (продолжение)'}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {remainingText(group.remaining, 'video')} · сделано {group.finished} из {group.videos}
            </Typography>
          </Box>
          <Stack direction="row" spacing={0.5} onClick={(e) => e.stopPropagation()} sx={{ alignItems: 'center' }}>
            <Tooltip title="Выше">
              <IconButton size="small" onClick={() => act('up')}>
                <ArrowUpward fontSize="small" />
              </IconButton>
            </Tooltip>
            <Tooltip title="Ниже">
              <IconButton size="small" onClick={() => act('down')}>
                <ArrowDownward fontSize="small" />
              </IconButton>
            </Tooltip>
            {live && (
              <Button size="small" onClick={() => act(group.paused ? 'resume' : 'pause')}>
                {group.paused ? 'Продолжить' : 'Пауза'}
              </Button>
            )}
            {live && (
              <Button size="small" color="warning" onClick={() => act('cancel')}>
                Отменить
              </Button>
            )}
            <Button size="small" color="inherit" onClick={() => act('delete')}>
              В корзину
            </Button>
          </Stack>
        </Stack>
      </AccordionSummary>
      <AccordionDetails>
        <QueueItems view={view} cardSize={cardSize}>
          {items.map((d) => (
            <VideoItem key={d.id} download={d} target={target === d.id} run={run} view={view} />
          ))}
        </QueueItems>
      </AccordionDetails>
    </Accordion>
  );
}

function VideoItem({
  download,
  target,
  run,
  view,
}: {
  download: DownloadItem;
  target: boolean;
  run: Run;
  view: ListView;
}) {
  const act = (action: DownloadAction) => run(() => downloadAction(download.id, action));
  return (
    <QueueItem
      item={videoView(download, () => act('open'))}
      view={view}
      target={target}
      onAction={act}
      onRead={(id) => run(() => readMessage(id))}
      decisions={
        download.state === 'original_waiting' ? (
          <>
            <Button size="small" onClick={() => act('original-open')}>
              Открыть оригинал
            </Button>
            <Button size="small" variant="contained" onClick={() => act('original-done')}>
              Готово
            </Button>
          </>
        ) : undefined
      }
      messageActions={(m) => <MessageActions message={m} download={download} run={run} />}
    />
  );
}

/** Buttons of a duplicate or part message (tidy-reel/docs/downloader.md, section 5.1). */
function MessageActions({ message, download, run }: { message: QueueMessage; download: DownloadItem; run: Run }) {
  const archive = (action: 'open' | 'show' | 'play') => run(() => messageAction(message.id, action));
  if (message.code === 'duplicate_found')
    return (
      <>
        <Button size="small" variant="contained" onClick={() => run(() => decideDuplicate(download.id, 'old'))}>
          Оставить старое
        </Button>
        <Tooltip title={COMPRESSED.has(download.state) ? '' : 'Доступно, когда новое сожмётся'}>
          <span>
            <Button
              size="small"
              disabled={!COMPRESSED.has(download.state)}
              onClick={() => run(() => decideDuplicate(download.id, 'new'))}
            >
              Оставить новое
            </Button>
          </span>
        </Tooltip>
        <Button size="small" onClick={() => run(() => decideDuplicate(download.id, 'both'))}>
          Оставить оба
        </Button>
        <Button size="small" onClick={() => archive('open')}>
          Открыть старое
        </Button>
        <Button
          size="small"
          disabled={!download.file_path}
          onClick={() => run(() => downloadAction(download.id, 'open'))}
        >
          Открыть новое
        </Button>
      </>
    );
  if (message.code === 'duplicate_deleted')
    return (
      <>
        <Button size="small" onClick={() => archive('open')}>
          Открыть
        </Button>
        <Button size="small" onClick={() => archive('show')}>
          Показать в папке
        </Button>
      </>
    );
  if (message.code === 'part_of' || message.code === 'shared_piece')
    return (
      <>
        <Button size="small" onClick={() => archive('play')}>
          Воспроизвести с этого места
        </Button>
        <Button size="small" onClick={() => archive('show')}>
          Показать в папке
        </Button>
        <Button size="small" onClick={() => archive('open')}>
          Открыть
        </Button>
      </>
    );
  return null;
}
