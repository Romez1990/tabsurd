import { describe, expect, it } from 'vitest';
import { formatCount } from './count';

const VIEWS = ['просмотр', 'просмотра', 'просмотров'] as const;

describe('count with its noun', () => {
  it('agrees the noun with a small number', () => {
    expect(formatCount(1, VIEWS)).toBe('1 просмотр');
    expect(formatCount(3, VIEWS)).toBe('3 просмотра');
    expect(formatCount(11, VIEWS)).toBe('11 просмотров');
    expect(formatCount(0, VIEWS)).toBe('0 просмотров');
  });

  it('shortens a big number', () => {
    expect(formatCount(1_200_000, VIEWS)).toMatch(/^1,2 млн просмотров$/);
    expect(formatCount(34_000, VIEWS)).toMatch(/^34 тыс\.? просмотров$/);
  });
});
