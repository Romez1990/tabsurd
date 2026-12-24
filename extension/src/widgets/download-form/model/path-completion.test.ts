import { expect, it } from 'vitest';
import { pathCompletion } from './path-completion';

const options = [{ path: 'Dance/Half naked' }, { path: 'Dance/Naked' }];

it.each([
  ['Tab', undefined, 'Dance/Half naked/', false],
  ['Enter', undefined, 'Dance/Half naked', true],
  ['Tab', '1', 'Dance/Naked/', false],
  ['Enter', '1', 'Dance/Naked', true],
] as const)('completes %s with highlight %s', (key, index, value, close) => {
  expect(pathCompletion({ key, shiftKey: false }, options, index)).toEqual({
    path: options[Number(index ?? 0)]?.path,
    value,
    close,
  });
});

it('leaves reverse navigation, Escape and empty results alone', () => {
  expect(pathCompletion({ key: 'Tab', shiftKey: true }, options, '0')).toBeNull();
  expect(pathCompletion({ key: 'Escape', shiftKey: false }, options, '0')).toBeNull();
  expect(pathCompletion({ key: 'Enter', shiftKey: false }, [], undefined)).toBeNull();
});
