import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { QueueTiming } from '@/shared/api';
import { type QueueSlice, useQueueSlice } from './QueueFooter';

const { post, position } = vi.hoisted(() => ({ post: vi.fn(), position: vi.fn() }));
vi.mock('@/shared/api', async (original) => ({
  ...(await original<typeof import('@/shared/api')>()),
  connectedClient: async () => ({ POST: post }),
}));
vi.mock('@/shared/config', () => ({ PAGE_SIZE: 10 }));
vi.mock('@/shared/ui', () => ({
  useListPrefs: () => ({ scroll: false }),
  usePageSize: () => 10,
  useListPosition: position,
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

function setup(queue: 'downloads' | 'recompress') {
  const report = vi.fn();
  const timing = new QueueTiming(queue, report);
  const change = vi.fn();
  let slice!: QueueSlice;
  function Test() {
    slice = useQueueSlice(queue, { page: 1, filters: ['done'] }, change, timing);
    return null;
  }
  renderToStaticMarkup(<Test />);
  const locate = position.mock.calls[0]?.[2];
  const clock = vi.spyOn(performance, 'now').mockReturnValue(200);
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
  const frames = new Map<number, () => void>();
  let id = 0;
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => {
    frames.set(++id, fn);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (key: number) => frames.delete(key));
  function paint() {
    for (let n = 0; n < 2; n++) {
      for (const [key, fn] of [...frames]) {
        frames.delete(key);
        fn();
      }
    }
  }
  function snapshot(key: number) {
    timing.replace(key, false);
    timing.sent(key, 200, false);
    timing.snapshot(key, 210);
    timing.committed(key);
    paint();
  }
  const displays = () => report.mock.calls.map(([sample]) => sample).filter((s) => s.kind === 'ui.display');
  return { timing, locate, snapshot, change, displays, clock, slice, paint };
}

for (const queue of ['downloads', 'recompress'] as const) {
  it.each([1, 3])(`keeps the filter start through ${queue} restoration to page %i`, async (page) => {
    const { timing, locate, snapshot, change, displays, clock, paint } = setup(queue);
    timing.action('filters', 10);
    post.mockResolvedValueOnce({ data: { nearest: 1, positions: { 1: (page - 1) * 10 } } });
    const pending = locate(['1'], new AbortController().signal);
    snapshot(11);
    expect(displays()).toEqual([]);
    await pending;
    clock.mockReturnValue(450);
    if (page === 3) {
      expect(change).toHaveBeenCalledWith({ page: 3, filters: ['done'] });
      timing.committed(11);
      paint();
      expect(displays()).toEqual([]);
      snapshot(12);
    } else paint();
    expect(displays()).toEqual([
      expect.objectContaining({ duration_ms: 440, subscription_id: page === 3 ? 12 : 11, outcome: 'ok' }),
    ]);
  });

  it.each(['button', 'arrow'])(
    `includes input delay and rejects a late lookup after ${queue} %s navigation`,
    async (mode) => {
      const { timing, locate, snapshot, change, displays, clock, slice } = setup(queue);
      timing.action('filters', 10);
      post.mockResolvedValueOnce({ data: { nearest: 1, positions: { 1: 20 } } });
      const pending = locate(['1'], new AbortController().signal);
      snapshot(11);
      if (mode === 'button') slice.setPage(2, 50);
      else slice.turnPage(1, 40, 50);
      await pending;
      expect(change).toHaveBeenCalledTimes(1);
      clock.mockReturnValue(350);
      snapshot(12);
      expect(displays()).toEqual([
        expect.objectContaining({ outcome: 'replaced' }),
        expect.objectContaining({ duration_ms: 300, reason: 'page', subscription_id: 12, outcome: 'ok' }),
      ]);
    },
  );
}
