import FavoriteIcon from '@mui/icons-material/Favorite';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';
import Button from '@mui/material/Button';
import { pink } from '@mui/material/colors';
import Slider from '@mui/material/Slider';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useEffect, useState } from 'react';
import { formatSympathy } from '../model/format';
import { NEUTRAL_SYMPATHY } from '../model/sympathy';

/**
 * Sympathy to a video or a channel (tidy-reel/docs/Prime Time/watch_stats.md, section 5.2): a pink button with a
 * heart; not set — the slider comes by the button, set — it is seen at once.
 */
export function SympathyControl({
  label,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  value: number | null;
  onChange: (sympathy: number) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(value !== null);
  useEffect(() => {
    if (value !== null) setOpen(true);
  }, [value]);

  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0 }}>
      <Button
        size="small"
        variant={value === null ? 'outlined' : 'contained'}
        disabled={disabled}
        startIcon={value === null ? <FavoriteBorderIcon /> : <FavoriteIcon />}
        onClick={() => setOpen(true)}
        sx={{
          flexShrink: 0,
          textTransform: 'none',
          color: value === null ? pink[500] : 'common.white',
          borderColor: pink[300],
          bgcolor: value === null ? undefined : pink[500],
          '&:hover': { bgcolor: value === null ? pink[50] : pink[600], borderColor: pink[400] },
        }}
      >
        {label}
      </Button>
      {open && <SympathySlider label={label} value={value} onChange={onChange} disabled={disabled} />}
    </Stack>
  );
}

/** The pink slider from 0 to 10 with a step of 0.1 and its value; it is saved when the slider is let go. */
export function SympathySlider({
  label,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  value: number | null;
  onChange: (sympathy: number) => void;
  disabled?: boolean;
}) {
  const [shown, setShown] = useState(value ?? NEUTRAL_SYMPATHY);
  useEffect(() => {
    if (value !== null) setShown(value);
  }, [value]);

  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flex: 1, minWidth: 0 }}>
      <Slider
        size="small"
        min={0}
        max={10}
        step={0.1}
        value={shown}
        disabled={disabled}
        onChange={(_, next) => setShown(next as number)}
        onChangeCommitted={(_, next) => onChange(next as number)}
        aria-label={label}
        sx={{ color: pink[400], minWidth: 80 }}
      />
      <Typography variant="body2" sx={{ minWidth: 28, color: pink[600] }}>
        {formatSympathy(shown)}
      </Typography>
    </Stack>
  );
}
