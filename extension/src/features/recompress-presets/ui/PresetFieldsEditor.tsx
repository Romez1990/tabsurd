import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Slider from '@mui/material/Slider';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import { SMART_TIME_HINT, SmartHint } from '@/shared/ui';
import {
  describeStep,
  type FullPresetFields,
  type PresetFields,
  SLIDERS,
  type SliderDef,
  type SliderField,
  trimError,
} from '../model/fields';

/** Form order, the same for "Download", "Compression queue" and settings (docs/extension/queues.md, section 1). */
const ORDER: SliderField[] = ['resolution', 'crf', 'fps', 'speed', 'opus_kbps', 'grain'];
const ORDERED = ORDER.map((field) => SLIDERS.find((s) => s.field === field)!);

/** Width of the column with "Reset" or the caption of an unset field, so the fields line up. */
const OWN_COLUMN_WIDTH = 190;

/**
 * Preset fields (tidy-reel/docs/recompress.md, section 2; docs/extension/pages/settings.md). `base` is what an unset
 * field takes: such a field is faded with the caption `baseCaption`; any change sets it, "Reset" unsets it again.
 * The same editor is used in the "Download" window and the "Compression queue" for one-time edits.
 */
export function PresetFieldsEditor({
  fields,
  base,
  baseCaption = 'как в «По умолчанию»',
  onChange,
}: {
  fields: PresetFields;
  /** None means "Default" is being edited: it sets every field. */
  base?: FullPresetFields | undefined;
  baseCaption?: string;
  onChange: (fields: PresetFields) => void;
}) {
  const full = { ...base, ...fields } as FullPresetFields;
  const set = (changed: PresetFields) => onChange({ ...fields, ...changed });
  const reset = (key: keyof PresetFields) => {
    const next = { ...fields };
    delete next[key];
    onChange(next);
  };
  const disabled = !full.enabled;
  const own = (key: keyof PresetFields, children: ReactNode) =>
    base ? (
      <OwnField isSet={key in fields} caption={baseCaption} onReset={() => reset(key)}>
        {children}
      </OwnField>
    ) : (
      children
    );

  return (
    <Stack spacing={2}>
      {own(
        'enabled',
        <FormControlLabel
          control={<Checkbox checked={full.enabled} onChange={(_, on) => set({ enabled: on })} />}
          label="Сжимать"
        />,
      )}
      {ORDERED.map((def) => (
        <Box key={def.field}>
          {own(
            def.field,
            <SliderRow
              def={def}
              value={full[def.field]}
              disabled={disabled}
              onChange={(v) => set({ [def.field]: v } as PresetFields)}
            />,
          )}
        </Box>
      ))}
      {own(
        'normalize',
        <FormControlLabel
          disabled={disabled}
          control={<Checkbox checked={full.normalize} onChange={(_, on) => set({ normalize: on })} />}
          label="Нормализовать звук (−14 LUFS)"
        />,
      )}
      {own(
        'crop_borders',
        <FormControlLabel
          disabled={disabled}
          control={<Checkbox checked={full.crop_borders} onChange={(_, on) => set({ crop_borders: on })} />}
          label="Обрезать неподвижные рамки"
        />,
      )}
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
        {own(
          'trim_start',
          <TrimField
            label="Обрезать начало"
            value={full.trim_start}
            end={false}
            disabled={disabled}
            onChange={(v) => set({ trim_start: v })}
          />,
        )}
        {own(
          'trim_end',
          <TrimField
            label="Обрезать конец"
            value={full.trim_end}
            end
            disabled={disabled}
            onChange={(v) => set({ trim_end: v })}
          />,
        )}
        <Box sx={{ pt: 2 }}>
          <SmartHint rows={SMART_TIME_HINT} />
        </Box>
      </Stack>
      {own(
        'bitrate_threshold',
        <TextField
          type="number"
          size="small"
          label="Порог битрейта, кбит/с"
          helperText="Сжимать, только если битрейт исходника выше. 0 — сжимать всё."
          disabled={disabled}
          value={Math.round(full.bitrate_threshold / 1000)}
          onChange={(e) => set({ bitrate_threshold: Math.max(0, Math.round(Number(e.target.value) || 0)) * 1000 })}
          sx={{ width: 320 }}
        />,
      )}
    </Stack>
  );
}

/** A field of a preset that may leave it unset: faded with the caption, or "Reset" once it is set. */
function OwnField({
  isSet,
  caption,
  onReset,
  children,
}: {
  isSet: boolean;
  caption: string;
  onReset: () => void;
  children: ReactNode;
}) {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flex: 1 }}>
      <Box sx={{ flex: 1, opacity: isSet ? 1 : 0.5 }}>{children}</Box>
      <Box sx={{ width: OWN_COLUMN_WIDTH, flexShrink: 0 }}>
        {isSet ? (
          <Button size="small" onClick={onReset}>
            Сбросить
          </Button>
        ) : (
          <Typography variant="caption" color="text.secondary">
            {caption}
          </Typography>
        )}
      </Box>
    </Stack>
  );
}

function SliderRow({
  def,
  value,
  disabled,
  onChange,
}: {
  def: SliderDef;
  value: number;
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  const index = Math.max(
    0,
    def.steps.findIndex((s) => s.value === value),
  );
  const step = def.steps[index]!;
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <Box sx={{ width: 200, flexShrink: 0 }}>
        <Tooltip title={def.hint ?? ''}>
          <Typography variant="body2">{def.title}</Typography>
        </Tooltip>
      </Box>
      <Slider
        disabled={disabled}
        min={0}
        max={def.steps.length - 1}
        step={1}
        marks
        value={index}
        onChange={(_, i) => onChange(def.steps[i as number]!.value)}
        valueLabelDisplay="auto"
        valueLabelFormat={(i) => def.steps[i]!.label}
        sx={{ flex: 1 }}
      />
      <Typography variant="body2" color="text.secondary" sx={{ width: 260, flexShrink: 0 }}>
        {step.label} · {describeStep(def, step)}
      </Typography>
    </Stack>
  );
}

function TrimField({
  label,
  value,
  end,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  end: boolean;
  disabled: boolean;
  onChange: (v: string) => void;
}) {
  const error = trimError(value, end);
  return (
    <TextField
      size="small"
      label={label}
      placeholder={end ? '-94f, -10.25, 3:40.5' : '94f, 12.5, 0:12.5'}
      value={value}
      disabled={disabled}
      error={Boolean(error)}
      helperText={error || ' '}
      onChange={(e) => onChange(e.target.value)}
      sx={{ width: 220 }}
    />
  );
}
