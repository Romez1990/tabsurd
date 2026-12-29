import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import RepeatIcon from '@mui/icons-material/Repeat';
import RepeatOneIcon from '@mui/icons-material/RepeatOne';
import Tooltip from '@mui/material/Tooltip';
import { createContext, useContext } from 'react';
import type { PlaybackQueue, QueueCommand } from '@/entities/watch';
import { AsyncIconButton } from '@/shared/ui';

export const QueueModes = createContext<{
  snapshot: PlaybackQueue | undefined;
  act: (command: QueueCommand) => Promise<void>;
} | null>(null);

export function ModeButtons() {
  const modes = useContext(QueueModes);
  if (!modes?.snapshot) return null;
  const reverse = modes.snapshot.direction === -1;
  const repeat = modes.snapshot.repeat ?? 'none';
  const direction = reverse ? 'Направление снизу вверх' : 'Направление сверху вниз';
  const label = { none: 'Повтор выключен', all: 'Повтор источника', one: 'Повтор видео' }[repeat];
  return (
    <>
      <Tooltip title={direction}>
        <AsyncIconButton
          aria-label={direction}
          aria-pressed={reverse}
          onClick={() => modes.act({ action: 'reverse', entry_id: '' })}
        >
          <ArrowDownwardIcon
            sx={{ transform: reverse ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 200ms' }}
          />
        </AsyncIconButton>
      </Tooltip>
      <Tooltip title={label}>
        <AsyncIconButton
          aria-label={label}
          aria-pressed={repeat !== 'none'}
          color={repeat === 'none' ? 'default' : 'primary'}
          onClick={() => modes.act({ action: 'cycle_repeat', entry_id: '' })}
        >
          {repeat === 'one' ? <RepeatOneIcon /> : <RepeatIcon />}
        </AsyncIconButton>
      </Tooltip>
    </>
  );
}
