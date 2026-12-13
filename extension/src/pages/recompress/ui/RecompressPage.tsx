import InfoOutlined from '@mui/icons-material/InfoOutlined';
import WarningAmber from '@mui/icons-material/WarningAmber';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { pickFolder } from '@/entities/download';
import {
  CopyDecisionActions,
  type CounterKind,
  DEFAULT_QUEUE_PRIORITY,
  dropMoves,
  formatDuration,
  formatSize,
  MOVE_HINT,
  QueueCounters,
  QueueFilters,
  QueueFooter,
  QueueGroupMenu,
  QueueItem,
  QueueItems,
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
import {
  checkGroup,
  createRecompressGroup,
  type FileCheck,
  type GroupAction,
  type GroupCheck,
  groupAction,
  itemAction,
  moveGroup,
  moveItem,
  nextItem,
  pauseQueue,
  type RecompressAction,
  type RecompressGroup,
  type RecompressJob,
  readMessage,
} from '@/entities/recompress';
import { FolderTree, queueFileReason, useFolderTree } from '@/features/folder-tree';
import { GroupSettings, GroupSettingsFooter, presetName, usePresets } from '@/features/recompress-presets';
import {
  NO_RUN_PRESET,
  type RunPreset,
  serviceOrigin,
  setQueueGroupPriority,
  trashQueueJob,
  useQueueWindow,
} from '@/shared/api';
import { type ListView, useSettings } from '@/shared/config';
import { displayPath, errorText } from '@/shared/lib';
import { DragHandle, type DragHandleProps, SortableItem, SortableList } from '@/shared/sortable';
import { ServiceDown, useBrowserTabTitle } from '@/shared/ui';

import { fileName, fileView, JOB_STATES } from '../model/file-view';

type Run = (action: () => Promise<void>) => void;

const ACTIONS: Record<string, string> = { recompress: 'сжать', sound: 'только звук', skip: 'не изменится' };

/** "Compression queue" (docs/extension/pages/recompress.md): groups in order, the files of the window by filters. */
export function RecompressPage() {
  useBrowserTabTitle();
  const [address, setAddress] = useQueueAddress('recompress');
  const settings = useSettings();
  const origin = settings ? serviceOrigin(settings.localServicePort) : '';
  const slice = useQueueSlice(address, setAddress);
  const { window, online, error, hold } = useQueueWindow('recompress', {
    filters: address.filters,
    offset: slice.offset,
    limit: slice.limit,
  });
  const queue = window?.queue ?? null;
  const groups = window?.groups ?? [];
  const shown = groups.reduce((count, group) => count + group.items.length, 0);
  const [message, setMessage] = useState('');
  const { target, setTarget } = useScrollTarget(groups.flatMap((group) => group.items.map((f) => f.id)));
  const lastJump = useRef<Partial<Record<CounterKind, number>>>({});
  const { view, cardSize } = slice.prefs;
  const presets = usePresets();

  const run: Run = (action) => void action().catch((e: unknown) => setMessage(errorText(e)));
  const moving: QueueMoving = { canMove: address.filters.length === 0, hold, run };
  const groupIds = groups.map((group) => group.id);
  // The window stops before the oldest files: the list on screen ends midway (docs/extension/queues.md, section 9).
  const endsMidway = slice.offset + shown < (queue?.total ?? 0);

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
          {queue && <QueueCounters counters={queue.counters} onJump={jump} />}
          <NewGroup run={run} />
          {queue && (
            <QueuePanel
              pause={queue.pause}
              remaining={remainingText(queue.remaining, 'file')}
              onPause={(paused) => run(() => pauseQueue(paused))}
            />
          )}
          <QueueFilters value={address.filters} onChange={(filters) => setAddress({ filters, page: 1 })} />
          {window && groups.length === 0 && (
            <Typography color="text.secondary">
              {address.filters.length === 0 ? 'Заданий нет: создайте новое выше.' : 'По этим фильтрам файлов нет.'}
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
                      preset={presetName(presets, group.preset_id)}
                      origin={origin}
                      target={target}
                      moving={moving}
                      handle={handle}
                      view={view}
                      cardSize={cardSize}
                    />
                  )}
                </SortableItem>
              ))}
            </Stack>
          </SortableList>
          {queue && <QueueFooter slice={slice} total={queue.total} shown={shown} views />}
        </Stack>
      </ServiceDown>
    </Stack>
  );
}

