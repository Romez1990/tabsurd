import { purple } from '@mui/material/colors';
import type { CSSObject, Theme } from '@mui/material/styles';
import type { QueueColor } from '../model/colors';

/** Own token for the state MUI has no colour for (docs/extension/queues.md, section 7). */
const WAITING_COLOR = purple[500];
/** How much of the colour the progress bar takes; the text is read over it. */
const FILL_PERCENT = 30;

/**
 * The look of a queue row: an edge of the colour of its state and, behind the text, a bar of the same colour that
 * fills the background from the left by `progress` (0–1). Not a separate indicator: the bar is the row itself.
 */
export function queueRowSx(color: QueueColor, progress: number | null): (theme: Theme) => CSSObject {
  return (theme) => {
    const palette = (theme.vars ?? theme).palette;
    const tones: Record<QueueColor, string> = {
      waiting: WAITING_COLOR,
      working: palette.primary.main,
      done: palette.success.main,
      paused: palette.warning.main,
      keeping: palette.warning.main,
      error: palette.error.main,
      cancelled: palette.grey[500],
    };
    const tone = tones[color];
    const percent = Math.round(Math.min(1, Math.max(0, progress ?? 0)) * 100);
    return {
      borderLeft: `4px solid ${tone}`,
      borderRadius: 1,
      backgroundImage:
        percent > 0
          ? `linear-gradient(to right, color-mix(in srgb, ${tone} ${FILL_PERCENT}%, transparent) ${percent}%, transparent ${percent}%)`
          : undefined,
    };
  };
}
