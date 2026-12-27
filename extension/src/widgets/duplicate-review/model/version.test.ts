import { expect, it } from 'vitest';
import { initialSource, versionBadge } from './version';

it('uses the recommendation or leaves a tie open despite saved column preferences', () => {
  const files = [{ id: 4 }, { id: -1 }];
  expect(initialSource('version', files, -1, 0)).toBe(-1);
  expect(initialSource('version', files, null, 0)).toBe(0);
  expect(initialSource('name', files, -1, 0)).toBe(4);
});

it.each([
  ['video', 'success', 'Сжато нами'],
  ['audio', 'success', 'Сжат только звук'],
  ['checked', 'info', 'Проверено нами'],
  ['unmarked', 'default', 'Без метки'],
] as const)('labels %s independently of the selected column', (mark, color, label) => {
  expect(versionBadge(mark)).toEqual({ color, label });
});
