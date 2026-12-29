import Button from '@mui/material/Button';
import { type MouseEvent, useEffect } from 'react';
import type { QueueSource } from '../api/player';
import type { QueueStart } from '../api/watch';

type Context = { fileId: number; source: QueueSource | null; left: number; top: number };

function sourceOf(queue: QueueStart): QueueSource {
  return { kind: queue.request.op, request: JSON.stringify(queue.request), skipped: [] };
}

export const queueEvents = /* @__PURE__ */ new EventTarget() as EventTarget & {
  page?: QueueSource | null;
  context?: Context;
};

export function queueMenu(event: MouseEvent, fileId: number, queue?: QueueStart) {
  event.preventDefault();
  event.stopPropagation();
  queueEvents.context = { fileId, source: queue ? sourceOf(queue) : null, left: event.clientX, top: event.clientY };
  queueEvents.dispatchEvent(new Event('context'));
}

export function SourceButton({ queue }: { queue: QueueStart | undefined }) {
  const request = queue && JSON.stringify(queue.request);
  const kind = queue?.request.op;
  useEffect(() => {
    queueEvents.page = request && kind ? { request, kind, skipped: [] } : null;
    queueEvents.dispatchEvent(new Event('page'));
    return () => {
      queueEvents.page = null;
      queueEvents.dispatchEvent(new Event('page'));
    };
  }, [request, kind]);
  if (!queue) return null;
  return (
    <Button size="small" onClick={() => queueEvents.dispatchEvent(new Event('source'))}>
      Использовать как источник продолжения
    </Button>
  );
}
