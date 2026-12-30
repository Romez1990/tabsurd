import Pause from '@mui/icons-material/PauseCircleOutlined';
import Play from '@mui/icons-material/PlayCircleOutlined';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import FormControlLabel from '@mui/material/FormControlLabel';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import type { LocalServiceSchemas } from '@/shared/api';
import { AsyncButton, AsyncIconButton, usePendingAction } from '@/shared/ui';
import { FILTER_TITLES, QUEUE_FILTERS, type QueueFilter } from '../model/address';
import { formatSize } from '../model/format';

/** Components shared by "Download queue" and "Compression queue" (docs/extension/queues.md, section 1). */

export type QueuePause = LocalServiceSchemas['PauseModel'];
export type QueueCountersValue = LocalServiceSchemas['CountersModel'];
/** What a counter counts; the same value is `kind` of `…/items/next`. */
export type CounterKind = 'decision' | 'unread' | 'errors';

/** Reasons the whole queue is paused (tidy-reel/docs/recompress.md, section 6.3). */
const PAUSE_REASONS: Record<string, string> = {
  user: 'Пауза',
  error: 'Ошибка у видео',
  need_cookies: 'Нужны куки',
};

const COUNTERS: {
  kind: CounterKind;
  field: keyof QueueCountersValue;
  label: string;
  color: 'warning' | 'info' | 'error';
}[] = [
  { kind: 'decision', field: 'decisions', label: 'Нужно решение', color: 'warning' },
  { kind: 'unread', field: 'unread', label: 'Сообщения', color: 'info' },
  { kind: 'errors', field: 'errors', label: 'Ошибки', color: 'error' },
];

/** Queue panel: running or paused and why, "Pause" and "Resume", how much is left. */
export function QueuePanel({
  pause,
  remaining,
  onPause,
  freezes = [],
  onRunOnce,
}: {
  freezes: LocalServiceSchemas['Freeze'][] | undefined;
  onRunOnce: (token: string) => void;
  pause: QueuePause | null;
  remaining: string;
  onPause: (paused: boolean) => void;
}) {
  return (
    <Paper variant="outlined" sx={{ px: 2, py: 1 }}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <Chip
          size="small"
          color={pause ? (pause.reason === 'user' ? 'default' : 'warning') : 'primary'}
          label={pause ? (PAUSE_REASONS[pause.reason] ?? pause.reason) : freezes.length ? 'Ожидание места' : 'Идёт'}
        />
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
          {remaining}
        </Typography>
        <PauseButton paused={!!pause} onClick={() => onPause(!pause)} />
      </Stack>
      {pause?.reason !== 'user' && freezes.length > 0 && (
        <Stack spacing={1} sx={{ mt: 1 }} role="status">
          {freezes.map((freeze) => (
            <Typography key={freeze.token} variant="body2">
              {freeze.operation === 'download' ? 'Скачивание заморожено' : 'Сжатие заморожено'}. На диске {freeze.drive}{' '}
              свободно {formatSize(freeze.free_bytes)}, требуется {formatSize(freeze.required_bytes)}
            </Typography>
          ))}
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            {freezes.map((freeze) => (
              <AsyncButton key={freeze.token} size="small" variant="outlined" onClick={() => onRunOnce(freeze.token)}>
                {freeze.operation === 'download' ? 'Скачать одно видео' : 'Сжать одно видео'}
              </AsyncButton>
            ))}
          </Stack>
        </Stack>
      )}
    </Paper>
  );
}

/** Counters in the top right corner, visible while scrolling; hidden at zero. A click goes to the next video. */
export function QueueCounters({
  counters,
  onJump,
}: {
  counters: QueueCountersValue;
  onJump: (kind: CounterKind) => void;
}) {
  const shown = COUNTERS.filter((c) => counters[c.field] > 0);
  if (!shown.length) return null;
  return (
    <Stack direction="row" spacing={1} sx={{ alignSelf: 'flex-end' }}>
      {shown.map((c) => (
        <Counter key={c.kind} counter={c} value={counters[c.field]} onJump={onJump} />
      ))}
    </Stack>
  );
}

