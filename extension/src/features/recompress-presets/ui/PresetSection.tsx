import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useEffect, useState } from 'react';
import type { RunPreset } from '@/shared/api';
import { hostOf } from '@/shared/lib';
import { loadPresets, type Preset } from '../api/presets';
import { mergedFields, type PresetFields } from '../model/fields';
import { PresetFieldsEditor } from './PresetFieldsEditor';

/** The empty choice of the select (an empty value is how MUI shows `null`). */
const NONE = '';

/**
 * The compression preset of a run, folded into one line (docs/extension/queues.md, section 1): the same in the
 * download form, the subscription, «Перескачивание» and a compression job. `bySite` — the empty choice is the preset of the
 * site of each video (downloads); otherwise it is «По умолчанию» (compression). `url` names the site, if known.
 */
export function PresetSection({
  presets: supplied,
  value,
  onChange,
  bySite,
  videos,
  url,
}: {
  presets?: Preset[] | undefined;
  value: RunPreset;
  onChange: (value: RunPreset) => void;
  bySite: boolean;
  videos?: { id: number; path: string; token: string }[] | undefined;
  url?: string | undefined;
}) {
  const presets = usePresets(supplied);
  const [open, setOpen] = useState(false);

  if (presets.length === 0) return null;
  const defaults = presets.find((p) => p.is_default);
  const chosen = presets.find((p) => p.id === value.preset_id);
  const layer = chosen ?? (bySite && url ? sitePreset(presets, url) : undefined);
  const base = mergedFields(defaults?.fields ?? {}, layer?.is_default ? undefined : layer?.fields);
  const edits = value.preset_edits ?? {};
  const name = layer?.name ?? defaults?.name ?? '';
  const setEdits = (fields: PresetFields) =>
    onChange({ ...value, preset_edits: Object.keys(fields).length ? fields : null });
  return (
    <Stack spacing={1}>
      <Button size="small" sx={{ alignSelf: 'flex-start', textTransform: 'none' }} onClick={() => setOpen((o) => !o)}>
        Сжатие: пресет «{name}»{chosen === undefined && bySite ? ' (по сайту)' : ''}
        {{ ...base, ...edits }.crop_borders && ' · обрезать неподвижные рамки'} {open ? '▴' : '▾'}
      </Button>
      <Collapse in={open} unmountOnExit>
        <Stack spacing={1}>
          <TextField
            select
            size="small"
            label="Пресет"
            value={chosen?.id ?? NONE}
            onChange={(e) => onChange({ ...value, preset_id: e.target.value === NONE ? null : Number(e.target.value) })}
            sx={{ maxWidth: 320 }}
          >
            <MenuItem value={NONE}>{bySite ? 'По сайту' : 'По умолчанию'}</MenuItem>
            {presets
              .filter((p) => bySite || !p.is_default)
              .map((p) => (
                <MenuItem key={p.id} value={p.id}>
                  {p.name}
                </MenuItem>
              ))}
          </TextField>
          <Typography variant="body2" color="text.secondary">
            Изменённое поле — своё значение на этот раз
          </Typography>
          <PresetFieldsEditor
            videos={videos}
            fields={edits}
            base={base}
            baseCaption={`как в пресете «${name}»`}
            onChange={setEdits}
          />
        </Stack>
      </Collapse>
    </Stack>
  );
}

/** The presets of the service; empty while loading or when it does not answer (the section hides). */
export function usePresets(supplied?: Preset[]): Preset[] {
  const [presets, setPresets] = useState<Preset[]>([]);
  useEffect(() => {
    if (supplied) return;
    void loadPresets()
      .then(setPresets)
      .catch((e: unknown) => {
        console.error(e);
        setPresets([]);
      });
  }, [supplied]);
  return supplied ?? presets;
}

/** Site preset by address: the site label appears in the domain (YouTube for youtube.com). */
function sitePreset(presets: readonly Preset[], url: string): Preset | undefined {
  const host = hostOf(url).toLowerCase();
  return presets.find((p) => !p.is_default && p.sites.some((label) => host.includes(label.toLowerCase())));
}
