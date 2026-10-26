import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import type { ReactNode } from 'react';

/**
 * While Tidy Reel does not answer (docs/extension/technologies.md, section 2.6.1): the last snapshot
 * stays on the screen, dimmed and without working buttons, with the bar "Tidy Reel is not running".
 * Nothing reloads: when the service is back, the page connects again by itself and the content wakes up.
 */
export function ServiceDown({ online, children }: { online: boolean; children: ReactNode }) {
  if (online) return <>{children}</>;
  return (
    <Box>
      <Alert severity="warning">Tidy Reel не запущен</Alert>
      <Box sx={{ opacity: 0.5, pointerEvents: 'none' }}>{children}</Box>
    </Box>
  );
}
