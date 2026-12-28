import { describe, expect, it } from 'vitest';
import { queueColor, readyShare } from './colors';

describe('queueColor', () => {
  it.each([
    ['queued', 'waiting'],
    ['downloading', 'working'],
    ['compression_queued', 'waiting'],
    ['compressing', 'working'],
    ['running', 'working'],
    ['done', 'done'],
    ['duplicate', 'done'],
    ['original_waiting', 'keeping'],
    ['decision_waiting', 'keeping'],
    ['paused', 'paused'],
    ['error', 'error'],
    ['cancelled', 'cancelled'],
    ['no_music', 'cancelled'],
  ])('colours %s as %s', (state, color) => {
    expect(queueColor(state)).toBe(color);
  });

  it('counts an unknown state as waiting', () => {
    expect(queueColor('something new')).toBe('waiting');
  });
});

describe('readyShare', () => {
  it('fills a quarter for 3 of 12', () => {
    expect(readyShare(3, 12)).toBe(0.25);
  });

  it('is empty while the total is unknown', () => {
    expect(readyShare(3, null)).toBe(0);
    expect(readyShare(0, 0)).toBe(0);
  });

  it('never exceeds the whole row', () => {
    expect(readyShare(5, 4)).toBe(1);
  });
});
