import { afterEach, expect, it, vi } from 'vitest';
import { startDrag } from './queue-drag';

afterEach(() => {
  vi.unstubAllGlobals();
});

function setup() {
  const view = Object.assign(new EventTarget(), { innerHeight: 800, scrollBy: vi.fn() });
  vi.stubGlobal('window', view);
  const frame = vi.fn((_callback: FrameRequestCallback) => 1);
  vi.stubGlobal('requestAnimationFrame', frame);
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  const grip = Object.assign(new EventTarget(), {
    setPointerCapture: vi.fn(),
    hasPointerCapture: () => true,
    releasePointerCapture: vi.fn(),
  });
  const marker = { style: {}, hidden: true, dataset: {} };
  let top = 200;
  const group = { dataset: { qGroup: '7' } };
  const job = {
    dataset: { qJob: '9' },
    getBoundingClientRect: () => ({ left: 10, width: 100, top, bottom: top + 100, height: 100 }),
  };
  const hit = vi.fn((_x: number, _y: number) => ({
    closest: (selector: string) => (selector === '[data-q-group]' ? group : selector === '[data-q-job]' ? job : null),
  }));
  vi.stubGlobal('document', { elementFromPoint: hit });
  const hold = vi.fn(),
    send = vi.fn();
  const pointer = (type: string, clientY: number) =>
    Object.assign(new Event(type), { pointerId: 1, clientX: 20, clientY });
  startDrag(
    grip as unknown as HTMLElement,
    pointer('pointerdown', 100) as PointerEvent,
    marker as unknown as HTMLElement,
    'jobs',
    [2, 3],
    hold,
    send,
  );
  const move = (y: number) => grip.dispatchEvent(pointer('pointermove', y));
  const release = (y: number) => grip.dispatchEvent(pointer('pointerup', y));
  const paint = () => frame.mock.lastCall?.[0](16);
  return {
    move,
    release,
    paint,
    frame,
    hit,
    hold,
    send,
    marker,
    view,
    scroll: () => {
      top = 180;
      view.dispatchEvent(new Event('scroll'));
    },
  };
}

it('coalesces moves and refreshes the insertion edge on scroll without pointer movement', () => {
  const { move, paint, frame, hit, marker, scroll } = setup();
  move(270);
  move(240);
  expect(frame).toHaveBeenCalledTimes(1);
  paint();
  expect(hit).toHaveBeenCalledExactlyOnceWith(20, 240);
  expect(marker.style).toMatchObject({ top: '200px' });
  scroll();
  expect(frame).toHaveBeenCalledTimes(2);
  paint();
  expect(marker.style).toMatchObject({ top: '280px' });
});

it('uses the release point before the pending frame and submits the batch once', () => {
  const { move, release, send, hold } = setup();
  move(240);
  release(270);
  release(270);
  expect(send).toHaveBeenCalledExactlyOnceWith({ action: 'jobs', ids: [2, 3], target: 7, before: 9 });
  expect(hold.mock.calls).toEqual([[true], [false]]);
});

it('stops edge scrolling and releases updates on blur', () => {
  const { move, paint, view, hold, release, send, marker, frame } = setup();
  move(795);
  paint();
  expect(view.scrollBy).toHaveBeenCalledOnce();
  expect(frame).toHaveBeenCalledTimes(2);
  view.dispatchEvent(new Event('blur'));
  release(250);
  expect(marker.hidden).toBe(true);
  expect(hold).toHaveBeenLastCalledWith(false);
  expect(send).not.toHaveBeenCalled();
});
it('ignores small movements on the grip', () => {
  const { move, release, hold, send, frame } = setup();
  move(102);
  release(102);
  expect(frame).not.toHaveBeenCalled();
  expect(hold).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});

it('cancels a pending move on Escape without clearing the selection', () => {
  const { move, view, release, send, hold } = setup();
  move(250);
  const escapeEvent = Object.assign(new Event('keydown'), { key: 'Escape' });
  const stop = vi.spyOn(escapeEvent, 'stopPropagation');
  view.dispatchEvent(escapeEvent);
  release(270);
  expect(stop).toHaveBeenCalledOnce();
  expect(send).not.toHaveBeenCalled();
  expect(hold.mock.calls).toEqual([[true], [false]]);
});