function Counter({
  counter,
  value,
  onJump,
}: {
  counter: (typeof COUNTERS)[number];
  value: number;
  onJump: (kind: CounterKind) => void;
}) {
  const { pending, slow, run } = usePendingAction();
  return (
    <Chip
      color={counter.color}
      label={`${counter.label}: ${value}`}
      disabled={pending}
      aria-busy={pending}
      onClick={() => run(() => onJump(counter.kind))}
      sx={{ position: 'relative' }}
      slotProps={{ label: { sx: { opacity: slow ? 0 : 1 } } }}
      {...(slow && { icon: <CircularProgress color="inherit" size={16} sx={{ position: 'absolute' }} /> })}
    />
  );
}

/** The colour of a filter button by its meaning (docs/extension/queues.md, section 7): the pause and "needs a decision" share one. */
const FILTER_COLORS: Record<QueueFilter, 'primary' | 'warning' | 'info' | 'error' | 'success' | 'secondary' | 'grey'> =
  {
    working: 'primary',
    paused: 'warning',
    queued: 'secondary',
    cancelled: 'grey',
    original_waiting: 'warning',
    decision: 'warning',
    unread: 'info',
    errors: 'error',
    done: 'success',
  };

/** Queue filters, several allowed; clearing all shows every task. Each button has the colour of its meaning. */
export function QueueFilters({
  loading,
  counts,
  value,
  onChange,
}: {
  loading: boolean;
  counts: Record<string, number> | undefined;
  value: readonly QueueFilter[];
  onChange: (filters: QueueFilter[], started: number) => void;
}) {
  return (
    <Stack useFlexGap spacing={0.5} sx={{ alignItems: 'flex-start', position: 'relative', pr: 3 }}>
      {loading && (
        <CircularProgress size={16} aria-label="Обновление очереди" sx={{ position: 'absolute', right: 0, top: 8 }} />
      )}
      {(
        [
          ['working', 'queued', 'paused', 'cancelled', 'done'],
          ['original_waiting', 'decision', 'unread', 'errors'],
        ] as const
      ).map((row) => (
        <ToggleButtonGroup
          key={row[0]}
          size="small"
          sx={{ flexWrap: 'wrap' }}
          value={value}
          onChange={(event, next: QueueFilter[]) =>
            onChange(
              QUEUE_FILTERS.filter((f) => next.includes(f)),
              event.timeStamp,
            )
          }
        >
          {row.map((f) => (
            <ToggleButton
              key={f}
              value={f}
              sx={(theme) => {
                const palette = (theme.vars ?? theme).palette;
                const color = FILTER_COLORS[f];
                const tone =
                  color === 'grey' ? { main: palette.grey[500], contrastText: palette.common.black } : palette[color];
                return {
                  color: tone.main,
                  borderColor: tone.main,
                  '&.Mui-selected, &.Mui-selected:hover': { color: tone.contrastText, bgcolor: tone.main },
                  '&:hover': { bgcolor: `color-mix(in srgb, ${tone.main} 12%, transparent)` },
                };
              }}
            >
              {FILTER_TITLES[f]} · {counts?.[f] ?? 0}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      ))}
    </Stack>
  );
}

/** Bottom of the form for creating a queue group. */
export function CreateFooter({
  paused,
  onPaused,
  children,
}: {
  paused: boolean;
  onPaused: (paused: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
      <GroupPauseBox paused={paused} onPaused={onPaused} />
      {children}
    </Stack>
  );
}

/** Set the initial pause state of the group (docs/extension/queues.md, section 2). */
function GroupPauseBox({ paused, onPaused }: { paused: boolean; onPaused: (paused: boolean) => void }) {
  return (
    <FormControlLabel
      control={<Checkbox size="small" checked={paused} onChange={(_, value) => onPaused(value)} />}
      label="Поставить на паузу"
    />
  );
}

/** The same control pauses a queue or a group. */
export function PauseButton({ paused, onClick }: { paused: boolean; onClick: () => void }) {
  const label = paused ? 'Продолжить' : 'Пауза';
  return (
    <Tooltip title={label}>
      <AsyncIconButton size="small" aria-label={label} onClick={onClick}>
        {paused ? <Play /> : <Pause />}
      </AsyncIconButton>
    </Tooltip>
  );
}
