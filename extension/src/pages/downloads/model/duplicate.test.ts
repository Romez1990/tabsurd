import { describe, expect, it } from 'vitest';
import { duplicateLine } from './duplicate';

describe('duplicateLine', () => {
  it('names the archive video and both qualities', () => {
    expect(
      duplicateLine({
        path: 'E:\\A\\b.mp4',
        old: { short_side: 1080, fps: 60 },
        new: { short_side: 720, fps: 30 },
        better: 'old',
      }),
    ).toBe('В архиве: E:/A/b.mp4 · старое 1080p 60 FPS, новое 720p 30 FPS');
  });
});
