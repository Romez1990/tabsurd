import { expect, it } from 'vitest';
import { mergeSympathy } from './sympathy';

it.each([
  [null, null, false],
  [null, 0, true],
  [5, 5, true],
  [3, 7, true],
] as const)('shows sympathy for ratings %s and %s when present', (first, second, visible) => {
  const chosen = [{ sympathy: first }, { sympathy: second }];
  expect(mergeSympathy(chosen, null).visible).toBe(visible);
});

it.each(['', '8', '11'])('ignores hidden manual input "%s"', (manual) => {
  expect(mergeSympathy([{ sympathy: null }, { sympathy: null }], null, manual)).toEqual({
    visible: false,
    value: null,
    invalid: false,
  });
});
