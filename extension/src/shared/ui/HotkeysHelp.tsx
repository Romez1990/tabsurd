import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { Hotkey } from '@/shared/lib';

/** The cheat sheet of the keys of the page, opened by `?` (docs/extension/hotkeys.md, section 2). */
export function HotkeysHelp({
  hotkeys,
  open,
  onClose,
}: {
  hotkeys: readonly Hotkey[];
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose}>
      <DialogTitle>Клавиши страницы</DialogTitle>
      <DialogContent>
        <Stack spacing={0.5}>
          {hotkeys
            .filter((h) => !h.secondary)
            .map((h) => (
              <Stack key={h.shown} direction="row" spacing={2}>
                <Typography sx={{ width: 120, fontFamily: 'monospace' }}>{h.shown}</Typography>
                <Typography>{h.label}</Typography>
              </Stack>
            ))}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Закрыть</Button>
      </DialogActions>
    </Dialog>
  );
}
