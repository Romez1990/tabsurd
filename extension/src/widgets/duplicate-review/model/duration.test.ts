import { expect, it } from 'vitest';
import { durationColor } from './duration';

it('compares displayed seconds without the recommendation tolerance', () => {
  expect(durationColor(28, [28, 28.49, null])).toBe('text.secondary');
  expect(durationColor(28.49, [28.49, 28.5])).toBe('error.main');
  expect(durationColor(45, [28, 45, 45.1])).toBe('success.main');
});
