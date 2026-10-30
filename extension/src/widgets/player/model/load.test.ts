import { describe, expect, it } from 'vitest';
import { type Load, sectionState } from './load';

describe('sectionState', () => {
  it.each<[Load<number>[], string]>([
    [['loading', { data: 1 }], 'loading'],
    [['loading', 'failed'], 'loading'],
    [['failed', 'failed'], 'failed'],
    [['failed', { data: 1 }], 'ready'],
    [[{ data: 1 }], 'ready'],
  ])('gives %j the state %s', (loads, expected) => {
    expect(sectionState(...loads)).toBe(expected);
  });
});
