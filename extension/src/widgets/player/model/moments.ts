import type { Moment } from '@/entities/watch';

/** A click or a hover this close to a moment on the screen means the moment (docs/extension/pages/player.md, 3.1). */
export const SNAP_PX = 16;

/** The moments drawn on the map: the ones past the end of the video are not drawn (section 3.1). */
export function drawnMoments(moments: readonly Moment[], length: number): Moment[] {
  return moments.filter((moment) => moment.seconds <= length);
}

/** The moment nearest to the place, if it is within SNAP_PX on a map `width` px wide; else null. */
export function nearMoment(moments: readonly Moment[], seconds: number, length: number, width: number): Moment | null {
  if (length <= 0 || width <= 0) return null;
  const pxPerSecond = width / length;
  let best: Moment | null = null;
  for (const moment of drawnMoments(moments, length)) {
    const distance = Math.abs(moment.seconds - seconds) * pxPerSecond;
    if (distance <= SNAP_PX && (!best || distance < Math.abs(best.seconds - seconds) * pxPerSecond)) best = moment;
  }
  return best;
}

const INVALID_TEXTS: Record<string, string> = {
  seconds_over_59: 'секунд больше 59',
  minutes_over_59: 'минут больше 59',
  past_end: 'дальше конца видео',
};

/** What is wrong with an invalid moment, in words (section 3.2). */
export function invalidText(invalid: string | null | undefined): string | null {
  return invalid ? (INVALID_TEXTS[invalid] ?? invalid) : null;
}
