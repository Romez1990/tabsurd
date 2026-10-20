import { describe, expect, it } from 'vitest';
import { fitCardSize } from './use-list-prefs';

describe('fitCardSize', () => {
  it.each([
    [240, 240],
    [160, 160],
    [400, 400],
    [100, 160],
    [900, 400],
    [250, 260],
    [249, 240],
    [Number.NaN, 240],
  ])('turns %d into %d', (size, fitted) => {
    expect(fitCardSize(size)).toBe(fitted);
  });
});
