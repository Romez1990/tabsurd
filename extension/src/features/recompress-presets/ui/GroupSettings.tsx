import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import type { ReactNode } from 'react';
import { CreateFooter, QueuePriorityField } from '@/entities/queue';
import type { RunPreset } from '@/shared/api';
import type { Preset } from '../api/presets';
import type { PreviewVideo } from './PresetFieldsEditor';
import { PresetSection } from './PresetSection';

/** Settings shared by queue creation and subscriptions (docs/extension/queues.md, section 1). */
export function GroupSettings({
  presets,
  preset,
  onPreset,
  bySite,
  videos,
  url,
  keepOriginal,
  onKeepOriginal,
}: {
  presets?: Preset[] | undefined;
  preset: RunPreset;
  onPreset: (value: RunPreset) => void;
  bySite: boolean;
  videos?: PreviewVideo[] | undefined;
  url?: string | undefined;
  keepOriginal: boolean;
  onKeepOriginal: (value: boolean) => void;
}) {
  return (
    <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
      <PresetSection videos={videos} presets={presets} value={preset} onChange={onPreset} bySite={bySite} url={url} />
      <FormControlLabel
        control={<Checkbox size="small" checked={keepOriginal} onChange={(_, value) => onKeepOriginal(value)} />}
        label="Временно сохранить оригинал"
      />
    </Stack>
  );
}

/** The lower part of the shared settings, next to the form actions. */
export function GroupSettingsFooter({
  priority,
  onPriority,
  paused,
  onPaused,
  children,
}: {
  priority: number;
  onPriority: (value: number) => void;
  paused: boolean;
  onPaused: (value: boolean) => void;
  children: ReactNode;
}) {
  return (
    <CreateFooter paused={paused} onPaused={onPaused}>
      <QueuePriorityField value={priority} onChange={onPriority} />
      {children}
    </CreateFooter>
  );
}
