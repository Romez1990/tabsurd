import { describe, expect, it } from 'vitest';
import { downloadedLabel, queuedLabel } from './banner-state';

describe('banner labels', () => {
  it('shows the model and the tag of the folder a video is queued to', () => {
    expect(queuedLabel('E:\\Videos\\R lang T\\Dance\\Alice\\New')).toBe('Alice/New');
  });

  it('shows the model, the tag and the file of a downloaded video', () => {
    expect(downloadedLabel('E:\\Videos\\R lang T\\Dance\\Alice\\New\\clip.mp4')).toBe('Alice/New/clip.mp4');
  });

  it('keeps a short path whole', () => {
    expect(downloadedLabel('D:\\clip.mp4')).toBe('D:/clip.mp4');
  });
});
