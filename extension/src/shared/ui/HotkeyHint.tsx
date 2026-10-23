import Typography from '@mui/material/Typography';
import type { Hotkey } from '@/shared/lib';

/** The reminder line under a list (docs/extension/hotkeys.md, section 3): `↑↓ J K выбор · Enter открыть · ? все клавиши`. */
export function HotkeyHint({ hotkeys }: { hotkeys: readonly Hotkey[] }) {
  const parts = [...hotkeys.filter((h) => !h.secondary).map((h) => `${h.shown} ${h.label}`), '? все клавиши'];
  return (
    <Typography variant="caption" color="text.secondary" sx={{ px: 1 }}>
      {parts.join(' · ')}
    </Typography>
  );
}
