import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useEffect, useState } from 'react';
import {
  listPresets,
  mergedFields,
  type Preset,
  type PresetFields,
  PresetFieldsEditor,
} from '@/features/recompress-presets';
import { hostOf } from '@/shared/lib';

/**
 * The compression preset of the form, folded into one line (docs/extension/pages/downloads.md, section 0): the preset
 * of the site and the edits for this time (or, for a subscription, for all its checks).
 */
export function PresetSection({
  url,
  edits,
  onChange,
}: {
  url: string;
  edits: PresetFields;
  onChange: (edits: PresetFields) => void;
}) {
  const [presets, setPresets] = useState<Preset[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    void listPresets()
      .then((r) => setPresets(r.presets))
      .catch((e: unknown) => {
        console.error(e);
        setPresets([]);
      });
  }, []);

  if (presets.length === 0) return null;
  const site = sitePreset(presets, url);
  const base = mergedFields(presets.find((p) => p.is_default)?.fields ?? {}, site?.fields);
  const isCropped = { ...base, ...edits }.crop_borders;
  return (
    <Stack spacing={1}>
      <Button size="small" sx={{ alignSelf: 'flex-start', textTransform: 'none' }} onClick={() => setOpen((o) => !o)}>
        Сжатие: {site ? `пресет «${site.name}»` : '«По умолчанию»'}
        {isCropped && ' · обрезать неподвижные рамки'} {open ? '▴' : '▾'}
      </Button>
      <Collapse in={open} unmountOnExit>
        <Typography variant="body2" color="text.secondary">
          Изменённое поле — своё значение на этот раз
        </Typography>
        <PresetFieldsEditor
          fields={edits}
          base={base}
          baseCaption={site ? `как в пресете «${site.name}»` : 'как в «По умолчанию»'}
          onChange={onChange}
        />
      </Collapse>
    </Stack>
  );
}

/** Site preset by address: the site label appears in the domain (YouTube for youtube.com). */
function sitePreset(presets: readonly Preset[], url: string): Preset | undefined {
  const host = hostOf(url).toLowerCase();
  return presets.find((p) => !p.is_default && p.sites.some((label) => host.includes(label.toLowerCase())));
}
