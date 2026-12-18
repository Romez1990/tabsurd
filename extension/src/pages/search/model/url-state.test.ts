import { describe, expect, it } from 'vitest';
import { EMPTY_STATE, fitSort, readState, writeState } from './url-state';

describe('search state in the address', () => {
  it('keeps only what differs from the defaults', () => {
    expect(writeState(EMPTY_STATE)).toBe('');
    expect(writeState({ ...EMPTY_STATE, query: 'rain | snow' })).toBe('?q=rain+%7C+snow');
    const state = {
      query: 'any:(a | b)',
      sources: ['closed' as const, 'open' as const],
      sort: 'views' as const,
      direction: 'asc' as const,
      page: 3,
    };
    expect(writeState(state)).toBe('?q=any%3A%28a+%7C+b%29&in=open%2Cclosed&sort=views&dir=asc&page=3');
    expect(readState(writeState(state))).toEqual({ ...state, sources: ['open', 'closed'] });
  });

  it('keeps the empty query "show everything" apart from no search', () => {
    expect(writeState({ ...EMPTY_STATE, query: '', sort: 'date' })).toBe('?q=&sort=date');
    expect(readState('?q=&sort=date')).toEqual({ ...EMPTY_STATE, query: '', sort: 'date' });
    expect(readState('?page_size=100').query).toBe('');
    expect(readState('?sort=date').query).toBe('');
  });

  it('reads a missing or broken address as the defaults', () => {
    expect(readState('')).toEqual(EMPTY_STATE);
    expect(readState('?page=-2&sort=x&dir=up&in=')).toEqual({ ...EMPTY_STATE, query: '', sources: [] });
  });
});

describe('the sort that can run', () => {
  it('does not sort an empty query by relevance', () => {
    expect(fitSort('relevance', '', true)).toBe('date');
    expect(fitSort('relevance', '  ', true)).toBe('date');
    expect(fitSort('relevance', 'rain', true)).toBe('relevance');
    expect(fitSort('relevance', null, true)).toBe('relevance');
  });

  it('keeps the sorts by numbers only with the archive', () => {
    expect(fitSort('views', 'rain', true)).toBe('views');
    expect(fitSort('likes', 'rain', false)).toBe('relevance');
    expect(fitSort('popularity', '', false)).toBe('date');
  });
});
