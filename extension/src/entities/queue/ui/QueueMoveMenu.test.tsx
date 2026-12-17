import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { MoveMenuItems } from './QueueMoveMenu';

const { effect, selection } = vi.hoisted(() => ({
  effect: vi.fn(),
  selection: { queue: 'downloads', revision: {}, batch: () => [1] },
}));

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), useEffect: effect }));
vi.mock('@mui/material/MenuItem', () => ({ default: () => null }));
vi.mock('./Queue', () => ({ useSelection: () => selection }));
vi.mock('@/shared/api', () => ({}));

it('keeps the menu request stable across progress snapshots', () => {
  const move = { id: 1, disabled: false, toStart: vi.fn(), toEnd: vi.fn() };
  function dependencies() {
    renderToStaticMarkup(<MoveMenuItems move={move} onClose={vi.fn()} />);
    return effect.mock.calls[0]?.[1] as unknown[];
  }
  const first = dependencies();
  effect.mockClear();
  selection.revision = {};
  const next = dependencies();
  expect(next).toHaveLength(first.length);
  first.forEach((value, index) => {
    expect(next[index]).toBe(value);
  });
});
