import Pause from '@mui/icons-material/PauseCircleOutlined';
import Play from '@mui/icons-material/PlayCircleOutlined';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import type { LocalServiceSchemas } from '@/shared/api';
import { FILTER_TITLES, QUEUE_FILTERS, type QueueFilter } from '../model/address';

/** Components shared by "Download queue" and "Compression queue" (docs/extension/queues.md, section 1). */

export type QueuePause = LocalServiceSchemas['PauseModel'];
export type QueueCountersValue = LocalServiceSchemas['CountersModel'];
/** What a counter counts; the same value is `kind` of `…/items/next`. */
export type CounterKind = 'decision' | 'unread' | 'errors';

/** Reasons the whole queue is paused (tidy-reel/docs/recompress.md, section 6.3). */
const PAUSE_REASONS: Record<string, string> = {
  user: 'Пауза',
  no_space: 'Кончилось место',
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
}: {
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
          label={pause ? (PAUSE_REASONS[pause.reason] ?? pause.reason) : 'Идёт'}
        />
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
          {remaining}
        </Typography>
        <PauseButton paused={!!pause} onClick={() => onPause(!pause)} />
      </Stack>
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
        <Chip key={c.kind} color={c.color} label={`${c.label}: ${counters[c.field]}`} onClick={() => onJump(c.kind)} />
      ))}
    </Stack>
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
  counts,
  value,
  onChange,
}: {
  counts: Record<string, number> | undefined;
  value: readonly QueueFilter[];
  onChange: (filters: QueueFilter[]) => void;
}) {
  return (
    <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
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
          onChange={(_, next: QueueFilter[]) => onChange(QUEUE_FILTERS.filter((f) => next.includes(f)))}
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

/** Keep the common status and filters visible above either queue (queues.md). */
export function Queue({ controls, children }: { controls: ReactNode; children: ReactNode }) {
  return (
    <Stack spacing={1}>
      <Stack spacing={0.75} sx={{ position: 'sticky', top: 68, zIndex: 3, bgcolor: 'background.default', py: 0.75 }}>
        {controls}
      </Stack>
      {children}
    </Stack>
  );
}

/** The same control pauses a queue or a group. */
export function PauseButton({ paused, onClick }: { paused: boolean; onClick: () => void }) {
  const label = paused ? 'Продолжить' : 'Пауза';
  return (
    <Tooltip title={label}>
      <IconButton size="small" aria-label={label} onClick={onClick}>
        {paused ? <Play /> : <Pause />}
      </IconButton>
    </Tooltip>
  );
}
