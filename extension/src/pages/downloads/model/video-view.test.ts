import { describe, expect, it } from 'vitest';
import type { DownloadJob } from '@/entities/download';
import { videoView } from './video-view';

function video(overrides: Partial<DownloadJob> = {}): DownloadJob {
  return {
    id: 1,
    url: 'https://site.example/v/1',
    title: 'Clip',
    channel: null,
    published_at: null,
    state: 'queued',
    error: null,
    progress: null,
    eta_seconds: null,
    folder: 'D:/Videos/New',
    file_path: null,
    thumbnail_url: null,
    original_path: null,
    compress_seconds: null,
    compress_bytes: null,
    compress_approximate: false,
    cancel_action: 'cancel',
    messages: [],
    new: false,
    after: null,
    ...overrides,
  };
}

const open = () => undefined;

describe('videoView', () => {
  it('lets a waiting or running video be paused and cancelled, but not a ready one', () => {
    for (const state of ['queued', 'paused', 'downloading', 'compressing']) {
      expect(videoView(video({ state }), open).isLive).toBe(true);
    }
    for (const state of ['done', 'error', 'cancelled', 'original_waiting', 'no_music']) {
      expect(videoView(video({ state }), open).isLive).toBe(false);
    }
    expect(videoView(video({ state: 'paused' }), open).isPaused).toBe(true);
  });

  it('offers the destination folder before downloading and always requests the original', () => {
    for (const state of ['queued', 'paused', 'downloading', 'done', 'original_waiting']) {
      const item = videoView(video({ state }), open);
      expect(item.canShowInFolder).toBe(true);
      expect(item.showAction).toBe('show-original');
    }
  });

  it('offers retry for an error and a cancelled video, cancel for an error', () => {
    const failed = videoView(video({ state: 'error' }), open);
    expect([failed.canRetry, failed.canCancel]).toEqual([true, true]);
    const cancelled = videoView(video({ state: 'cancelled', cancel_action: null }), open);
    expect([cancelled.canRetry, cancelled.canCancel]).toEqual([true, false]);
    expect(videoView(video({ state: 'queued' }), open).canRetry).toBe(false);
  });

  it('plays completed downloads before or after compression', () => {
    for (const state of ['queued', 'paused', 'compression_queued', 'compressing', 'done']) {
      expect(videoView(video({ state, file_path: 'D:/a.mp4' }), open).open).toBe(open);
    }
    expect(videoView(video({ state: 'paused' }), open).open).toBeUndefined();
    expect(videoView(video({ state: 'downloading', file_path: 'D:/a.mp4.part' }), open).open).toBeUndefined();
    expect(videoView(video({ state: 'compressing', file_path: 'D:/a.mp4', progress: 0.3 }), open).progress).toBe(0.3);
  });

  it('writes the short line of a card', () => {
    expect(videoView(video({ state: 'downloading', progress: 0.43 }), open).caption).toBe('Скачивается 43%');
    expect(videoView(video({ state: 'queued' }), open).caption).toBe('Ждёт');
    const failed = videoView(video({ state: 'error', error: { code: 'x', text: 'нет сети' } }), open);
    expect(failed.caption).toBe('Ошибка: нет сети');
    expect(failed.isError).toBe(true);
  });

  it('fills the bar of a ready video and gives the page of the video', () => {
    const ready = videoView(video({ state: 'done', progress: null }), open);
    expect(ready.progress).toBe(1);
    expect(ready.pageUrl).toBe('https://site.example/v/1');
  });

  it('tells the time left of the stage the video is in', () => {
    expect(videoView(video({ state: 'downloading', eta_seconds: 120 }), open).times).toContain('скачается ≈ 2 мин');
    const compressing = videoView(video({ state: 'compressing', eta_seconds: 240, compress_seconds: 600 }), open);
    expect(compressing.times).toContain('сожмётся ≈ 4 мин');
    expect(compressing.times.some((time) => time.startsWith('сжатие'))).toBe(false); // the live time replaces the estimate
  });
});
