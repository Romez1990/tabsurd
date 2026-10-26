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
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { pickFolder } from '@/entities/download';
import {
  type CounterKind,
  CreateFooter,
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
  type QueueState,
  queueColor,
  queueRowSx,
  queueState,
  readyShare,
  remainingText,
  sendMoves,
  startPlan,
  useQueueAddress,
  useQueueSlice,
  useScrollTarget,
} from '@/entities/queue';
import {
  checkJob,
  createJob,
  type FileCheck,
  type GroupAction,
  groupAction,
  itemAction,
  type JobCheck,
  type JobFile,
  type JobGroup,
  moveGroup,
  moveItem,
  nextItem,
  pauseQueue,
  readMessage,
} from '@/entities/recompress';
import {
  listPresets,
  mergedFields,
  type Preset,
  type PresetFields,
  PresetFieldsEditor,
} from '@/features/recompress-presets';
import { serviceOrigin, useQueueWindow } from '@/shared/api';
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

  const run: Run = (action) => void action().catch((e: unknown) => setMessage(errorText(e)));
  const moving: QueueMoving = { canMove: address.filters.length === 0, hold, run };
  const jobIds = jobs.map((job) => job.id);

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
          <NewJob run={run} state={queue ? queueState(queue) : null} />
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
            onMove={(drop) => run(() => sendMoves(moveGroup, dropMoves(drop, jobIds, slice.offset > 0)))}
          >
            <Stack spacing={1}>
              {jobs.map((job) => (
                <SortableItem key={job.id} id={job.id}>
                  {(handle) => (
                    <JobItem
                      job={job}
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

/** New job: folder, preset with edits in the common field order, file check, "Start the queue". */
function NewJob({ run, state }: { run: Run; state: QueueState | null }) {
  const [folder, setFolder] = useState('');
  const [presets, setPresets] = useState<Preset[]>([]);
  const [preset, setPreset] = useState('');
  const [edits, setEdits] = useState<PresetFields>({});
  const [check, setCheck] = useState<JobCheck | null>(null);
  const [confirmed, setConfirmed] = useState<Set<string>>(new Set());
  const [start, setStart] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void listPresets()
      .then((r) => {
        setPresets(r.presets);
        setPreset(r.presets.find((p) => p.is_default)?.name ?? r.presets[0]?.name ?? '');
      })
      .catch((e: unknown) => {
        console.error(e);
        setPresets([]);
      });
  }, []);
  // Any edit makes the previous check invalid.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the values are triggers, the effect does not read them.
  useEffect(() => setCheck(null), [folder, preset, edits]);

  const defaults = presets.find((p) => p.is_default);
  const chosen = presets.find((p) => p.name === preset);
  const base = mergedFields(defaults?.fields ?? {}, chosen?.fields);
  const presetEdits = Object.keys(edits).length ? edits : null;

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
            <TextField
              size="small"
              label="Папка архива"
              value={folder}
              onChange={(e) => setFolder(e.target.value)}
              sx={{ flex: 1 }}
            />
            <Button
              size="small"
              onClick={() =>
                run(async () => setFolder((await pickFolder('Папка для сжатия', folder || undefined)) ?? folder))
              }
            >
              Выбрать папку…
            </Button>
            <TextField
              select
              size="small"
              label="Пресет"
              value={preset}
              onChange={(e) => setPreset(e.target.value)}
              sx={{ minWidth: 200 }}
            >
              {presets.map((p) => (
                <MenuItem key={p.id} value={p.name}>
                  {p.name}
                </MenuItem>
              ))}
            </TextField>
          </Stack>
          {presets.length > 0 && (
            <PresetFieldsEditor
              fields={edits}
              base={base}
              baseCaption={`как в пресете «${preset}»`}
              onChange={setEdits}
            />
          )}
          {busy && <LinearProgress />}
          {check && (
            <CheckList
              check={check}
              confirmed={confirmed}
              onConfirm={(path, on) =>
                setConfirmed((s) => {
                  const next = new Set(s);
                  if (on) next.add(path);
                  else next.delete(path);
                  return next;
                })
              }
            />
          )}
          <CreateFooter start={start} onStart={setStart} state={state}>
            <Button
              variant="outlined"
              disabled={!folder || !preset || busy}
              onClick={() =>
                busyRun(async () => {
                  setConfirmed(new Set());
                  setCheck(await checkJob(folder, preset, presetEdits));
                })
              }
            >
              Проверить файлы
            </Button>
            <Button
              variant="contained"
              disabled={!check || busy}
              onClick={() =>
                busyRun(async () => {
                  await createJob(folder, preset, presetEdits, [...confirmed], startPlan(start, state));
                  setCheck(null);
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

/** All decisions before the start (recompress.md, section 6.2): warnings in one list, confirmation per file. */
function CheckList({
  check,
  confirmed,
  onConfirm,
}: {
  check: JobCheck;
  confirmed: Set<string>;
  onConfirm: (path: string, on: boolean) => void;
}) {
  const noted = check.files.filter((f: FileCheck) => f.notices.length > 0);
  return (
    <Stack spacing={1}>
      <Typography variant="body2">
        Файлов: {check.files.length}
        {check.not_indexed > 0 && `, не в базе: ${check.not_indexed} (нужна индексация)`} ·{' '}
        {formatDuration(check.seconds)} · ≈ освободится {formatSize(check.frees)}
      </Typography>
      {noted.map((file) => (
        <Paper key={file.path} variant="outlined" sx={{ px: 1.5, py: 0.5 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            {file.needs_confirmation && (
              <Tooltip title="Без подтверждения файл не тронут">
                <Checkbox
                  size="small"
                  checked={confirmed.has(file.path)}
                  onChange={(_, on) => onConfirm(file.path, on)}
                />
              </Tooltip>
            )}
            <Typography variant="body2" noWrap title={displayPath(file.path)} sx={{ flex: 1, minWidth: 0 }}>
              {fileName(file.path)} — {ACTIONS[file.action] ?? file.action}
            </Typography>
          </Stack>
          {file.notices.map((n) => (
            <Stack
              key={n.text}
              direction="row"
              spacing={1}
              sx={{ alignItems: 'center', pl: file.needs_confirmation ? 5 : 0 }}
            >
              <NoticeIcon kind={n.kind} />
              <Typography variant="body2">{n.text}</Typography>
            </Stack>
          ))}
        </Paper>
      ))}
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
  job: JobGroup;
  origin: string;
  target: number | null;
  moving: QueueMoving;
  handle: DragHandleProps;
  view: ListView;
  cardSize: number;
}

function JobItem({ job, origin, target, moving, handle, view, cardSize }: JobItemProps) {
  const { run, canMove, hold } = moving;
  const files = job.items;
  const fileIds = files.map((f) => f.id);
  const act = (action: GroupAction) => run(() => groupAction(job.id, action));
  const live = job.state === 'queued' || job.state === 'paused' || job.state === 'running';
  const state = JOB_STATES[job.state] ?? { label: job.state, color: 'default' as const };
  const jobHint = canMove ? undefined : MOVE_HINT;
  const jobMove: QueueMove = {
    within: 'queue',
    disabled: !canMove,
    toStart: () => run(() => sendMoves(moveGroup, [[job.id, null]])),
    toEnd: () => run(() => sendMoves(moveGroup, [[job.id, 'end']])),
  };
  const fileMove = (id: number): QueueMove => ({
    within: 'group',
    disabled: !canMove,
    toStart: () => run(() => sendMoves(moveItem, [[id, null]])),
    toEnd: () => run(() => sendMoves(moveItem, [[id, 'end']])),
  });
  return (
    <QueueGroupMenu move={jobMove}>
      <Accordion disableGutters variant="outlined" defaultExpanded>
        {/* The bar of the job is the share of the finished files (docs/extension/queues.md, section 7). */}
        <AccordionSummary sx={queueRowSx(queueColor(job.state), readyShare(job.done, job.total))}>
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flex: 1, minWidth: 0 }}>
            <DragHandle handle={handle} hint={jobHint} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography noWrap title={displayPath(job.folder)}>
                {displayPath(job.folder)}
                {job.continued && ' (продолжение)'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                «{job.preset}» · сделано {job.done} из {job.total ?? '…'} · освобождено {formatSize(job.saved_bytes)}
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
            onMove={(drop) => run(() => sendMoves(moveItem, dropMoves(drop, fileIds, job.continued)))}
          >
            <QueueItems view={view} cardSize={cardSize}>
              {files.map((f) => (
                <SortableItem key={f.id} id={f.id}>
                  {(fileHandle) => (
                    <FileItem
                      file={f}
                      origin={origin}
                      progress={f.state === 'running' ? job.progress : null}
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
  target,
  run,
  view,
  handle,
  move,
}: {
  file: JobFile;
  /** The address of the service: the address of the thumbnail goes without it. */
  origin: string;
  /** The progress of the running file, the job knows it; the others are empty or whole. */
  progress: number | null;
  target: boolean;
  run: Run;
  view: ListView;
  handle: ReactNode;
  move: QueueMove;
}) {
  return (
    <QueueItem
      item={fileView(file, origin, progress)}
      view={view}
      target={target}
      handle={handle}
      move={move}
      onAction={(action) => run(() => itemAction(file.id, action))}
      onRead={(id) => run(() => readMessage(id))}
    />
  );
}
