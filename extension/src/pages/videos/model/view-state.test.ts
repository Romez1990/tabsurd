import { describe, expect, it } from 'vitest';
import { DEFAULT_STATE, filterOf, readVideosState, writeVideosState } from './view-state';

describe('the address of the viewing pages', () => {
  it('writes only what differs from the defaults and reads it back', () => {
    const state = { ...DEFAULT_STATE, tab: 'top' as const, source: ['browser' as const], months: 0 };
    const address = writeVideosState(state);
    expect(address).toBe('/top?source=browser&months=0');
    expect(readVideosState(address)).toEqual(state);
    expect(writeVideosState(DEFAULT_STATE)).toBe('/undownloaded');
  });

  it('shows only the archive of VLC by default and drops unknown values', () => {
    expect(readVideosState('?origin=flat,nowhere&tab=else')).toMatchObject({ tab: 'undownloaded', origin: ['flat'] });
    expect(readVideosState('').origin).toEqual(['archive']);
  });

  it('narrows the period only where it is asked', () => {
    const now = Date.UTC(2026, 9, 29);
    expect(filterOf(DEFAULT_STATE, now)).toEqual({ kind: ['view'], origin: ['archive'] });
    expect(filterOf(DEFAULT_STATE, now, true).since).toBe(new Date(Date.UTC(2026, 7, 30)).toISOString());
  });
});
