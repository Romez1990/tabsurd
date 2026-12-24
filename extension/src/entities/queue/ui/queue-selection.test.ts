import { afterEach, expect, it, vi } from 'vitest';
import { preventRangeTextSelection } from './queue-selection';

afterEach(() => {
  vi.unstubAllGlobals();
});

it.each([
  ['job', true, 0, true],
  ['group', true, 0, true],
  ['job', false, 0, false],
  ['group', true, 2, false],
  ['button', true, 0, false],
  ['background', true, 0, false],
] as const)('handles %s with shift=%s and button=%i', (kind, shiftKey, button, blocked) => {
  class Target {
    closest(selector: string) {
      return selector.includes(kind === 'button' ? kind : `[data-q-${kind}]`) ? this : null;
    }
  }
  vi.stubGlobal('Element', Target);
  const preventDefault = vi.fn();
  preventRangeTextSelection({
    target: new Target() as unknown as Element,
    currentTarget: { contains: () => true },
    shiftKey,
    button,
    preventDefault,
  });
  expect(preventDefault).toHaveBeenCalledTimes(blocked ? 1 : 0);
});
