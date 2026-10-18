import { describe, expect, it } from 'vitest';
import { todayFolderName } from './ChannelTarget';

describe('the folder of the day inside All', () => {
  it('is the local date with two-digit month and day', () => {
    expect(todayFolderName(new Date(2026, 9, 18, 23, 59))).toBe('2026-10-18');
    expect(todayFolderName(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});
