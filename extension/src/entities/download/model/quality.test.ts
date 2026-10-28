import { describe, expect, it } from 'vitest';
import { qualityText } from './quality';

describe('qualityText', () => {
  it.each([
    [2160, 30, '4K 30 FPS'],
    [1440, 59.94, '2K 60 FPS'],
    [720, 25, '720p 25 FPS'],
    [null, null, 'не прочиталось'],
  ])('writes %s and %s FPS as %s', (side, fps, text) => {
    expect(qualityText(side, fps)).toBe(text);
  });
});
