import { describe, expect, it } from 'vitest';
import { clickedRange, setChecked } from './check-list';

const ROWS = ['a', 'b', 'c', 'd', 'e'];

describe('clickedRange', () => {
  it('takes only the clicked row without Shift', () => {
    expect(clickedRange(ROWS, 'a', 'd', false)).toEqual(['d']);
  });

  it.each([
    ['b', 'd', ['b', 'c', 'd']],
    ['d', 'b', ['b', 'c', 'd']],
    ['c', 'c', ['c']],
  ])('takes the rows from %s to %s with Shift', (anchor, clicked, range) => {
    expect(clickedRange(ROWS, anchor, clicked, true)).toEqual(range);
  });

  it('takes only the clicked row when nothing was clicked before', () => {
    expect(clickedRange(ROWS, null, 'c', true)).toEqual(['c']);
  });

  it('takes only the clicked row when the last clicked one is no longer shown', () => {
    expect(clickedRange(ROWS, 'x', 'c', true)).toEqual(['c']);
  });
});

describe('setChecked', () => {
  it('checks the keys and keeps the others', () => {
    expect(setChecked(new Set(['a']), ['b', 'c'], true)).toEqual(new Set(['a', 'b', 'c']));
  });

  it('unchecks the keys and keeps the others', () => {
    expect(setChecked(new Set(['a', 'b', 'c']), ['b', 'c'], false)).toEqual(new Set(['a']));
  });
});
