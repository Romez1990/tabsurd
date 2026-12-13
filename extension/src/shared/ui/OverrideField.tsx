import Checkbox from '@mui/material/Checkbox';
import Stack from '@mui/material/Stack';
import type { ReactNode } from 'react';

/** Inactive fields remain editable. Their own change handler activates the override. */
export function OverrideField({
  enabled,
  label,
  toggle,
  children,
}: {
  enabled: boolean;
  label: string;
  toggle: (value: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Stack direction="row" sx={{ alignItems: 'center' }} spacing={1}>
      <Checkbox
        checked={enabled}
        onChange={(_, on) => toggle(on)}
        slotProps={{ input: { 'aria-label': `Применить поле ${label}` } }}
      />
      <Stack
        direction="row"
        sx={{ flex: 1, minWidth: 0, alignItems: 'center', opacity: enabled ? 1 : 0.65 }}
        spacing={1}
      >
        {children}
      </Stack>
    </Stack>
  );
}
