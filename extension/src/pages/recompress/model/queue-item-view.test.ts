import { describe, expect, it } from 'vitest';
import type { RecompressJob } from '@/entities/recompress';
import { fileName, toQueueItemView } from './queue-item-view';

function file(overrides: Partial<RecompressJob> = {}): RecompressJob {
  return {
    id: 7,
    path: 'D:/Videos/Model/2_3, 12_48 clip.mkv',
    title: 'clip',
    state: 'queued',
    can_cancel: true,
    cancel_deletes_copy: false,
    compressed_path: null,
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

let opened = 0;
const open = () => {
  opened += 1;
};

describe('toQueueItemView', () => {
  it('uses the verified copy status while a decision is pending', () => {
    for (const verified of [true, false]) {
      const job = file({ state: 'decision_waiting', compressed_path: 'copy.mp4', cancel_deletes_copy: verified });
      expect(toQueueItemView(job, '', null, open).cancelLabel).toBe(verified ? 'Отменить и удалить' : 'Отменить');
    }
  });

  it('gives a file the same actions as a video of the download queue', () => {
    for (const state of ['queued', 'paused', 'running']) {
      expect(toQueueItemView(file({ state }), '', null, open).isLive).toBe(true);
    }
    for (const state of ['done', 'error', 'cancelled']) {
      expect(toQueueItemView(file({ state }), '', null, open).isLive).toBe(false);
    }
    expect(toQueueItemView(file({ state: 'paused' }), '', null, open).isPaused).toBe(true);
    const failed = toQueueItemView(file({ state: 'error' }), '', null, open);
    expect([failed.canRetry, failed.canCancel]).toEqual([true, true]);
    expect(toQueueItemView(file({ state: 'cancelled' }), '', null, open).canRetry).toBe(true);
  });

  it('names the file by its title without moment marks', () => {
    expect(toQueueItemView(file(), '', null, open).title).toBe('clip');
  });

  it('shows the file in the folder and has no page of the video', () => {
    const view = toQueueItemView(file(), '', null, open);
    expect([view.canShowInFolder, view.showAction, view.pageUrl]).toEqual([true, 'show', null]);
  });

  it('opens only a finished file by a click on its row', () => {
    expect(toQueueItemView(file(), '', null, open).open).toBeUndefined();
    expect(toQueueItemView(file({ state: 'error' }), '', null, open).open).toBeUndefined();
    toQueueItemView(file({ state: 'done' }), '', null, open).open?.();
    expect(opened).toBe(1);
  });

  it('makes a file with a ready copy wait for «Готово» and opens the copy by a click', () => {
    const copy = 'D:/Videos/Model/2_3, 12_48 clip_compressed.mp4';
    const view = toQueueItemView(
      file({ state: 'original_waiting', compressed_path: copy, cancel_deletes_copy: true }),
      '',
      null,
      open,
    );
    expect([view.isLive, view.stateLabel, view.caption, view.progress]).toEqual([
      false,
      'ожидается удаление оригинала',
      'Ждёт «Готово»',
      1,
    ]);
    // The folder button shows the original; the cancellation deletes the copy and says so.
    expect([view.showAction, view.canCancel, view.cancelLabel]).toEqual(['show-original', true, 'Отменить и удалить']);
    expect(toQueueItemView(file({ state: 'queued' }), '', null, open).cancelLabel).toBe('Отменить');
    view.open?.();
    expect(opened).toBe(2);
  });

  it('puts the progress of the running file into the card and the bar', () => {
    const view = toQueueItemView(file({ state: 'running' }), '', 0.5, open);
    expect([view.caption, view.progress]).toEqual(['Сжимается 50%', 0.5]);
    expect(toQueueItemView(file({ state: 'done' }), '', null, open).progress).toBe(1);
  });

  it('continues the address of the thumbnail with the origin of the service', () => {
    expect(
      toQueueItemView(file({ thumbnail_url: '/api/files/1/thumbnail' }), 'http://127.0.0.1:8123', null, open)
        .thumbnailUrl,
    ).toBe('http://127.0.0.1:8123/api/files/1/thumbnail');
  });

  it('cuts the name of the file from a path with either slash', () => {
    expect(fileName('D:\\Videos\\Model\\clip.mkv')).toBe('clip.mkv');
    expect(fileName('D:/Videos/Model/clip.mkv')).toBe('clip.mkv');
  });

  it('tells what is left of the running file, the estimate of the others', () => {
    expect(toQueueItemView(file({ state: 'running' }), '', 0.5, open, 300).times).toContain('сожмётся ≈ 5 мин');
    expect(toQueueItemView(file({ state: 'running' }), '', null, open, null).times).toContain('≈ 2 мин'); // not counted yet: the estimate
    expect(toQueueItemView(file({ state: 'queued' }), '', null, open, 300).times).toEqual(['≈ 2 мин']);
  });
});

it('identifies the queue as well as the job for pending annotations', () => {
  expect(toQueueItemView(file({ state: 'running' }), '', null, open)).toMatchObject({
    queue: 'recompress',
    id: 7,
    isLive: true,
  });
});
