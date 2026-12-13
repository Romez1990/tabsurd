import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { type ReactNode, useRef, useState } from 'react';
import {
  type DownloadAction,
  type DownloadGroup,
  type DownloadJob,
  decideDuplicate,
  decideRedownloadMismatch,
  downloadAction,
  type GroupAction,
  groupAction,
  messageAction,
  moveGroup,
  moveItem,
  nextItem,
  pauseQueue,
  readMessage,
} from '@/entities/download';
import {
  CopyDecisionActions,
  type CounterKind,
  dropMoves,
  MOVE_HINT,
  QueueCounters,
  QueueFilters,
  QueueFooter,
  QueueGroupMenu,
  QueueItem,
  QueueItems,
  type QueueMessage,
  type QueueMove,
  type QueueMoving,
  QueuePanel,
  QueuePriorityBadge,
  QueueTrashButton,
  queueColor,
  queueRowSx,
  readyShare,
  remainingText,
  sendMoves,
  useQueueAddress,
  useQueueSlice,
  useScrollTarget,
} from '@/entities/queue';
import { restoreTrashedGroup, setQueueGroupPriority, trashQueueJob, useQueueWindow } from '@/shared/api';
import type { ListView } from '@/shared/config';
import { errorText, type Hotkey } from '@/shared/lib';
import { DragHandle, SortableItem, SortableList } from '@/shared/sortable';
import {
  ServiceDown,
  selectionHotkeys,
  useBrowserTabTitle,
  usePageHotkeys,
  useRowSelection,
  useUndo,
} from '@/shared/ui';
import { RedownloadForm } from '@/widgets/redownload-form';
import { duplicateLine } from '../model/duplicate';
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
  const { window, online, error, hold } = useQueueWindow('downloads', {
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

  const { offerUndo, undoNotice } = useUndo((e) => setMessage(errorText(e)));
  const run: Run = (action) => void action().catch((e: unknown) => setMessage(errorText(e)));
  const moving: QueueMoving = { canMove: address.filters.length === 0, hold, run };
  const groupIds = groups.map((group) => group.id);
  // The window stops before the oldest videos: the list on screen ends midway (docs/extension/queues.md, section 9).
  const endsMidway = slice.offset + shown < (queue?.total ?? 0);

  /** Deleting asks nothing: the group goes to the trash and the notice offers to take it back (docs/extension/pages/trash.md). */
  const trashGroup = (group: DownloadGroup) =>
    run(async () => {
      await groupAction(group.id, 'delete');
      offerUndo(`«${group.title}» в корзине`, () => restoreTrashedGroup('downloads', group.id));
    });

  // The videos on screen are one list for the keys; `P`, `R` and `Del` act on the chosen one (docs/extension/hotkeys.md).
  const places = groups.flatMap((group) => group.items.map((item) => ({ group, item })));
  const { selected, move } = useRowSelection(places.map(({ item }) => `queue-${item.id}`));
  const chosen = places.find(({ item }) => `queue-${item.id}` === selected);
  const chosenId = chosen?.item.id ?? null;
  const hotkeys: Hotkey[] = [
    ...selectionHotkeys(move),
    {
      keys: ['KeyP'],
      shown: 'P',
      label: 'пауза или продолжить',
      run: () => {
        const view = chosen && videoView(chosen.item, () => undefined);
        if (view?.isPaused || view?.isLive)
          run(() => downloadAction(chosen!.item.id, view.isPaused ? 'resume' : 'pause'));
      },
    },
    {
      keys: ['KeyR'],
      shown: 'R',
      label: 'повторить ошибку',
      run: () => {
        if (chosen && videoView(chosen.item, () => undefined).canRetry)
          run(() => downloadAction(chosen.item.id, 'retry'));
      },
    },
    {
      keys: ['Delete'],
      shown: 'Del',
      label: 'убрать группу в корзину',
      run: () => chosen?.group.state === 'cancelled' && trashGroup(chosen.group),
    },
    { keys: ['ArrowLeft'], shown: '← →', label: 'страницы', run: () => slice.turnPage(-1, queue?.total ?? 0) },
    {
      keys: ['ArrowRight'],
      shown: '→',
      label: 'вперёд',
      secondary: true,
      run: () => slice.turnPage(1, queue?.total ?? 0),
    },
  ];
  const { hint, help } = usePageHotkeys(hotkeys);

  /** Counter click: the page with the next such video under the current filters, wrapping around; the filter does not change. */
  const [redownload, setRedownload] = useState(false);
  useBrowserTabTitle({ detail: redownload ? 'Перескачивание' : 'Очередь' });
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
      {error && <Alert severity="warning">{error}</Alert>}
      {message && (
        <Alert severity="error" onClose={() => setMessage('')}>
          {message}
        </Alert>
      )}
      {/* While the service is down the last snapshot stays, dimmed (docs/extension/queues.md, section 6). */}
      <ServiceDown online={online}>
        <Stack spacing={1}>
          {/* Redownload of a folder: its form over the queue (docs/extension/pages/downloads.md, section 3). */}
          <Box>
            <Button
              size="small"
              variant={redownload ? 'contained' : 'outlined'}
              onClick={() => setRedownload((on) => !on)}
            >
              Перескачать папку…
            </Button>
          </Box>
          {redownload && <RedownloadForm onDone={() => setRedownload(false)} />}
          {queue && <QueueCounters counters={queue.counters} onJump={jump} />}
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
              {address.filters.length === 0
                ? 'Очередь пуста. Скачать можно кнопкой на странице видео или в popup расширения.'
                : 'По этим фильтрам видео нет.'}
            </Typography>
          )}
          <SortableList
            ids={groupIds}
            disabled={!moving.canMove}
            onDragging={hold}
            onMove={(drop) => run(() => sendMoves(moveGroup, dropMoves(drop, groupIds, endsMidway)))}
          >
            <Stack spacing={1}>
              {groups.map((group, index) => (
                <SortableItem key={group.id} id={group.id}>
                  {(handle) => (
                    <GroupItem
                      group={group}
                      endsMidway={endsMidway && index === groups.length - 1}
                      target={target}
                      moving={moving}
                      handle={<DragHandle handle={handle} hint={moving.canMove ? undefined : MOVE_HINT} />}
                      view={view}
                      cardSize={cardSize}
                      selected={chosenId}
                      onTrash={() => trashGroup(group)}
                    />
                  )}
                </SortableItem>
              ))}
            </Stack>
          </SortableList>
          {queue && <QueueFooter slice={slice} total={queue.total} shown={shown} views />}
        </Stack>
      </ServiceDown>
      {hint}
      {undoNotice}
      {help}
    </Stack>
  );
}

