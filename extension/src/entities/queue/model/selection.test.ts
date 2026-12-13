import { expect, it } from 'vitest';
import { empty, select } from './selection';

it('toggles a range once, independently of group selection', () => {
  const ids = [1, 2, 3, 4, 5];
  let state = select(empty, 'groups', 1, ids, false);
  for (const i of [2, 3]) state = select(state, 'jobs', i, ids, false);
  for (const i of [1, 5]) state = select(state, 'jobs', i, ids, true);
  expect(state.jobs).toEqual([1, 4, 5]);
  expect(state.groups).toEqual([1]);
});
