import { describe, expect, it } from 'vitest';
import type { RecompressJob } from '@/entities/recompress';
import { fileName, fileView } from './file-view';

function file(overrides: Partial<RecompressJob> = {}): RecompressJob {
  return {
    id: 7,
    path: 'D:/Videos/Model/2_3, 12_48 clip.mkv',
    title: 'clip',
    state: 'queued',
    can_cancel: true,
    outcome: null,
    size_before: null,
    size_after: null,
    finished_at: null,
    estimate_seconds: 90,
    estimate_frees: null,
    thumbnail_url: null,
    messages: [],
    new: false,
    after: null,
    ...overrides,
  };
}

describe('fileView', () => {
  it('gives a file the same actions as a video of the download queue', () => {
    for (const state of ['queued', 'paused', 'running']) {
      expect(fileView(file({ state }), '', null).isLive).toBe(true);
    }
    for (const state of ['done', 'error', 'cancelled']) {
      expect(fileView(file({ state }), '', null).isLive).toBe(false);
    }
    expect(fileView(file({ state: 'paused' }), '', null).isPaused).toBe(true);
    const failed = fileView(file({ state: 'error' }), '', null);
    expect([failed.canRetry, failed.canCancel]).toEqual([true, true]);
    expect(fileView(file({ state: 'cancelled' }), '', null).canRetry).toBe(true);
  });

  it('names the file by its title without moment marks', () => {
    expect(fileView(file(), '', null).title).toBe('clip');
  });

  it('shows the file in the folder and has no page of the video', () => {
    const view = fileView(file(), '', null);
    expect([view.hasFile, view.showAction, view.pageUrl]).toEqual([true, 'show', null]);
  });

  it('puts the progress of the running file into the card and the bar', () => {
    const view = fileView(file({ state: 'running' }), '', 0.5);
    expect([view.caption, view.progress]).toEqual(['Сжимается 50%', 0.5]);
    expect(fileView(file({ state: 'done' }), '', null).progress).toBe(1);
  });

  it('continues the address of the thumbnail with the origin of the service', () => {
    expect(
      fileView(file({ thumbnail_url: '/api/files/1/thumbnail' }), 'http://127.0.0.1:8123', null).thumbnailUrl,
    ).toBe('http://127.0.0.1:8123/api/files/1/thumbnail');
  });

  it('cuts the name of the file from a path with either slash', () => {
    expect(fileName('D:\\Videos\\Model\\clip.mkv')).toBe('clip.mkv');
    expect(fileName('D:/Videos/Model/clip.mkv')).toBe('clip.mkv');
  });

  it('tells what is left of the running file, the estimate of the others', () => {
    expect(fileView(file({ state: 'running' }), '', 0.5, 300).times).toContain('сожмётся ≈ 5 мин');
    expect(fileView(file({ state: 'running' }), '', null, null).times).toContain('≈ 2 мин'); // not counted yet: the estimate
    expect(fileView(file({ state: 'queued' }), '', null, 300).times).toEqual(['≈ 2 мин']);
  });
});