interface GroupItemProps {
  group: DownloadGroup;
  target: number | null;
  moving: QueueMoving;
  handle: ReactNode;
  view: ListView;
  cardSize: number;
  /** The item the keys act on. */
  selected: number | null;
  onTrash: () => void;
  /** More videos of the group come after the window. */
  endsMidway: boolean;
}

function GroupItem({ group, target, moving, handle, view, cardSize, selected, onTrash, endsMidway }: GroupItemProps) {
  const { run, canMove, hold } = moving;
  const items = group.items;
  const itemIds = items.map((d) => d.id);
  const live = group.remaining.count > 0 || group.remaining.counting;
  const act = (action: GroupAction) => run(() => groupAction(group.id, action));
  const groupMove: QueueMove = {
    ...(group.state === 'cancelled' ? { trash: onTrash } : {}),
    disabled: !canMove,
    priority: {
      value: group.priority,
      change: (priority) => run(() => setQueueGroupPriority('downloads', group.id, priority)),
    },
    toStart: () => run(() => sendMoves(moveGroup, [[group.id, null]])),
    toEnd: () => run(() => sendMoves(moveGroup, [[group.id, 'end']])),
  };
  const itemMove = ({ id, state }: DownloadJob): QueueMove => ({
    ...(state === 'cancelled' ? { trash: () => run(() => trashQueueJob('downloads', id)) } : {}),
    disabled: !canMove,
    toStart: () => run(() => sendMoves(moveItem, [[id, null]])),
    toEnd: () => run(() => sendMoves(moveItem, [[id, 'end']])),
  });
  // A group of one video looks like a plain row (tidy-reel/docs/downloader.md, section 2.1): it moves as the group.
  if (group.videos === 1 && items.length === 1) {
    const only = (
      <VideoItem
        download={items[0]!}
        target={target === items[0]!.id}
        selected={selected === items[0]!.id}
        run={run}
        view={view}
        handle={
          <>
            {handle}
            <QueuePriorityBadge value={group.priority} />
          </>
        }
        move={
          live
            ? {
                ...groupMove,
                groupPause: { paused: group.paused, toggle: () => act(group.paused ? 'resume' : 'pause') },
              }
            : groupMove
        }
      />
    );
    return view === 'grid' ? (
      <QueueItems view={view} cardSize={cardSize}>
        {only}
      </QueueItems>
    ) : (
      <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 1, px: 1.5 }}>{only}</Box>
    );
  }
  return (
    <QueueGroupMenu move={groupMove}>
      <Accordion disableGutters variant="outlined" defaultExpanded>
        {/* The bar of the group is the share of the finished videos (docs/extension/queues.md, section 7). */}
        <AccordionSummary
          component="div"
          sx={queueRowSx(queueColor(group.state), readyShare(group.finished, group.videos))}
        >
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flex: 1, minWidth: 0 }}>
            {handle}
            <QueuePriorityBadge value={group.priority} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography noWrap component="div">
                {/* The videos of a redownload replace archive files (docs/extension/pages/downloads.md, section 3). */}
                {group.kind === 'redownload' && <Chip size="small" label="Перескачивание" sx={{ mr: 1 }} />}
                {group.title}
                {group.continued && ' (продолжение)'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {remainingText(group.remaining, 'video')} · сделано {group.finished} из {group.videos}
              </Typography>
            </Box>
            <Stack direction="row" spacing={0.5} onClick={(e) => e.stopPropagation()} sx={{ alignItems: 'center' }}>
              {live && (
                <Button size="small" onClick={() => act(group.paused ? 'resume' : 'pause')}>
                  {group.paused ? 'Продолжить' : 'Пауза'}
                </Button>
              )}
              {group.cancel_action && (
                <Button size="small" color="warning" onClick={() => act('cancel')}>
                  {group.cancel_action === 'delete' ? 'Отменить и удалить' : 'Отменить'}
                </Button>
              )}
              {groupMove.trash && <QueueTrashButton onTrash={groupMove.trash} />}
            </Stack>
          </Stack>
        </AccordionSummary>
        <AccordionDetails>
          <SortableList
            ids={itemIds}
            layout={view === 'grid' ? 'grid' : 'list'}
            disabled={!canMove}
            onDragging={hold}
            onMove={(drop) => run(() => sendMoves(moveItem, dropMoves(drop, itemIds, endsMidway)))}
          >
            <QueueItems view={view} cardSize={cardSize}>
              {items.map((d) => (
                <SortableItem key={d.id} id={d.id}>
                  {(itemHandle) => (
                    <VideoItem
                      download={d}
                      target={target === d.id}
                      selected={selected === d.id}
                      run={run}
                      view={view}
                      handle={<DragHandle handle={itemHandle} hint={canMove ? undefined : MOVE_HINT} />}
                      move={itemMove(d)}
                    />
                  )}
                </SortableItem>
              ))}
            </QueueItems>
          </SortableList>
        </AccordionDetails>
      </Accordion>
    </QueueGroupMenu>
  );
}

