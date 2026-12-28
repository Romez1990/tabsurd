import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';

export type ChannelMode = 'download' | 'subscribe';

/**
 * The buttons of a channel (docs/extension/pages/downloads.md, section 0.1): the switch "Download" / "Subscribe", "Only
 * new" in the second mode, the priority and the initial pause of the group in both, and the one action button named
 * after the mode.
 */
export function ChannelActions({
  mode,
  onMode,
  onlyNew,
  onOnlyNew,
  disabled,
  submission,
  onSubmit,
}: {
  mode: ChannelMode;
  onMode: (mode: ChannelMode) => void;
  onlyNew: boolean;
  onOnlyNew: (onlyNew: boolean) => void;
  disabled: boolean;
  submission: { pending: boolean; slow: boolean };
  onSubmit: () => void;
}) {
  return (
    <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
      <ToggleButtonGroup
        size="small"
        exclusive
        value={mode}
        onChange={(_, value: ChannelMode | null) => value && onMode(value)}
      >
        <ToggleButton value="download">Скачать</ToggleButton>
        <ToggleButton value="subscribe">Подписаться</ToggleButton>
      </ToggleButtonGroup>
      <Button
        aria-busy={submission.pending}
        loading={submission.slow}
        variant="contained"
        disabled={disabled}
        onClick={onSubmit}
      >
        {mode === 'download' ? 'Скачать канал' : 'Подписаться'}
      </Button>
      {mode === 'subscribe' && (
        <FormControlLabel
          control={<Checkbox size="small" checked={onlyNew} onChange={(_, value) => onOnlyNew(value)} />}
          label="Только новое"
        />
      )}
    </Stack>
  );
}
