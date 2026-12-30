import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { type ReactNode, useMemo, useRef, useState } from 'react';
import {
  type DownloadAction,
  type DownloadGroup,
  type DownloadJob,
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
  PauseButton,
  Queue,
  QueueCounters,
  QueueFilters,
  QueueFooter,
  QueueGrip,
  QueueGroupMenu,
  QueueItem,
  QueueItems,
  type QueueMessage,
  type QueueMove,
  type QueueMoving,
  QueuePanel,
  QueuePriorityBadge,
  QueueSearch,
  QueueTrashButton,
  queueColor,
  queueRowSx,
  queueView,
  readyShare,
  remainingText,
  runOnce,
  sendMoves,
  useQueueAddress,
  useQueueSlice,
  useScrollTarget,
} from '@/entities/queue';
import { QueueTiming, restoreTrashedGroup, setQueueGroupPriority, trashQueueJob, useQueueWindow } from '@/shared/api';
import type { ListView } from '@/shared/config';
import { errorText, type Hotkey, playbackMenu } from '@/shared/lib';
import { SortableItem, SortableList } from '@/shared/sortable';
import {
  AsyncButton,
  ServiceDown,
  selectionHotkeys,
  useBrowserTabTitle,
  usePageHotkeys,
  useRowSelection,
  useUndo,
} from '@/shared/ui';
import { QueueDuplicates, QueueRecovery } from '@/widgets/duplicate-review';
import { QueueEditor } from '@/widgets/queue-editor';
import { RedownloadForm } from '@/widgets/redownload-form';
import { toQueueItemView } from '../model/queue-item-view';

type Run = (action: () => Promise<void>) => Promise<void>;

/**
 * "Download queue" (docs/extension/pages/downloads.md, section 1; docs/extension/queues.md):
 * a window of the queue over the WebSocket while the tab is visible: a snapshot, then diffs; the videos of the window
 * come by filters, by groups.
 */
