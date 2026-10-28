import { describe, expect, it } from 'vitest';
import { monthStart, periodTitle, shiftPeriod, weekStart } from './periods';

describe('periods of the digests', () => {
  it('starts a week on Wednesday at 6:00', () => {
    expect(weekStart(new Date(2026, 9, 29, 12))).toEqual(new Date(2026, 9, 28, 6)); // Thursday → Wednesday
    expect(weekStart(new Date(2026, 9, 28, 6))).toEqual(new Date(2026, 9, 28, 6));
  });

  it('keeps one at night on Wednesday in the week before', () => {
    expect(weekStart(new Date(2026, 9, 28, 1))).toEqual(new Date(2026, 9, 21, 6));
  });

  it('starts a month on the 1st at 6:00, one at night on the 1st is the month before', () => {
    expect(monthStart(new Date(2026, 9, 29))).toEqual(new Date(2026, 9, 1, 6));
    expect(monthStart(new Date(2026, 10, 1, 1))).toEqual(new Date(2026, 9, 1, 6));
  });

  it('moves by weeks and months and names them', () => {
    expect(shiftPeriod(new Date(2026, 9, 28, 6), 'week', -1)).toEqual(new Date(2026, 9, 21, 6));
    expect(shiftPeriod(new Date(2026, 11, 1, 6), 'month', 1)).toEqual(new Date(2027, 0, 1, 6));
    expect(periodTitle(new Date(2026, 9, 21, 6), 'week')).toBe('21.10–27.10');
  });
});
