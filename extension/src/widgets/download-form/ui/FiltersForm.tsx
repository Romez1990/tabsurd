import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import type { Filters } from '@/entities/download';

/** Which videos of a channel to take (tidy-reel/docs/downloader.md, section 6.1). */
export function FiltersForm({ filters, onChange }: { filters: Filters; onChange: (f: Filters) => void }) {
  const num = (v: string) => (v.trim() ? Number(v) : null);
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2">Фильтры</Typography>
      <Stack direction="row" spacing={1}>
        <TextField
          size="small"
          type="date"
          label="Опубликованы с"
          value={filters.date_from ?? ''}
          onChange={(e) => onChange({ ...filters, date_from: e.target.value || null })}
          slotProps={{ inputLabel: { shrink: true } }}
        />
        <TextField
          size="small"
          type="date"
          label="по"
          value={filters.date_to ?? ''}
          onChange={(e) => onChange({ ...filters, date_to: e.target.value || null })}
          slotProps={{ inputLabel: { shrink: true } }}
        />
      </Stack>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <TextField
          size="small"
          type="number"
          label="Видео с №"
          value={filters.number_from ?? ''}
          onChange={(e) => onChange({ ...filters, number_from: num(e.target.value) })}
          sx={{ width: 140 }}
        />
        <TextField
          size="small"
          type="number"
          label="по №"
          value={filters.number_to ?? ''}
          onChange={(e) => onChange({ ...filters, number_to: num(e.target.value) })}
          sx={{ width: 140 }}
        />
        <ToggleButtonGroup
          size="small"
          exclusive
          value={filters.from_end ? 'end' : 'start'}
          onChange={(_, v: string | null) => v && onChange({ ...filters, from_end: v === 'end' })}
        >
          <ToggleButton value="start">с начала (от старых)</ToggleButton>
          <ToggleButton value="end">с конца (от новых)</ToggleButton>
        </ToggleButtonGroup>
      </Stack>
      <Stack direction="row" spacing={1}>
        <TextField
          size="small"
          type="number"
          label="Длительность от, мин"
          value={filters.min_duration ? filters.min_duration / 60 : ''}
          onChange={(e) => onChange({ ...filters, min_duration: e.target.value ? Number(e.target.value) * 60 : null })}
          sx={{ width: 200 }}
        />
        <TextField
          size="small"
          type="number"
          label="до, мин"
          value={filters.max_duration ? filters.max_duration / 60 : ''}
          onChange={(e) => onChange({ ...filters, max_duration: e.target.value ? Number(e.target.value) * 60 : null })}
          sx={{ width: 140 }}
        />
      </Stack>
      <Stack spacing={0.5}>
        <FormControlLabel
          control={
            <Checkbox
              size="small"
              checked={filters.music_only}
              onChange={(_, on) =>
                onChange({ ...filters, music_only: on, keep_no_music: on ? filters.keep_no_music : false })
              }
            />
          }
          label="Только с музыкой"
        />
        <FormControlLabel
          sx={{ pl: 3 }}
          disabled={!filters.music_only}
          control={
            <Checkbox
              size="small"
              checked={filters.music_only && filters.keep_no_music}
              onChange={(_, on) => onChange({ ...filters, keep_no_music: on })}
            />
          }
          label="Сохранять видео без музыки отдельно"
        />
        <FormControlLabel
          control={
            <Checkbox
              size="small"
              checked={filters.auto_duplicates}
              onChange={(_, on) => onChange({ ...filters, auto_duplicates: on })}
            />
          }
          label="В корзину новые дубликаты"
          title="Объединять перезаливы при полном совпадении файла или совпадении более 90% кадров обоих видео"
        />
      </Stack>
    </Stack>
  );
}