export function QueuePage() {
  const [address, setAddress] = useQueueAddress('downloads');
  const [timing] = useState(() => new QueueTiming('downloads'));
  const searchView = useMemo(() => queueView(address), [address]);
  const slice = useQueueSlice('downloads', address, setAddress, timing);
  const { window, online, loading, error, hold } = useQueueWindow(
    'downloads',
    {
      filters: address.filters,
      view: searchView,
      offset: slice.offset,
      page_size: slice.page_size,
    },
    timing,
  );
  const queue = window?.queue ?? null;
  const groups = window?.groups ?? [];
  const shown = groups.reduce((count, group) => count + group.items.length, 0);
  const [message, setMessage] = useState('');
  const { target, setTarget, notice } = useScrollTarget(
    groups.flatMap((group) => group.items.map((item) => item.id)),
    'downloads',
    address.job,
    online,
    slice.show,
  );
  const lastJump = useRef<Partial<Record<CounterKind, number>>>({});
  const { view, cardSize } = slice.prefs;

  const { offerUndo, undoNotice } = useUndo((e) => setMessage(errorText(e)));
  const run: Run = (action) => action().catch((e: unknown) => setMessage(errorText(e)));
  const moving: QueueMoving = { canMove: !searchView && !address.filters.length, hold, run };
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
        const view = chosen && toQueueItemView(chosen.item, () => undefined);
        if (view?.isPaused || view?.isLive)
          run(() => downloadAction(chosen!.item.id, view.isPaused ? 'resume' : 'pause'));
      },
    },
    {
      keys: ['KeyR'],
      shown: 'R',
      label: 'повторить ошибку',
      run: () => {
        if (chosen && toQueueItemView(chosen.item, () => undefined).canRetry)
          run(() => downloadAction(chosen.item.id, 'retry'));
      },
    },
    {
      keys: ['Delete'],
      shown: 'Del',
      label: 'убрать группу в корзину',
      run: () => chosen?.group.state === 'cancelled' && trashGroup(chosen.group),
    },
    {
      keys: ['ArrowLeft'],
      shown: '← →',
      label: 'страницы',
      run: (event) => slice.turnPage(-1, queue?.total ?? 0, event.timeStamp),
    },
    {
      keys: ['ArrowRight'],
      shown: '→',
      label: 'вперёд',
      secondary: true,
      run: (event) => slice.turnPage(1, queue?.total ?? 0, event.timeStamp),
    },
  ];
  const { hint, help } = usePageHotkeys(hotkeys);

  /** Counter click: the page with the next such video under the current filters, wrapping around; the filter does not change. */
  const [redownload, setRedownload] = useState(false);
  useBrowserTabTitle({ detail: redownload ? 'Перескачивание' : 'Очередь' });
  const jump = (kind: CounterKind) =>
    run(async () => {
      const found = await nextItem(kind, lastJump.current[kind] ?? null, address.filters, searchView);
      if (!found) return;
      lastJump.current[kind] = found.id;
      slice.show(found.index);
      setTarget(found.id);
    });

  return (
    <Stack spacing={1}>
      {error && <Alert severity="warning">{error}</Alert>}
      {notice && <Alert severity="info">{notice}</Alert>}
      {message && (
        <Alert severity="error" onClose={() => setMessage('')}>
          {message}
        </Alert>
      )}
      {/* While the service is down the last snapshot stays, dimmed (docs/extension/queues.md, section 6). */}
      <ServiceDown online={online}>
        <Stack spacing={1}>
          <RedownloadForm open={redownload} onOpen={setRedownload} />
          <QueueRecovery>
            <Queue
              revision={window}
              editor={(target, close) => <QueueEditor queue="downloads" target={target} close={close} />}
              queue="downloads"
              run={run}
              hold={hold}
              filters={address.filters.join(',')}
              searchView={searchView}
              page={address.page}
              controls={
                <>
                  {queue && <QueueCounters counters={queue.counters} onJump={jump} />}
                  {queue && (
                    <QueuePanel
                      pause={queue.pause}
                      freezes={queue.freezes}
                      onRunOnce={(token) => run(() => runOnce(token))}
                      remaining={remainingText(queue.remaining, 'video')}
                      onPause={(paused) => run(() => pauseQueue(paused))}
                    />
                  )}
                  <QueueSearch
                    address={address}
                    change={(next) => {
                      timing.action('filters', performance.now());
                      setAddress(next);
                    }}
                    downloads={true}
                  />
                  <QueueFilters
                    loading={loading}
                    counts={queue?.filter_counts}
                    value={address.filters}
                    onChange={(filters, started) => {
                      timing.action('filters', started);
                      const { job, ...rest } = address;
                      setAddress({ ...rest, filters, page: 1 });
                    }}
                  />
                </>
              }
            >
              {window && groups.length === 0 && (
                <Typography color="text.secondary">
                  {!searchView && address.filters.length === 0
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
                          handle={<QueueGrip handle={handle} kind="groups" id={group.id} />}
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
            </Queue>
          </QueueRecovery>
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
    id: group.id,
    title: group.title,
    ...(group.cancel_action
      ? {
          cancel: {
            label: group.cancel_action === 'delete' ? 'Отменить и удалить' : 'Отменить',
            run: () => act('cancel'),
          },
        }
      : {}),
    ...(group.can_trash ? { trash: onTrash } : {}),
    disabled: !canMove,
    priority: {
      value: group.priority,
      change: (priority) => run(() => setQueueGroupPriority('downloads', group.id, priority)),
    },
    toStart: () => run(() => sendMoves(moveGroup, [[group.id, null]])),
    toEnd: () => run(() => sendMoves(moveGroup, [[group.id, 'end']])),
  };
  const itemMove = ({ id, state }: DownloadJob): QueueMove => ({
    id,
    group: group.id,
    ...(['cancelled', 'no_music', 'duplicate', 'reupload'].includes(state)
      ? { trash: () => run(() => trashQueueJob('downloads', id)) }
      : {}),
    disabled: !canMove,
    toStart: () => run(() => sendMoves(moveItem, [[id, null]])),
    toEnd: () => run(() => sendMoves(moveItem, [[id, 'end']])),
  });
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
                {group.title}
                {group.continued && ' (продолжение)'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {group.created_at && new Date(group.created_at).toLocaleString('ru-RU')} · {group.finished}/
                {group.videos} видео
              </Typography>
            </Box>
            <Chip
              size="small"
              variant="outlined"
              label={
                (
                  {
                    video: 'Видео',
                    channel: 'Канал',
                    subscription: 'Подписка',
                    redownload: 'Перескачивание',
                  } as Record<string, string>
                )[group.kind] ?? group.kind
              }
            />
            <Stack direction="row" spacing={0.5} onClick={(e) => e.stopPropagation()} sx={{ alignItems: 'center' }}>
              {(live || group.paused) && (
                <PauseButton paused={group.paused} onClick={() => act(group.paused ? 'resume' : 'pause')} />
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
                      handle={<QueueGrip handle={itemHandle} kind="jobs" id={d.id} />}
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
      item={toQueueItemView(download, () => act('play'))}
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
          <AsyncButton size="small" onClick={() => act('original-done')}>
            Проверить файлы
          </AsyncButton>
        ) : download.state === 'original_waiting' ? (
          <AsyncButton size="small" variant="contained" onClick={() => act('original-done')}>
            Готово
          </AsyncButton>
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
  if (message.code === 'compressed_copy_occupied' || message.code === 'queue_transfer') {
    return <CopyDecisionActions queue="downloads" id={download.id} message={message} run={run} />;
  }
  const data = message.data;
  if (message.code === 'duplicate_found') {
    return (
      <QueueDuplicates
        job={download.id}
        message={message.id}
        exact={!!data && 'identical' in data && data.identical === true}
      />
    );
  }
  if (message.code === 'redownload_params_mismatch' && download.state === 'decision_waiting') {
    // The comment and the base of the archive file disagree: the user decides (tidy-reel/docs/downloader.md, section 10).
    return (
      <>
        <AsyncButton
          size="small"
          variant="contained"
          onClick={() => run(() => decideRedownloadMismatch(download.id, true))}
        >
          Сжать
        </AsyncButton>
        <AsyncButton size="small" onClick={() => run(() => decideRedownloadMismatch(download.id, false))}>
          Оставить как есть
        </AsyncButton>
      </>
    );
  }
  if (message.code === 'part_of' || message.code === 'shared_piece') {
    // The second of the match comes in the data, not parsed from the detail (tidy-reel/docs/codes.md, section 6).
    const startSeconds = data && 'start_seconds' in data ? data.start_seconds : null;
    return (
      <>
        <AsyncButton
          size="small"
          disabled={startSeconds === null}
          onContextMenu={(event) => playbackMenu(event, () => messageAction(message.id, 'play', null, true))}
          onClick={() => archive('play', startSeconds)}
        >
          Воспроизвести с этого места
        </AsyncButton>
        <AsyncButton size="small" onClick={() => archive('show')}>
          Показать в папке
        </AsyncButton>
        <AsyncButton
          size="small"
          onContextMenu={(event) => playbackMenu(event, () => messageAction(message.id, 'play', null, true))}
          onClick={() => archive('play')}
        >
          Открыть
        </AsyncButton>
      </>
    );
  }
  return null;
}
