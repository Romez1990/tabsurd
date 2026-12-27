import { afterEach, expect, it, vi } from 'vitest';
import { QueueTiming } from './queue-timing';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup() {
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  vi.stubGlobal('document', page);
  const frames = new Map<number, () => void>();
  let next = 0;
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => {
    frames.set(++next, run);
    return next;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  const frame = () => {
    for (const [id, run] of [...frames]) {
      frames.delete(id);
      run();
    }
  };
  const report = vi.fn();
  const timing = new QueueTiming('downloads', report);
  const clock = vi.spyOn(performance, 'now').mockReturnValue(10);
  return { timing, report, clock, page, frame };
}

it('times only the matching first response and waits for a visible committed frame', () => {
  const { timing, report, clock, page, frame } = setup();
  timing.action('filters', 5);
  timing.replace(7, false);
  timing.snapshot(7, 20);
  timing.sent(7, 50, false);
  timing.snapshot(6, 60);
  expect(report).not.toHaveBeenCalled();
  timing.snapshot(7, 90);
  timing.snapshot(7, 100);
  timing.committed(6);
  frame();
  frame();
  expect(report).toHaveBeenCalledTimes(1);
  expect(report).toHaveBeenCalledWith(
    expect.objectContaining({ kind: 'ws.response', duration_ms: 40, subscription_id: 7 }),
  );
  timing.committed(7);
  frame();
  page.visibilityState = 'hidden';
  page.dispatchEvent(new Event('visibilitychange'));
  frame();
  page.visibilityState = 'visible';
  page.dispatchEvent(new Event('visibilitychange'));
  frame();
  expect(report).toHaveBeenCalledTimes(1);
  clock.mockReturnValue(250);
  frame();
  expect(report).toHaveBeenLastCalledWith({
    finished_at: expect.any(String),
    operation: 'downloads',
    kind: 'ui.display',
    reason: 'filters',
    outcome: 'ok',
    subscription_id: 7,
    duration_ms: 245,
  });
});

it.each(['closed', 'error'] as const)('discards pending frames on %s and isolates retries', (outcome) => {
  const { timing, report, frame } = setup();
  timing.action('page');
  timing.replace(1, false);
  timing.sent(1, 10, false);
  timing.snapshot(1, 10);
  timing.committed(1);
  frame();
  timing.stop(outcome);
  frame();
  timing.replace(2, true);
  timing.sent(2, 20, true);
  timing.snapshot(1, 30);
  timing.snapshot(2, 40);
  timing.committed(2);
  frame();
  frame();
  expect(report.mock.calls.map(([sample]) => [sample.kind, sample.outcome])).toEqual([
    ['ws.response', 'ok'],
    ['ui.display', outcome],
    ['ws.response', 'ok'],
  ]);
});

it('replaces rapid actions and cancels both unfinished measurements on a gap', () => {
  const { timing, report } = setup();
  for (const id of [1, 2]) {
    timing.action('filters');
    timing.replace(id, false);
    timing.sent(id, 10, false);
  }
  timing.replace(3, true);
  expect(report.mock.calls.map(([sample]) => [sample.subscription_id, sample.outcome])).toEqual([
    [1, 'replaced'],
    [1, 'replaced'],
    [2, 'replaced'],
    [2, 'replaced'],
  ]);
});
