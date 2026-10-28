import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Stack from '@mui/material/Stack';
import { keyframes } from '@mui/material/styles';
import Tooltip from '@mui/material/Tooltip';
import { usePrimeTimeStatus, useServerStatus } from '@/shared/api';
import { type Lamp, type LampColor, primeTimeLamp, serverLamp } from '../model/lamps';

const LAMP_PX = 10;
const COLOR_TOKENS: Record<LampColor, string> = {
  green: 'success.main',
  yellow: 'warning.main',
  red: 'error.main',
  gray: 'action.disabled',
};
const blink = keyframes`50% { opacity: 0.25; }`;

/**
 * The three lamps at the right of the header (docs/extension/technologies.md, section 2.6.4): Tidy Reel,
 * Prime Time, the sync server. A click opens the settings, where the states are told in full.
 */
export function ServerLamps({ onOpenSettings }: { onOpenSettings: () => void }) {
  const local = useServerStatus('local');
  const primeTime = usePrimeTimeStatus();
  const lamps = [
    serverLamp('local', local),
    primeTimeLamp(local, primeTime),
    serverLamp('sync', useServerStatus('sync')),
  ];
  return (
    <ButtonBase onClick={onOpenSettings} aria-label="Состояние серверов" sx={{ borderRadius: 1, p: 0.5 }}>
      <Stack direction="row" spacing={0.75}>
        {lamps.map((lamp) => (
          <LampDot key={lamp.text} lamp={lamp} />
        ))}
      </Stack>
    </ButtonBase>
  );
}

function LampDot({ lamp }: { lamp: Lamp }) {
  return (
    <Tooltip title={lamp.text}>
      <Box
        sx={{
          width: LAMP_PX,
          height: LAMP_PX,
          borderRadius: '50%',
          bgcolor: COLOR_TOKENS[lamp.color],
          animation: lamp.isBlinking ? `${blink} 1s ease-in-out infinite` : undefined,
        }}
      />
    </Tooltip>
  );
}
