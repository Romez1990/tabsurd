import { describe, expect, it } from 'vitest';
import { queueState, startNote, startPlan } from './start';

const idle = { count: 0, counting: false };

describe('queueState', () => {
  it('is paused for any reason', () => {
    expect(queueState({ pause: { reason: 'no_space', since: '' }, remaining: idle })).toBe('paused');
  });

  it('is running while something is left', () => {
    expect(queueState({ pause: null, remaining: { count: 3, counting: false } })).toBe('running');
  });

  it('counts a channel with a list not got yet as running', () => {
    expect(queueState({ pause: null, remaining: { count: 0, counting: true } })).toBe('running');
  });

  it('is empty without pause and without videos left', () => {
    expect(queueState({ pause: null, remaining: idle })).toBe('empty');
  });
});

describe('startPlan', () => {
  it.each([
    ['empty', { start: false, pauseNew: false }],
    ['running', { start: true, pauseNew: true }],
    ['paused', { start: true, pauseNew: false }],
  ] as const)('with the box off and a %s queue', (state, plan) => {
    expect(startPlan(false, state)).toEqual(plan);
  });

  it('starts as it is with the box on', () => {
    expect(startPlan(true, 'running')).toEqual({ start: true, pauseNew: false });
  });

  it('keeps the box when the queue is not known', () => {
    expect(startPlan(false, null)).toEqual({ start: false, pauseNew: false });
  });
});

describe('startNote', () => {
  it('says what happens with the box off', () => {
    expect(startNote(false, 'running')).toBe('Новое встанет на паузу, очередь продолжит работу');
  });

  it('is empty with the box on', () => {
    expect(startNote(true, 'empty')).toBe('');
  });
});
