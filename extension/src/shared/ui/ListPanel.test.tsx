import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { ListPanel, type ListPanelProps } from './ListPanel';

const { capture } = vi.hoisted(() => ({ capture: vi.fn() }));
vi.mock('@mui/material/Pagination', () => ({
  default: ({ onChange }: { onChange: unknown }) => {
    capture(onChange);
    return null;
  },
}));
vi.mock('@/shared/config', () => ({ CARD_SIZE_MIN: 1, CARD_SIZE_MAX: 10, CARD_SIZE_STEP: 1 }));

it('forwards the original pagination timestamp even when the handler runs later', () => {
  const onPage = vi.fn();
  const prefs = { scroll: false } as ListPanelProps['prefs'];
  renderToStaticMarkup(<ListPanel pageSize={10} page={1} total={30} shown={10} prefs={prefs} onPage={onPage} />);
  vi.stubGlobal('window', { scrollTo: vi.fn() });
  try {
    capture.mock.calls[0]?.[0]({ timeStamp: 42 }, 2);
    expect(onPage).toHaveBeenCalledWith(2, 42);
  } finally {
    vi.unstubAllGlobals();
  }
});