function VideoItem({
  download,
  target,
  selected,
  run,
  view,
  handle,
  move,
}: {
  download: DownloadJob;
  target: boolean;
  selected: boolean;
  run: Run;
  view: ListView;
  handle: ReactNode;
  move: QueueMove;
}) {
  const act = (action: DownloadAction) => run(() => downloadAction(download.id, action));
  return (
    <QueueItem
      item={videoView(download, () => act('play'))}
      view={view}
      target={target}
      selected={selected}
      keys={{ pause: 'P', retry: 'R' }}
      handle={handle}
      move={move}
      onAction={act}
      onRead={(id) => run(() => readMessage(id))}
      /* A click on the row opens the compressed copy, the folder icon shows the original: only «Готово» is
         a button of its own (docs/extension/pages/downloads.md, section 1). */
      decisions={
        download.state === 'decision_waiting' &&
        download.messages.some((message) => message.code === 'queue_files_missing' && !message.done) ? (
          <Button size="small" onClick={() => act('original-done')}>
            Проверить файлы
          </Button>
        ) : download.state === 'original_waiting' ? (
          <Button size="small" variant="contained" onClick={() => act('original-done')}>
            Готово
          </Button>
        ) : undefined
      }
      messageActions={(m) => <MessageActions message={m} download={download} run={run} />}
    />
  );
}

