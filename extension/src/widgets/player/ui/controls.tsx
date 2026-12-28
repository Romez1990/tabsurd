import SkipNextIcon from '@mui/icons-material/SkipNext';
import SkipPreviousIcon from '@mui/icons-material/SkipPrevious';
import Tooltip from '@mui/material/Tooltip';
import type { Playing } from '@/entities/watch';
import { AsyncIconButton } from '@/shared/ui';

/** What the mini player and the panel do with the video: the seek and the steps. */
export interface PlayerControl {
  /** VLC always; a video of a tab only while its tab is open: the player never opens it again. */
  canSeek: boolean;
  seek: (seconds: number) => void;
  step: (direction: 'next' | 'previous') => void;
}

/** «Назад» and «Дальше» of VLC: always there, disabled when there is nowhere to go (player.md, section 2). */
export function StepButtons({
  playing,
  onStep,
}: {
  playing: Playing;
  onStep: (direction: 'next' | 'previous') => void;
}) {
  return (
    <>
      <Tooltip title="Назад">
        <span>
          <AsyncIconButton
            size="small"
            aria-label="Назад"
            disabled={!playing.hasPrevious}
            onClick={() => onStep('previous')}
          >
            <SkipPreviousIcon fontSize="small" />
          </AsyncIconButton>
        </span>
      </Tooltip>
      <Tooltip title="Дальше">
        <span>
          <AsyncIconButton size="small" aria-label="Дальше" disabled={!playing.hasNext} onClick={() => onStep('next')}>
            <SkipNextIcon fontSize="small" />
          </AsyncIconButton>
        </span>
      </Tooltip>
    </>
  );
}
