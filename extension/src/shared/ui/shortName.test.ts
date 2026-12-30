import { expect, it } from 'vitest';
import { shortName } from './shortName';

it.each([
  ['D:/Library/Anna/Dance/video.mp4', [], 'video.mp4'],
  ['D:/Library/Anna/Dance/video.mp4', ['D:/Library/Beth/Dance/VIDEO.mp4'], 'Anna/Dance/video.mp4'],
  ['D:/Library/Anna/video.mp4', ['E:/Library/Anna/video.mp4'], 'D:/Library/Anna/video.mp4'],
])('distinguishes %s with the shortest unique suffix', (path, others, label) => {
  expect(shortName(path, others)).toBe(label);
});