/** New group: folder, preset with edits in the common field order, file check, initial group pause. */
/** Files the database does not know cannot go into a group (docs/extension/queues.md, section 1.1). */
/** How long after the last edit of the preset the folder is checked again. */
const CHECK_DELAY_MS = 600;

function NewGroup({ run }: { run: Run }) {
  const [folder, setFolder] = useState('');
  const [preset, setPreset] = useState<RunPreset>(NO_RUN_PRESET);
  const [check, setCheck] = useState<GroupCheck | null>(null);
  const [confirmed, setConfirmed] = useState<Set<string>>(new Set());
  const [paused, setPaused] = useState(false);
  const [priority, setPriority] = useState(DEFAULT_QUEUE_PRIORITY);
  // «Временно сохранить оригинал»: a file with a ready copy waits for «Готово» (recompress.md, section 6).
  const [keepOriginal, setKeepOriginal] = useState(false);
  const [busy, setBusy] = useState(false);
  const files = useFolderTree(folder, queueFileReason);
  const runOf = useRef(run);
  runOf.current = run;
  // The folder is checked when it is chosen and again when the preset changes (docs/extension/pages/recompress.md).
  useEffect(() => {
    setCheck(null);
    if (!folder) return;
    let current = true;
    const timer = setTimeout(
      () =>
        runOf.current(async () => {
          const found = await checkGroup(folder, preset);
          if (current) setCheck(found);
        }),
      CHECK_DELAY_MS,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [folder, preset]);

  const byPath = new Map((check?.files ?? []).map((file) => [file.path, file]));
  const chosen = [...files.checked].filter((path) => byPath.has(path));
  const busyRun = (action: () => Promise<void>) =>
    run(async () => {
      setBusy(true);
      try {
        await action();
      } finally {
        setBusy(false);
      }
    });

  return (
    <Accordion disableGutters variant="outlined">
      <AccordionSummary>
        <Typography>Новая группа</Typography>
      </AccordionSummary>
      <AccordionDetails>
        <Stack spacing={2}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography noWrap sx={{ flex: 1 }} color={folder ? 'text.primary' : 'text.secondary'}>
              {folder ? displayPath(folder) : 'Папка не выбрана'}
            </Typography>
            <Button
              size="small"
              onClick={() =>
                run(async () => {
                  const picked = await pickFolder('Папка для сжатия', folder || undefined);
                  if (picked) {
                    setFolder(picked);
                    setConfirmed(new Set());
                  }
                })
              }
            >
              Выбрать папку…
            </Button>
          </Stack>
          {files.error && <Alert severity="error">{files.error}</Alert>}
          {(files.loading || (folder && !check)) && <LinearProgress />}
          {files.tree &&
            (files.tree.files.length + files.tree.folders.length === 0 ? (
              <Typography color="text.secondary">В папке нет видео</Typography>
            ) : (
              <FolderTree
                tree={files.tree}
                checked={files.checked}
                onChange={files.setChecked}
                reasonOf={queueFileReason}
                extra={(file) => {
                  const planned = byPath.get(file.path);
                  return planned ? (
                    <FileNotes
                      file={planned}
                      confirmed={confirmed.has(file.path)}
                      onConfirm={(on) =>
                        setConfirmed((s) => {
                          const next = new Set(s);
                          if (on) next.add(file.path);
                          else next.delete(file.path);
                          return next;
                        })
                      }
                    />
                  ) : null;
                }}
              />
            ))}
          <GroupSettings
            preset={preset}
            onPreset={setPreset}
            bySite={false}
            keepOriginal={keepOriginal}
            onKeepOriginal={setKeepOriginal}
          />

          {check && <Summary files={chosen.map((path) => byPath.get(path) as FileCheck)} />}
          <GroupSettingsFooter priority={priority} onPriority={setPriority} paused={paused} onPaused={setPaused}>
            <Button
              variant="contained"
              disabled={!check || busy || chosen.length === 0}
              onClick={() =>
                busyRun(async () => {
                  await createRecompressGroup(
                    folder,
                    preset,
                    [...confirmed].filter((path) => files.checked.has(path)),
                    chosen,
                    { paused, priority, keepOriginal },
                  );
                  setFolder('');
                  setConfirmed(new Set());
                })
              }
            >
              Сжать
            </Button>
          </GroupSettingsFooter>
        </Stack>
      </AccordionDetails>
    </Accordion>
  );
}

/** How many checked files go into the group, how long and how much they free (recompress.md, section 2.12.1). */
function Summary({ files }: { files: FileCheck[] }) {
  const seconds = files.reduce((sum, file) => sum + file.seconds, 0);
  const frees = files.reduce((sum, file) => sum + file.frees, 0);
  return (
    <Typography variant="body2">
      Файлов: {files.length} · {formatDuration(seconds)} · ≈ освободится {formatSize(frees)}
    </Typography>
  );
}

/** What a compression job does with its file and warnings, with the confirmation (recompress.md, section 6.2). */
function FileNotes({
  file,
  confirmed,
  onConfirm,
}: {
  file: FileCheck;
  confirmed: boolean;
  onConfirm: (on: boolean) => void;
}) {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
      <Typography variant="body2" color="text.secondary">
        {ACTIONS[file.action] ?? file.action}
      </Typography>
      {file.notices.map((n) => (
        <Tooltip key={n.text} title={n.text}>
          <Box sx={{ display: 'flex' }}>
            <NoticeIcon kind={n.kind} />
          </Box>
        </Tooltip>
      ))}
      {file.needs_confirmation && (
        <Tooltip title="Без подтверждения файл не тронут">
          <Checkbox size="small" checked={confirmed} onChange={(_, on) => onConfirm(on)} />
        </Tooltip>
      )}
    </Stack>
  );
}

/** File warning (tidy-reel/docs/recompress.md, section 6.1): yellow, red and with confirmation. */
function NoticeIcon({ kind }: { kind: string }) {
  if (kind === 'ours') return <WarningAmber fontSize="small" color="warning" />;
  if (kind === 'worse') return <WarningAmber fontSize="small" color="error" />;
  if (kind === 'checked' || kind === 'no_settings' || kind === 'mismatch')
    return <WarningAmber fontSize="small" color="error" />;
  return <InfoOutlined fontSize="small" color="info" />;
}

interface GroupItemProps {
  group: RecompressGroup;
  /** The name of the preset of the group. */
  preset: string;
  origin: string;
  target: number | null;
  moving: QueueMoving;
  handle: DragHandleProps;
  view: ListView;
  cardSize: number;
  /** More files of the group come after the window. */
  endsMidway: boolean;
}

function GroupItem({ group, preset, origin, target, moving, handle, view, cardSize, endsMidway }: GroupItemProps) {
  const { run, canMove, hold } = moving;
  const files = group.items;
  const fileIds = files.map((f) => f.id);
  const act = (action: GroupAction) => run(() => groupAction(group.id, action));
  const live = group.state === 'queued' || group.state === 'paused' || group.state === 'running';
  const state = JOB_STATES[group.state] ?? { label: group.state, color: 'default' as const };
  const groupHint = canMove ? undefined : MOVE_HINT;
  const groupMove: QueueMove = {
    ...(group.state === 'cancelled' ? { trash: () => act('delete') } : {}),
    disabled: !canMove,
    priority: {
      value: group.priority,
      change: (priority) => run(() => setQueueGroupPriority('recompress', group.id, priority)),
    },
    toStart: () => run(() => sendMoves(moveGroup, [[group.id, null]])),
    toEnd: () => run(() => sendMoves(moveGroup, [[group.id, 'end']])),
  };
  const fileMove = ({ id, state }: RecompressJob): QueueMove => ({
    ...(state === 'cancelled' ? { trash: () => run(() => trashQueueJob('recompress', id)) } : {}),
    disabled: !canMove,
    toStart: () => run(() => sendMoves(moveItem, [[id, null]])),
    toEnd: () => run(() => sendMoves(moveItem, [[id, 'end']])),
  });
  if (group.total === 1 && files.length === 1) {
    const file = files[0]!;
    return (
      <QueueItems view={view} cardSize={cardSize}>
        <FileItem
          file={file}
          origin={origin}
          progress={file.state === 'running' ? group.progress : null}
          etaSeconds={file.state === 'running' ? group.eta_seconds : null}
          target={target === file.id}
          run={run}
          view={view}
          handle={
            <>
              <DragHandle handle={handle} hint={groupHint} />
              <QueuePriorityBadge value={group.priority} />
            </>
          }
          move={
            live
              ? {
                  ...groupMove,
                  groupPause: {
                    paused: group.state === 'paused',
                    toggle: () => act(group.state === 'paused' ? 'resume' : 'pause'),
                  },
                }
              : groupMove
          }
        />
      </QueueItems>
    );
  }
  return (
    <QueueGroupMenu move={groupMove}>
      <Accordion disableGutters variant="outlined" defaultExpanded>
        {/* The bar of the group is the share of the finished files (docs/extension/queues.md, section 7). */}
        <AccordionSummary component="div" sx={queueRowSx(queueColor(group.state), readyShare(group.done, group.total))}>
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flex: 1, minWidth: 0 }}>
            <DragHandle handle={handle} hint={groupHint} />
            <QueuePriorityBadge value={group.priority} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography noWrap title={displayPath(group.folder)}>
                {displayPath(group.folder)}
                {group.continued && ' (продолжение)'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                «{preset}» · сделано {group.done} из {group.total ?? '…'} · освобождено {formatSize(group.saved_bytes)}
                {live && ` · ${remainingText(group.remaining, 'file')}`}
              </Typography>
              {group.error && (
                <Typography variant="body2" color="error">
                  {group.error.text}
                </Typography>
              )}
            </Box>
            <Chip size="small" color={state.color} label={state.label} />
            <Stack direction="row" spacing={0.5} onClick={(e) => e.stopPropagation()} sx={{ alignItems: 'center' }}>
              {live && (
                <Button size="small" onClick={() => act(group.state === 'paused' ? 'resume' : 'pause')}>
                  {group.state === 'paused' ? 'Продолжить' : 'Пауза'}
                </Button>
              )}
              {/* With files waiting for «Готово» the cancellation deletes their copies and asks first. */}
              {group.can_cancel && (
                <Button size="small" color="warning" onClick={() => act('cancel')}>
                  {group.items.some((file) => file.state === 'original_waiting') ? 'Отменить и удалить' : 'Отменить'}
                </Button>
              )}
              {groupMove.trash && <QueueTrashButton onTrash={groupMove.trash} />}
            </Stack>
          </Stack>
        </AccordionSummary>
        <AccordionDetails>
          {group.state === 'running' && group.current && (
            <Typography variant="body2" noWrap title={group.current} sx={{ pb: 1 }}>
              Сейчас: {fileName(group.current)}
            </Typography>
          )}
          <SortableList
            ids={fileIds}
            layout={view === 'grid' ? 'grid' : 'list'}
            disabled={!canMove}
            onDragging={hold}
            onMove={(drop) => run(() => sendMoves(moveItem, dropMoves(drop, fileIds, endsMidway)))}
          >
            <QueueItems view={view} cardSize={cardSize}>
              {files.map((f) => (
                <SortableItem key={f.id} id={f.id}>
                  {(fileHandle) => (
                    <FileItem
                      file={f}
                      origin={origin}
                      progress={f.state === 'running' ? group.progress : null}
                      etaSeconds={f.state === 'running' ? group.eta_seconds : null}
                      target={target === f.id}
                      run={run}
                      view={view}
                      handle={<DragHandle handle={fileHandle} hint={canMove ? undefined : MOVE_HINT} />}
                      move={fileMove(f)}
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

function FileItem({
  file,
  origin,
  progress,
  etaSeconds,
  target,
  run,
  view,
  handle,
  move,
}: {
  file: RecompressJob;
  /** The address of the service: the address of the thumbnail goes without it. */
  origin: string;
  /** The progress of the running file, the group knows it; the others are empty or whole. */
  progress: number | null;
  /** The seconds left of the running file by the share done; the group knows it too. */
  etaSeconds: number | null;
  target: boolean;
  run: Run;
  view: ListView;
  handle: ReactNode;
  move: QueueMove;
}) {
  const act = (action: RecompressAction) => run(() => itemAction(file.id, action));
  return (
    <QueueItem
      // A click opens the compressed copy, the folder icon shows the original: only «Готово» is a button of its own.
      item={fileView(file, origin, progress, () => act('play'), etaSeconds)}
      view={view}
      target={target}
      handle={handle}
      move={move}
      onAction={act}
      onRead={(id) => run(() => readMessage(id))}
      messageActions={(message) => <CopyDecisionActions queue="recompress" id={file.id} message={message} run={run} />}
      decisions={
        file.state === 'decision_waiting' &&
        file.messages.some((message) => message.code === 'queue_files_missing' && !message.done) ? (
          <Button size="small" onClick={() => act('original-done')}>
            Проверить файлы
          </Button>
        ) : file.state === 'original_waiting' ? (
          <Button size="small" variant="contained" onClick={() => act('original-done')}>
            Готово
          </Button>
        ) : undefined
      }
    />
  );
}
