import { describe, expect, it } from 'vitest';
import type { DownloadJob } from '@/entities/download';
import { toQueueItemView } from './queue-item-view';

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

describe('toQueueItemView', () => {
  it('shows a restored duplicate without retry', () => {
    const item = toQueueItemView(video({ state: 'duplicate', cancel_action: null }), open);
    expect(item.caption).toBe('Дубликат');
    expect(item.isLive).toBe(false);
    expect(item.canRetry).toBe(false);
  });

  it('shows a restored reupload as finished without offering a retry', () => {
    const item = toQueueItemView(video({ state: 'reupload', cancel_action: null }), open);
    expect(item.caption).toBe('Перезалив');
    expect(item.isLive).toBe(false);
    expect(item.canRetry).toBe(false);
    expect(item.open).toBeUndefined();
  });

  it('lets a waiting or running video be paused and cancelled, but not a ready one', () => {
    for (const state of ['queued', 'paused', 'downloading', 'compressing']) {
      expect(toQueueItemView(video({ state }), open).isLive).toBe(true);
    }
    for (const state of ['done', 'error', 'cancelled', 'original_waiting', 'no_music']) {
      expect(toQueueItemView(video({ state }), open).isLive).toBe(false);
    }
    expect(toQueueItemView(video({ state: 'paused' }), open).isPaused).toBe(true);
  });

  it('offers the destination folder before downloading and always requests the original', () => {
    for (const state of ['queued', 'paused', 'downloading', 'done', 'original_waiting']) {
      const item = toQueueItemView(video({ state }), open);
      expect(item.canShowInFolder).toBe(true);
      expect(item.showAction).toBe('show-original');
    }
  });

  it('offers retry for an error and a cancelled video, cancel for an error', () => {
    const failed = toQueueItemView(video({ state: 'error' }), open);
    expect([failed.canRetry, failed.canCancel]).toEqual([true, true]);
    const cancelled = toQueueItemView(video({ state: 'cancelled', cancel_action: null }), open);
    expect([cancelled.canRetry, cancelled.canCancel]).toEqual([true, false]);
    expect(toQueueItemView(video({ state: 'queued' }), open).canRetry).toBe(false);
  });

  it('plays completed downloads before or after compression', () => {
    for (const state of ['queued', 'paused', 'compression_queued', 'compressing', 'done']) {
      expect(toQueueItemView(video({ state, file_path: 'D:/a.mp4' }), open).open).toBe(open);
    }
    expect(toQueueItemView(video({ state: 'paused' }), open).open).toBeUndefined();
    expect(toQueueItemView(video({ state: 'downloading', file_path: 'D:/a.mp4.part' }), open).open).toBeUndefined();
    expect(toQueueItemView(video({ state: 'compressing', file_path: 'D:/a.mp4', progress: 0.3 }), open).progress).toBe(
      0.3,
    );
  });

  it('writes the short line of a card', () => {
    expect(toQueueItemView(video({ state: 'downloading', progress: 0.43 }), open).caption).toBe('Скачивается 43%');
    expect(toQueueItemView(video({ state: 'queued' }), open).caption).toBe('Ждёт');
    const failed = toQueueItemView(video({ state: 'error', error: { code: 'x', text: 'нет сети' } }), open);
    expect(failed.caption).toBe('Ошибка: нет сети');
    expect(failed.isError).toBe(true);
  });

  it('fills the bar of a ready video and gives the page of the video', () => {
    const ready = toQueueItemView(video({ state: 'done', progress: null }), open);
    expect(ready.progress).toBe(1);
    expect(ready.pageUrl).toBe('https://site.example/v/1');
  });

  it('tells the time left of the stage the video is in', () => {
    expect(toQueueItemView(video({ state: 'downloading', eta_seconds: 120 }), open).times).toContain(
      'скачается ≈ 2 мин',
    );
    const compressing = toQueueItemView(video({ state: 'compressing', eta_seconds: 240, compress_seconds: 600 }), open);
    expect(compressing.times).toContain('сожмётся ≈ 4 мин');
    expect(compressing.times.some((time) => time.startsWith('сжатие'))).toBe(false); // the live time replaces the estimate
  });
});

it('identifies the queue as well as the job for pending annotations', () => {
  expect(toQueueItemView(video({ id: 7, state: 'downloading' }), open)).toMatchObject({
    queue: 'downloads',
    id: 7,
    isLive: true,
  });
});
