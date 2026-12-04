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
  type CounterKind,
  CreateFooter,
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
  QueuePriorityField,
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
  checkJob,
  createRecompressGroup,
  type FileCheck,
  type GroupAction,
  groupAction,
  itemAction,
  type JobCheck,
  moveGroup,
  moveItem,
  nextItem,
  pauseQueue,
  type RecompressGroup,
  type RecompressJob,
  readMessage,
} from '@/entities/recompress';
import { FolderTree, type ReasonOf, useFolderTree } from '@/features/folder-tree';
import { PresetSection, presetName, usePresets } from '@/features/recompress-presets';
import { NO_RUN_PRESET, type RunPreset, serviceOrigin, setQueueGroupPriority, useQueueWindow } from '@/shared/api';
import { type ListView, useSettings } from '@/shared/config';
import { displayPath, errorText } from '@/shared/lib';
import { DragHandle, type DragHandleProps, ServiceDown, SortableItem, SortableList } from '@/shared/ui';

import { fileName, fileView, JOB_STATES } from '../model/file-view';

type Run = (action: () => Promise<void>) => void;

const ACTIONS: Record<string, string> = { recompress: 'сжать', sound: 'только звук', skip: 'не изменится' };

/** "Compression queue" (docs/extension/pages/recompress.md): jobs in order, the files of the window by filters. */
export function RecompressPage() {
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
  const jobs = window?.groups ?? [];
  const shown = jobs.reduce((count, job) => count + job.items.length, 0);
  const [message, setMessage] = useState('');
  const { target, setTarget } = useScrollTarget(jobs.flatMap((job) => job.items.map((f) => f.id)));
  const lastJump = useRef<Partial<Record<CounterKind, number>>>({});
  const { view, cardSize } = slice.prefs;
  const presets = usePresets();

  const run: Run = (action) => void action().catch((e: unknown) => setMessage(errorText(e)));
  const moving: QueueMoving = { canMove: address.filters.length === 0, hold, run };
  const jobIds = jobs.map((job) => job.id);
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
          <NewJob run={run} />
          {queue && (
            <QueuePanel
              pause={queue.pause}
              remaining={remainingText(queue.remaining, 'file')}
              onPause={(paused) => run(() => pauseQueue(paused))}
            />
          )}
          <QueueFilters value={address.filters} onChange={(filters) => setAddress({ filters, page: 1 })} />
          {window && jobs.length === 0 && (
            <Typography color="text.secondary">
              {address.filters.length === 0 ? 'Заданий нет: создайте новое выше.' : 'По этим фильтрам файлов нет.'}
            </Typography>
          )}
          <SortableList
            ids={jobIds}
            disabled={!moving.canMove}
            onDragging={hold}
            onMove={(drop) => run(() => sendMoves(moveGroup, dropMoves(drop, jobIds, endsMidway)))}
          >
            <Stack spacing={1}>
              {jobs.map((job, index) => (
                <SortableItem key={job.id} id={job.id}>
                  {(handle) => (
                    <JobItem
                      job={job}
                      endsMidway={endsMidway && index === jobs.length - 1}
                      preset={presetName(presets, job.preset_id)}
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

/** New job: folder, preset with edits in the common field order, file check, initial group pause. */
/** Files the database does not know cannot go into a job (docs/extension/queues.md, section 1.1). */
const indexedOnly: ReasonOf = (file) => (file.in_files ? null : 'Файла нет в базе: нужна индексация');

/** How long after the last edit of the preset the folder is checked again. */
const CHECK_DELAY_MS = 600;

function NewJob({ run }: { run: Run }) {
  const [folder, setFolder] = useState('');
  const [preset, setPreset] = useState<RunPreset>(NO_RUN_PRESET);
  const [check, setCheck] = useState<JobCheck | null>(null);
  const [confirmed, setConfirmed] = useState<Set<string>>(new Set());
  const [paused, setPaused] = useState(false);
  const [priority, setPriority] = useState(DEFAULT_QUEUE_PRIORITY);
  const [busy, setBusy] = useState(false);
  const files = useFolderTree(folder, indexedOnly);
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
          const found = await checkJob(folder, preset);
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
        <Typography>Новое задание</Typography>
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
                reasonOf={indexedOnly}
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
          <PresetSection value={preset} onChange={setPreset} bySite={false} />
          {check && <Summary files={chosen.map((path) => byPath.get(path) as FileCheck)} />}
          <CreateFooter paused={paused} onPaused={setPaused}>
            <QueuePriorityField value={priority} onChange={setPriority} />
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
                    paused,
                    priority,
                  );
                  setFolder('');
                  setConfirmed(new Set());
                })
              }
            >
              Сжать
            </Button>
          </CreateFooter>
        </Stack>
      </AccordionDetails>
    </Accordion>
  );
}

/** How many checked files go into the job, how long and how much they free (recompress.md, section 2.12.1). */
function Summary({ files }: { files: FileCheck[] }) {
  const seconds = files.reduce((sum, file) => sum + file.seconds, 0);
  const frees = files.reduce((sum, file) => sum + file.frees, 0);
  return (
    <Typography variant="body2">
      Файлов: {files.length} · {formatDuration(seconds)} · ≈ освободится {formatSize(frees)}
    </Typography>
  );
}

/** What the job does with the file and its warnings, with the confirmation (recompress.md, section 6.2). */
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

interface JobItemProps {
  job: RecompressGroup;
  /** The name of the preset of the job. */
  preset: string;
  origin: string;
  target: number | null;
  moving: QueueMoving;
  handle: DragHandleProps;
  view: ListView;
  cardSize: number;
  /** More files of the job come after the window. */
  endsMidway: boolean;
}

function JobItem({ job, preset, origin, target, moving, handle, view, cardSize, endsMidway }: JobItemProps) {
  const { run, canMove, hold } = moving;
  const files = job.items;
  const fileIds = files.map((f) => f.id);
  const act = (action: GroupAction) => run(() => groupAction(job.id, action));
  const live = job.state === 'queued' || job.state === 'paused' || job.state === 'running';
  const state = JOB_STATES[job.state] ?? { label: job.state, color: 'default' as const };
  const jobHint = canMove ? undefined : MOVE_HINT;
  const jobMove: QueueMove = {
    disabled: !canMove,
    priority: {
      value: job.priority,
      change: (priority) => run(() => setQueueGroupPriority('recompress', job.id, priority)),
    },
    toStart: () => run(() => sendMoves(moveGroup, [[job.id, null]])),
    toEnd: () => run(() => sendMoves(moveGroup, [[job.id, 'end']])),
  };
  const fileMove = (id: number): QueueMove => ({
    disabled: !canMove,
    toStart: () => run(() => sendMoves(moveItem, [[id, null]])),
    toEnd: () => run(() => sendMoves(moveItem, [[id, 'end']])),
  });
  if (job.total === 1 && files.length === 1) {
    const file = files[0]!;
    return (
      <QueueItems view={view} cardSize={cardSize}>
        <FileItem
          file={file}
          origin={origin}
          progress={file.state === 'running' ? job.progress : null}
          etaSeconds={file.state === 'running' ? job.eta_seconds : null}
          target={target === file.id}
          run={run}
          view={view}
          handle={
            <>
              <DragHandle handle={handle} hint={jobHint} />
              <QueuePriorityBadge value={job.priority} />
            </>
          }
          move={
            live
              ? {
                  ...jobMove,
                  groupPause: {
                    paused: job.state === 'paused',
                    toggle: () => act(job.state === 'paused' ? 'resume' : 'pause'),
                  },
                }
              : jobMove
          }
        />
      </QueueItems>
    );
  }
  return (
    <QueueGroupMenu move={jobMove}>
      <Accordion disableGutters variant="outlined" defaultExpanded>
        {/* The bar of the job is the share of the finished files (docs/extension/queues.md, section 7). */}
        <AccordionSummary component="div" sx={queueRowSx(queueColor(job.state), readyShare(job.done, job.total))}>
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flex: 1, minWidth: 0 }}>
            <DragHandle handle={handle} hint={jobHint} />
            <QueuePriorityBadge value={job.priority} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography noWrap title={displayPath(job.folder)}>
                {displayPath(job.folder)}
                {job.continued && ' (продолжение)'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                «{preset}» · сделано {job.done} из {job.total ?? '…'} · освобождено {formatSize(job.saved_bytes)}
                {live && ` · ${remainingText(job.remaining, 'file')}`}
              </Typography>
              {job.error && (
                <Typography variant="body2" color="error">
                  {job.error.text}
                </Typography>
              )}
            </Box>
            <Chip size="small" color={state.color} label={state.label} />
            <Stack direction="row" spacing={0.5} onClick={(e) => e.stopPropagation()} sx={{ alignItems: 'center' }}>
              {live && (
                <Button size="small" onClick={() => act(job.state === 'paused' ? 'resume' : 'pause')}>
                  {job.state === 'paused' ? 'Продолжить' : 'Пауза'}
                </Button>
              )}
              {live && (
                <Button size="small" color="warning" onClick={() => act('cancel')}>
                  Отменить
                </Button>
              )}
            </Stack>
          </Stack>
        </AccordionSummary>
        <AccordionDetails>
          {job.state === 'running' && job.current && (
            <Typography variant="body2" noWrap title={job.current} sx={{ pb: 1 }}>
              Сейчас: {fileName(job.current)}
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
                      progress={f.state === 'running' ? job.progress : null}
                      etaSeconds={f.state === 'running' ? job.eta_seconds : null}
                      target={target === f.id}
                      run={run}
                      view={view}
                      handle={<DragHandle handle={fileHandle} hint={canMove ? undefined : MOVE_HINT} />}
                      move={fileMove(f.id)}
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
  /** The progress of the running file, the job knows it; the others are empty or whole. */
  progress: number | null;
  /** The seconds left of the running file by the share done; the job knows it too. */
  etaSeconds: number | null;
  target: boolean;
  run: Run;
  view: ListView;
  handle: ReactNode;
  move: QueueMove;
}) {
  return (
    <QueueItem
      item={fileView(file, origin, progress, etaSeconds)}
      view={view}
      target={target}
      handle={handle}
      move={move}
      onAction={(action) => run(() => itemAction(file.id, action))}
      onRead={(id) => run(() => readMessage(id))}
    />
  );
}
