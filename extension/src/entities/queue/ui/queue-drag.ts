import type { LocalServiceSchemas } from '@/shared/api';

type Kind = 'jobs' | 'groups';
type Request = LocalServiceSchemas['Arrangement'];
// Match the sortable sensor threshold and ramp up speed in the last 60 pixels.
const DRAG_DISTANCE = 4;
const EDGE = 60;
const MAX_SPEED = 900;

/** Capture one mouse gesture while leaving wheel scrolling native (queues.md, section 9). */
export function startDrag(
  grip: HTMLElement,
  start: PointerEvent,
  marker: HTMLElement,
  kind: Kind,
  ids: number[],
  hold: (on: boolean) => void,
  send: (body: Request) => void,
) {
  const controller = new AbortController();
  const { signal } = controller;
  let pointer = start;
  let dragging = false;
  let frame: number | undefined;
  let last: { left: number; top: number; width: number; text: string } | undefined;
  let previousTime: number | undefined;
  grip.setPointerCapture(start.pointerId);
  grip.addEventListener('pointermove', move, { signal });
  grip.addEventListener('pointerup', release, { signal });
  grip.addEventListener('pointercancel', cancel, { signal });
  grip.addEventListener('lostpointercapture', cancel, { signal });
  window.addEventListener('blur', cancel, { signal });
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        cancel();
      }
    },
    { capture: true, signal },
  );
  window.addEventListener('scroll', schedule, { capture: true, signal });
  return cancel;

  function move(event: PointerEvent) {
    if (event.pointerId !== start.pointerId) return;
    pointer = event;
    if (!dragging) {
      if (Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) < DRAG_DISTANCE) return;
      dragging = true;
      hold(true);
    }
    schedule();
  }

  function schedule() {
    if (dragging && frame === undefined) frame = requestAnimationFrame(paint);
  }

  function paint(time: number) {
    frame = undefined;
    const y = pointer.clientY;
    const distance = Math.min(y, window.innerHeight - y);
    if (distance < EDGE) {
      const seconds = previousTime === undefined ? 1 / 60 : Math.min(time - previousTime, 50) / 1000;
      const direction = y < window.innerHeight / 2 ? -1 : 1;
      window.scrollBy(0, direction * MAX_SPEED * seconds * Math.min(1, 1 - distance / EDGE));
      previousTime = time;
      schedule();
    } else previousTime = undefined;
    const target = locate(pointer, kind, ids);
    if (!target) {
      if (last) marker.hidden = true;
      last = undefined;
      return;
    }
    const { box, above, body } = target;
    const label = body.action === 'create' ? 'Создать новую группу' : kind === 'groups' ? 'Группы' : 'Видео';
    const text = `${label} · ${ids.length}`;
    const { left, width } = box;
    const top = above ? box.top : box.bottom;
    if (last && last.left === left && last.top === top && last.width === width && last.text === text) return;
    if (last?.text !== text) marker.dataset.label = text;
    marker.style.left = `${left}px`;
    marker.style.top = `${top}px`;
    marker.style.width = `${width}px`;
    if (!last) marker.hidden = false;
    last = { left, top, width, text };
  }

  function release(event: PointerEvent) {
    if (event.pointerId !== start.pointerId) return;
    const target = dragging ? locate(event, kind, ids) : null;
    cancel();
    if (target) send(target.body);
  }

  function cancel() {
    if (signal.aborted) return;
    controller.abort();
    if (frame !== undefined) cancelAnimationFrame(frame);
    if (grip.hasPointerCapture(start.pointerId)) grip.releasePointerCapture(start.pointerId);
    marker.hidden = true;
    if (dragging) hold(false);
    dragging = false;
  }
}

// Pointer capture keeps event.target on the grip even as rows scroll past it.
function locate(pointer: PointerEvent, kind: Kind, ids: number[]) {
  const element = document.elementFromPoint(pointer.clientX, pointer.clientY);
  if (!element) return null;
  const group = element.closest<HTMLElement>('[data-q-group]');
  if (!group) return null;
  const gid = Number(group.dataset.qGroup);
  const job = element.closest<HTMLElement>('[data-q-job]');
  const gap = element.closest<HTMLElement>('[data-q-gap]');
  const box = (gap ?? (kind === 'jobs' ? job : null) ?? group).getBoundingClientRect();
  const above = pointer.clientY < box.top + box.height / 2;
  const id = kind === 'groups' ? gid : Number(job?.dataset.qJob);
  let body: Request;
  if (kind === 'jobs' && gap)
    body = { action: 'create', ids, ...(gap.dataset.qGap === 'above' ? { after: gid } : { before: gid }) };
  else if (kind === 'jobs' && !job) body = { action: 'jobs', ids, target: gid, after: 'end' };
  else body = { action: kind, ids, target: gid, ...(above ? { after: id } : { before: id }) };
  return { box, above, body };
}
