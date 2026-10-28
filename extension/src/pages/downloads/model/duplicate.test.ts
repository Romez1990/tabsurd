import { describe, expect, it } from 'vitest';
import { duplicateLine, qualityText } from './duplicate';

describe('duplicate texts', () => {
  it.each([
    [{ short_side: 2160, fps: 30 }, '4K 30 FPS'],
    [{ short_side: 1440, fps: 59.94 }, '2K 60 FPS'],
    [{ short_side: 720, fps: 25 }, '720p 25 FPS'],
    [null, 'не прочиталось'],
  ])('writes %o as %s', (quality, text) => {
    expect(qualityText(quality)).toBe(text);
  });

  it('names the archive video and both qualities', () => {
    expect(
      duplicateLine({
        path: 'E:/A/b.mp4',
        old: { short_side: 1080, fps: 60 },
        new: { short_side: 720, fps: 30 },
        better: 'old',
      }),
    ).toBe('В архиве: E:/A/b.mp4 · старое 1080p 60 FPS, новое 720p 30 FPS');
  });
});
