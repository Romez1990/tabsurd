import { expect, it } from 'vitest';
import { previewIndex, previewSeconds } from './preview-index';

it.each([
  ['0:00', 0],
  ['01:02', 1550],
  ['1:00:02', 90050],
  ['1:00:03', null],
  ['0:60', null],
  ['1:60:00', null],
  ['1:', null],
])('resolves preview time %s', (value, expected) => {
  expect(previewIndex('time', value, 25, 90050)).toBe(expected);
});

it.each(['', '-1', '2.5', '251', '1e2'])('rejects invalid frame %s', (value) => {
  expect(previewIndex('frame', value, 25, 250)).toBeNull();
});

it('accepts the last frame', () => {
  expect(previewIndex('frame', '250', 25, 250)).toBe(250);
});

it('rounds fractional frame rates', () => {
  expect(previewIndex('time', '0:10', 29.97, 300)).toBe(300);
});

it('keeps the selected second when its nearest frame starts early', () => {
  expect(previewSeconds(599, 29.97)).toBe(20);
  expect(previewSeconds(598, 29.97)).toBe(19);
});

it('seeks to a fractional second without rounding to whole seconds', () => {
  expect(previewIndex('time', '00:01.500', 30, 100)).toBe(45);
});
