import { describe, expect, it } from 'vitest';
import { duplicateLine } from './duplicate';

describe('duplicateLine', () => {
  it('names the archive video and both qualities with the bitrate', () => {
    expect(
      duplicateLine({
        identical: false,
        path: 'E:\\A\\b.mp4',
        old: { short_side: 1080, fps: 60, bitrate: 2_500_000 },
        new: { short_side: 1080, fps: 60, bitrate: 12_400_000 },
        better: 'new',
      }),
    ).toBe('В архиве: E:/A/b.mp4 · старое 1080p 60 FPS 2,5 Мбит/с, новое 1080p 60 FPS 12 Мбит/с');
  });

  it('says what could not be read', () => {
    expect(duplicateLine({ identical: false, path: 'E:/b.mp4', old: null, new: null, better: null })).toBe(
      'В архиве: E:/b.mp4 · старое не прочиталось, новое не прочиталось',
    );
  });
});