/** Buttons of a duplicate or part message (tidy-reel/docs/downloader.md, section 5.1). */
function MessageActions({ message, download, run }: { message: QueueMessage; download: DownloadJob; run: Run }) {
  const archive = (action: 'play' | 'show', startSeconds: number | null = null) =>
    run(() => messageAction(message.id, action, startSeconds));
  if (message.code === 'compressed_copy_occupied') {
    return <CopyDecisionActions queue="downloads" id={download.id} message={message} run={run} />;
  }
  const data = message.data;
  if (message.code === 'duplicate_found') {
    // The better copy by quality is highlighted, nothing is applied by itself (downloads.md, section 1).
    const duplicate = data && 'path' in data ? data : null;
    const better = duplicate?.better;
    return (
      <>
        {duplicate && (
          <Typography
            variant="body2"
            color="text.secondary"
            noWrap
            title={duplicateLine(duplicate)}
            sx={{ minWidth: 0 }}
          >
            {duplicateLine(duplicate)}
          </Typography>
        )}
        <Button
          size="small"
          variant={better === 'new' ? 'outlined' : 'contained'}
          color={better === 'old' ? 'success' : 'primary'}
          onClick={() => run(() => decideDuplicate(download.id, 'old'))}
        >
          Оставить старое
        </Button>
        <Tooltip title={COMPRESSED.has(download.state) ? '' : 'Доступно, когда новое сожмётся'}>
          <span>
            <Button
              size="small"
              variant={better === 'new' ? 'contained' : 'text'}
              color={better === 'new' ? 'success' : 'primary'}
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
        <Button size="small" onClick={() => archive('play')}>
          Открыть старое
        </Button>
        <Button
          size="small"
          disabled={!download.file_path}
          onClick={() => run(() => downloadAction(download.id, 'play'))}
        >
          Открыть новое
        </Button>
      </>
    );
  }
  if (message.code === 'redownload_params_mismatch' && download.state === 'decision_waiting') {
    // The comment and the base of the archive file disagree: the user decides (tidy-reel/docs/downloader.md, section 10).
    return (
      <>
        <Button size="small" variant="contained" onClick={() => run(() => decideRedownloadMismatch(download.id, true))}>
          Сжать
        </Button>
        <Button size="small" onClick={() => run(() => decideRedownloadMismatch(download.id, false))}>
          Оставить как есть
        </Button>
      </>
    );
  }
  if (message.code === 'part_of' || message.code === 'shared_piece') {
    // The second of the match comes in the data, not parsed from the detail (tidy-reel/docs/codes.md, section 6).
    const startSeconds = data && 'start_seconds' in data ? data.start_seconds : null;
    return (
      <>
        <Button size="small" disabled={startSeconds === null} onClick={() => archive('play', startSeconds)}>
          Воспроизвести с этого места
        </Button>
        <Button size="small" onClick={() => archive('show')}>
          Показать в папке
        </Button>
        <Button size="small" onClick={() => archive('play')}>
          Открыть
        </Button>
      </>
    );
  }
  return null;
}
