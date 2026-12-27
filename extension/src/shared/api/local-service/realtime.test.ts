import { describe, expect, it, vi } from 'vitest';
import { connectToService, FIRST_RETRY_MS, followPageVisibility, LAST_RETRY_MS, nextRetryDelay } from './realtime';

describe('nextRetryDelay', () => {
  it('starts at 5 seconds and doubles up to a minute', () => {
    expect(nextRetryDelay(null)).toBe(FIRST_RETRY_MS);
    expect(nextRetryDelay(FIRST_RETRY_MS)).toBe(10_000);
    expect(nextRetryDelay(40_000)).toBe(LAST_RETRY_MS);
    expect(nextRetryDelay(LAST_RETRY_MS)).toBe(LAST_RETRY_MS);
  });
});

vi.mock('@/shared/config', () => ({
  getSettings: async () => ({ localServiceKey: 'key', localServicePort: 47810 }),
}));

describe('connectToService', () => {
  it('reports online once per connection and delivers every message', async () => {
    const sockets: TestSocket[] = [];
    class TestSocket {
      static readonly OPEN = 1;
      readonly readyState = TestSocket.OPEN;
      send = vi.fn();
      onopen?: () => void;
      onmessage?: (event: { data: string }) => void;
      onclose?: () => void;

      constructor() {
        sockets.push(this);
      }

      close() {}
    }

    vi.stubGlobal('WebSocket', TestSocket);
    const onMessage = vi.fn();
    const onOnline = vi.fn();
    const onSubscribed = vi.fn();
    const connection = connectToService({ onMessage, onOnline, onSubscribed });
    connection.subscribe({ trash: true });
    expect(onSubscribed).not.toHaveBeenCalled();
    const page = Object.assign(new EventTarget(), { visibilityState: 'hidden' });
    vi.stubGlobal('document', page);
    const stop = followPageVisibility(connection);
    try {
      await vi.waitFor(() => expect(sockets).toHaveLength(1));
      sockets[0]?.onopen?.();
      expect(sockets[0]?.send).toHaveBeenLastCalledWith(
        JSON.stringify({ subscribe: { trash: true }, periodic: false }),
      );
      page.visibilityState = 'visible';
      page.dispatchEvent(new Event('visibilitychange'));
      expect(sockets[0]?.send).toHaveBeenLastCalledWith(JSON.stringify({ periodic: true }));
      page.visibilityState = 'hidden';
      page.dispatchEvent(new Event('visibilitychange'));
      expect(sockets[0]?.send).toHaveBeenLastCalledWith(JSON.stringify({ periodic: false }));
      const message = { data: '{"type":"ping"}' };
      sockets[0]?.onmessage?.(message);
      sockets[0]?.onmessage?.(message);
      sockets[0]?.onclose?.();
      connection.reopen();
      await vi.waitFor(() => expect(sockets).toHaveLength(2));
      sockets[1]?.onopen?.();
      expect(sockets[1]?.send).toHaveBeenLastCalledWith(
        JSON.stringify({ subscribe: { trash: true }, periodic: false }),
      );
      sockets[1]?.onmessage?.(message);
      expect(onOnline.mock.calls).toEqual([[true], [false], [true]]);
      expect(onMessage).toHaveBeenCalledTimes(3);
      expect(onSubscribed).toHaveBeenCalledTimes(2);
      sockets[0]?.onopen?.();
      sockets[0]?.onmessage?.(message);
      expect(onSubscribed).toHaveBeenCalledTimes(2);
      expect(onMessage).toHaveBeenCalledTimes(3);
      connection.subscribe({ downloads: { subscription_id: 3 } });
      expect(onSubscribed).toHaveBeenCalledTimes(3);
    } finally {
      stop();
      connection.close();
      vi.unstubAllGlobals();
    }
  });
});
