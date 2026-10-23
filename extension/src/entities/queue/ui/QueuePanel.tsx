import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormHelperText from '@mui/material/FormHelperText';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import type { LocalServiceSchemas } from '@/shared/api';
import { FILTER_TITLES, QUEUE_FILTERS, type QueueFilter } from '../model/address';
import { type QueueState, startNote } from '../model/start';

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
        <Button size="small" variant="outlined" onClick={() => onPause(!pause)}>
          {pause ? 'Продолжить' : 'Пауза'}
        </Button>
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
    <Stack direction="row" spacing={1} sx={{ position: 'sticky', top: 72, zIndex: 2, alignSelf: 'flex-end' }}>
      {shown.map((c) => (
        <Chip key={c.kind} color={c.color} label={`${c.label}: ${counters[c.field]}`} onClick={() => onJump(c.kind)} />
      ))}
    </Stack>
  );
}

/** The colour of a filter button by its meaning (docs/extension/queues.md, section 7): the pause and "needs a decision" share one. */
const FILTER_COLORS: Record<QueueFilter, 'primary' | 'warning' | 'info' | 'error' | 'success'> = {
  active: 'primary',
  decision: 'warning',
  unread: 'info',
  errors: 'error',
  done: 'success',
};

/** Queue filters, several allowed; clearing all returns to "Active". Each button has the colour of its meaning. */
export function QueueFilters({
  value,
  onChange,
}: {
  value: readonly QueueFilter[];
  onChange: (filters: QueueFilter[]) => void;
}) {
  return (
    <ToggleButtonGroup
      size="small"
      value={value}
      onChange={(_, next: QueueFilter[]) => onChange(QUEUE_FILTERS.filter((f) => next.includes(f)))}
    >
      {QUEUE_FILTERS.map((f) => (
        <ToggleButton
          key={f}
          value={f}
          sx={(theme) => {
            const tone = (theme.vars ?? theme).palette[FILTER_COLORS[f]];
            return {
              color: tone.main,
              borderColor: tone.main,
              '&.Mui-selected, &.Mui-selected:hover': { color: tone.contrastText, bgcolor: tone.main },
              '&:hover': { bgcolor: `color-mix(in srgb, ${tone.main} 12%, transparent)` },
            };
          }}
        >
          {FILTER_TITLES[f]}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

/** Bottom of the create form: "Start the queue" (on by default) and the create button. */
export function CreateFooter({
  start,
  onStart,
  state,
  children,
}: {
  start: boolean;
  onStart: (start: boolean) => void;
  state: QueueState | null;
  children: ReactNode;
}) {
  return (
    <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
      {children}
      <StartQueueBox start={start} onStart={onStart} state={state} />
    </Stack>
  );
}

/** "Start the queue" with a line under it saying what happens now with the box off (docs/extension/queues.md, section 2). */
export function StartQueueBox({
  start,
  onStart,
  state,
}: {
  start: boolean;
  onStart: (start: boolean) => void;
  state: QueueState | null;
}) {
  const note = startNote(start, state);
  return (
    <Stack>
      <FormControlLabel
        control={<Checkbox size="small" checked={start} onChange={(_, v) => onStart(v)} />}
        label="Запустить очередь"
      />
      {note && <FormHelperText sx={{ mt: -0.5, ml: 4 }}>{note}</FormHelperText>}
    </Stack>
  );
}
