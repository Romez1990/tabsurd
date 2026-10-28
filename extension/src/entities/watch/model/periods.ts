/**
 * The periods of the digests (docs/extension/pages/videos.md, section 1; tidy-reel/docs/Prime Time/watch_stats.md,
 * section 5.5): a week from Wednesday 6:00 to the next Wednesday 6:00, a month from the 1st 6:00. Days of viewing
 * begin at 6:00, in the time of this computer.
 */
const DAY_STARTS_AT_HOUR = 6;
const WEDNESDAY = 3;

/** The start of the week of viewing that holds the moment. */
export function weekStart(moment: Date): Date {
  const start = new Date(moment);
  start.setHours(DAY_STARTS_AT_HOUR, 0, 0, 0);
  if (start > moment) start.setDate(start.getDate() - 1);
  start.setDate(start.getDate() - ((start.getDay() - WEDNESDAY + 7) % 7));
  return start;
}

/** The start of the month of viewing that holds the moment. */
export function monthStart(moment: Date): Date {
  const start = new Date(moment.getFullYear(), moment.getMonth(), 1, DAY_STARTS_AT_HOUR);
  if (start > moment) start.setMonth(start.getMonth() - 1);
  return start;
}

/** The start of the period before or after: `steps` weeks or months away. */
export function shiftPeriod(start: Date, period: 'week' | 'month', steps: number): Date {
  const next = new Date(start);
  if (period === 'week') next.setDate(next.getDate() + 7 * steps);
  else next.setMonth(next.getMonth() + steps);
  return next;
}

/** "21.10–27.10" for a week, "октябрь 2026" for a month. */
export function periodTitle(start: Date, period: 'week' | 'month'): string {
  if (period === 'month') return start.toLocaleDateString('ru', { month: 'long', year: 'numeric' });
  const last = new Date(start);
  last.setDate(last.getDate() + 6);
  const day = (date: Date) => date.toLocaleDateString('ru', { day: '2-digit', month: '2-digit' });
  return `${day(start)}–${day(last)}`;
}
