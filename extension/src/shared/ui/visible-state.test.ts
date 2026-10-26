import { describe, expect, it } from 'vitest';
import { VisibleState } from './visible-state';

describe('VisibleState', () => {
  it('applies the value at once while the tab is visible', () => {
    const applied: number[] = [];
    const state = new VisibleState<number>(
      (v) => applied.push(v),
      () => true,
    );
    state.set(1);
    state.set(2);
    expect(applied).toEqual([1, 2]);
  });

  it('keeps only the last value while the tab is hidden and applies it once when it opens', () => {
    const applied: string[] = [];
    let visible = false;
    const state = new VisibleState<string>(
      (v) => applied.push(v),
      () => visible,
    );
    state.set('a');
    state.set('b');
    state.onShow();
    expect(applied).toEqual([]);
    visible = true;
    state.onShow();
    expect(applied).toEqual(['b']);
  });
});
