import { describe, expect, it } from 'vitest';
import { hasSympathy } from './sympathy';

describe('hasSympathy', () => {
  it.each([
    [null, false],
    [5, false],
    [0, true],
    [4.9, true],
    [10, true],
  ])('treats %s as set: %s', (sympathy, expected) => {
    expect(hasSympathy(sympathy)).toBe(expected);
  });
});
