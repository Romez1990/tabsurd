// UI.md: show feedback only for operations still pending after 200 ms.
const WINDOW_DELAY_MS = 200;

type Queue = 'downloads' | 'recompress';
type Action = 'filters' | 'page';
type Outcome = 'ok' | 'replaced' | 'closed' | 'error';

interface Sample {
  finished_at: string;
  kind: 'ws.response' | 'ui.display';
  operation: Queue;
  reason: Action | 'initial' | 'changed' | 'resubscribe';
  outcome: Outcome;
  duration_ms: number;
  subscription_id: number | null;
}

/** One active queue window per page connection (queues.md, section 6.1). */
export class QueueTiming {
  private request?: { id: number; start: number; reason: Sample['reason'] };
  private display?: { id: number | null; start: number; reason: Action; locating: boolean; committed: boolean };
  private onWait?: (start: number | null) => void;
  private first = true;
  private actionNumber = 0;
  private cancelFrame?: () => void;

  constructor(
    private readonly operation: Queue,
    private readonly report: (sample: Sample) => void = (sample) => console.debug(sample),
  ) {}

  /** Follow the wait for data separately from the visible frames used for measurement. */
  watchWindow(setLoading: (loading: boolean) => void) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    this.onWait = (start) => {
      clearTimeout(timer);
      if (start === null) setLoading(false);
      else timer = setTimeout(() => setLoading(true), Math.max(0, start + WINDOW_DELAY_MS - performance.now()));
    };
    return () => {
      clearTimeout(timer);
      delete this.onWait;
    };
  }

  /** Capture the action before changing the address or asking React to render. */
  action(reason: Action, start = performance.now()) {
    this.finishDisplay('replaced', true);
    this.onWait?.(start);
    this.actionNumber += 1;
    this.display = { id: null, start, reason, locating: false, committed: false };
  }

  /** A filter change can show a provisional page while the service locates the anchor. */
  locate() {
    const action = this.actionNumber;
    const display = this.display;
    if (display?.reason === 'filters') display.locating = true;
    return (changesWindow: boolean) => {
      if (action !== this.actionNumber || display !== this.display) return false;
      if (display?.locating) {
        display.locating = false;
        if (changesWindow) {
          // Only the next subscription may complete this action.
          display.id = null;
          display.committed = false;
        } else if (display.committed && display.id !== null) this.committed(display.id);
      }
      return true;
    };
  }

  /** Bind only the next parameter change to the action, never an automatic retry. */
  replace(id: number, retry: boolean) {
    this.finishRequest('replaced');
    if (this.display?.id === null && !retry) this.display.id = id;
    else this.finishDisplay('replaced');
  }

  sent(id: number, start: number, retry: boolean) {
    this.request = { id, start, reason: this.first ? 'initial' : retry ? 'resubscribe' : 'changed' };
    this.first = false;
  }

  snapshot(id: number, received: number) {
    if (this.request?.id === id) this.finishRequest('ok', received);
  }

  /** Diffs of the same generation can replace the snapshot before the first visible frame. */
  committed(id: number) {
    if (this.display?.id !== id || this.request || this.cancelFrame) return;
    this.display.committed = true;
    if (this.display.locating) return;
    this.onWait?.(null);
    let frame: number | undefined;
    const schedule = () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      if (document.visibilityState !== 'visible') return;
      frame = requestAnimationFrame(() => {
        if (document.visibilityState !== 'visible') return;
        frame = requestAnimationFrame(() => {
          if (document.visibilityState === 'visible') this.finishDisplay('ok');
        });
      });
    };
    this.cancelFrame = () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', schedule);
    };
    document.addEventListener('visibilitychange', schedule);
    schedule();
  }

  stop(outcome: 'closed' | 'error') {
    this.finishRequest(outcome);
    this.finishDisplay(outcome);
    if (outcome === 'closed') this.first = true;
  }

  private finishRequest(outcome: Outcome, end = performance.now()) {
    if (!this.request) return;
    this.emit('ws.response', this.request, outcome, end);
    delete this.request;
  }

  private finishDisplay(outcome: Outcome, continuing = false) {
    this.cancelFrame?.();
    delete this.cancelFrame;
    if (!this.display) return;
    this.emit('ui.display', this.display, outcome, performance.now());
    delete this.display;
    if (!continuing && outcome !== 'ok') this.onWait?.(null);
  }

  private emit(
    kind: Sample['kind'],
    measurement: { id: number | null; start: number; reason: Sample['reason'] },
    outcome: Outcome,
    end: number,
  ) {
    this.report({
      finished_at: new Date(performance.timeOrigin + end).toISOString(),
      kind,
      operation: this.operation,
      reason: measurement.reason,
      outcome,
      duration_ms: end - measurement.start,
      subscription_id: measurement.id,
    });
  }
}
