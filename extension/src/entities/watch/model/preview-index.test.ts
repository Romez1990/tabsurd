import { expect, it } from 'vitest';
import { boundaryIndex, previewIndex, previewSeconds, previewTime } from './preview-index';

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
  expect(previewSeconds(598, 29.97)).toBeCloseTo(598 / 29.97, 6);
});

it('seeks to a fractional second without rounding to whole seconds', () => {
  expect(previewIndex('time', '00:01.500', 30, 100)).toBe(45);
});

it('keeps fractional positions after blur', () => {
  expect(previewTime(9, 10)).toBe('0:00.9');
  expect(previewTime(15, 10)).toBe('0:01.5');
  expect(previewIndex('time', previewTime(598, 29.97), 29.97, 600)).toBe(598);
});

it('shows the last included frame for an exclusive end', () => {
  expect(boundaryIndex('', true, 10, 20)).toBe(19);
  expect(boundaryIndex('10f', true, 10, 20)).toBe(9);
  expect(boundaryIndex('00:01.5', true, 10, 20)).toBe(14);
  expect(boundaryIndex('-1f', true, 10, 20)).toBe(18);
  expect(boundaryIndex('10f', false, 10, 20)).toBe(10);
});
