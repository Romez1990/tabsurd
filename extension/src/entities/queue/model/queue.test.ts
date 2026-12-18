import { describe, expect, it } from 'vitest';
import { DEFAULT_QUEUE_STATE, queueStateOfHash, readQueueState, writeQueueState } from './address';
import { formatDuration, formatSize, pauseLabel, progressText, remainingText } from './format';
import { pageOfIndex, queueSlice } from './slice';

describe('queue state in the address', () => {
  it('keeps only what differs from the defaults', () => {
    expect(writeQueueState(DEFAULT_QUEUE_STATE)).toBe('');
    expect(writeQueueState({ filters: ['errors', 'decision'], page: 2 })).toBe('?filter=decision,errors&page=2');
    expect(readQueueState('?filter=decision,errors&page=2')).toEqual({ filters: ['decision', 'errors'], page: 2 });
    expect(writeQueueState({ filters: ['working', 'queued'], page: 1 })).toBe('?filter=working,queued');
  });

  it('opens a job without stale filters or a page and preserves the link', () => {
    const state = queueStateOfHash('#downloads?filter=errors&page=5&job=72');
    expect(state).toEqual({ filters: [], page: 1, job: 72 });
    expect(writeQueueState({ ...state, page: 4 })).toBe('?job=72');
    expect(readQueueState('?job=-2')).toEqual(DEFAULT_QUEUE_STATE);
  });

  it('falls back to the defaults on nonsense', () => {
    expect(readQueueState('?filter=nope&page=-3')).toEqual(DEFAULT_QUEUE_STATE);
    expect(queueStateOfHash('#downloads')).toEqual(DEFAULT_QUEUE_STATE);
    expect(queueStateOfHash('#recompress?page=4').page).toBe(4);
  });
});

describe('remaining', () => {
  const left = { count: 12, counting: false, approximate: false };

  it('writes the count always and the time only when it is known', () => {
    expect(remainingText({ ...left, seconds: 12_000, bytes: 2.3 * 1024 ** 3 }, 'video')).toBe(
      'осталось 12 видео · ≈ 3 ч 20 мин · ≈ 2,3 ГБ',
    );
    expect(remainingText({ ...left, seconds: null, bytes: null }, 'video')).toBe('осталось 12 видео');
    expect(remainingText({ ...left, count: 3, seconds: 60, frees: 12 * 1024 ** 3 }, 'file')).toBe(
      'осталось 3 файла · ≈ 1 мин · ≈ освободится 12 ГБ',
    );
  });

  it('says the channel is being counted', () => {
    expect(remainingText({ count: 0, counting: true, approximate: false }, 'video')).toBe('подсчитывается…');
    expect(remainingText({ count: 2, counting: true, seconds: 60, approximate: false }, 'video')).toBe(
      'осталось 2 видео · подсчитывается…',
    );
    expect(remainingText({ count: 0, counting: false, approximate: false }, 'file')).toBe('ничего не осталось');
  });

  it('formats the time and the size', () => {
    expect(formatDuration(20)).toBe('≈ 1 мин');
    expect(formatDuration(7200)).toBe('≈ 2 ч');
    expect(formatSize(450 * 1024 ** 2)).toBe('450 МБ');
    expect(formatSize(2 * 1024 ** 3)).toBe('2 ГБ');
  });
});

it('formats slow progress without premature completion', () => {
  expect(progressText(0.4321, 1)).toBe('(43%)');
  expect(progressText(0.4321, 0.1)).toBe('(43,2%)');
  expect(progressText(0.4321, 0.01)).toBe('(43,21%)');
  expect(progressText(0.99999, 0)).toBe('(99,99%)');
});

it('shows eligible counts for groups and batches, even with one eligible item', () => {
  expect(pauseLabel(true, 'jobs', 1, 1)).toBe('Пауза');
  expect(pauseLabel(false, 'jobs', 1, 1)).toBe('Продолжить');
  expect(pauseLabel(true, 'groups', 1, 1)).toBe('Пауза (1)');
  expect(pauseLabel(false, 'jobs', 3, 1)).toBe('Продолжить (1)');
  expect(pauseLabel(true, 'groups', 3, 2)).toBe('Пауза (2)');
});

it('uses the URL size for pages, scrolling and position restoration', () => {
  expect(queueSlice(false, 3, 1, 17)).toEqual({ offset: 34, page_size: 17 });
  expect(queueSlice(true, 3, 4, 17)).toEqual({ offset: 0, page_size: 68 });
  expect(pageOfIndex(34, 17)).toBe(3);
});
