import Box from '@mui/material/Box';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';

export const DEFAULT_QUEUE_PRIORITY = 5;
export const QUEUE_PRIORITIES = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** The shared priority selector for queue creation forms (docs/extension/queues.md, section 3). */
export function QueuePriorityField({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <TextField
      select
      size="small"
      label="Приоритет"
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
      sx={{ minWidth: 105 }}
    >
      {QUEUE_PRIORITIES.map((priority) => (
        <MenuItem key={priority} value={priority}>
          <QueuePriorityBadge value={priority} />
        </MenuItem>
      ))}
    </TextField>
  );
}

/** A group's priority in the palette used by the status filters. */
export function QueuePriorityBadge({ value }: { value: number }) {
  const color = value <= 2 ? 'error' : value >= 8 ? 'success' : value === 5 ? null : 'warning';
  return (
    <Box
      component="span"
      title={`Приоритет ${value}`}
      aria-label={`Приоритет ${value}`}
      sx={(theme) => {
        const palette = (theme.vars ?? theme).palette;
        return {
          display: 'inline-grid',
          placeItems: 'center',
          borderRadius: '50%',
          minWidth: 20,
          height: 20,
          fontSize: '0.75rem',
          fontVariantNumeric: 'tabular-nums',
          bgcolor: color ? theme.alpha(palette[color].main, 0.16) : palette.action.hover,
          color: color ? palette[color].main : palette.text.secondary,
        };
      }}
    >
      {value}
    </Box>
  );
}
