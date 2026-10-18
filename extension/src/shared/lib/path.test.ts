import { describe, expect, it } from 'vitest';
import { displayPath } from './path';

describe('path on the screen', () => {
  it('shows the separators as forward slashes', () => {
    expect(displayPath('R lang T\\Model\\All\\2026-10-18')).toBe('R lang T/Model/All/2026-10-18');
    expect(displayPath('E:/already/fine')).toBe('E:/already/fine');
  });
});
