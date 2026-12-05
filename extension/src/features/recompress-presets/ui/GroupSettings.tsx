import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import type { ReactNode } from 'react';
import { CreateFooter, QueuePriorityField } from '@/entities/queue';
import type { RunPreset } from '@/shared/api';
import { PresetSection } from './PresetSection';

/** Settings shared by queue creation and subscriptions (docs/extension/queues.md, section 1). */
export function GroupSettings({
  preset,
  onPreset,
  bySite,
  url,
  keepOriginal,
  onKeepOriginal,
}: {
  preset: RunPreset;
  onPreset: (value: RunPreset) => void;
  bySite: boolean;
  url?: string | undefined;
  keepOriginal: boolean;
  onKeepOriginal: (value: boolean) => void;
}) {
  return (
    <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
      <PresetSection value={preset} onChange={onPreset} bySite={bySite} url={url} />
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
