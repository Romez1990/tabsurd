import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { getServerStatus, onLocalSocket, requestServerCheck, startServerStatus } from './server-status';

vi.mock('@/shared/config', () => ({
  getSettings: async () => ({ localServiceKey: 'key', localServicePort: 47810, syncServerUrl: 'https://sync.test' }),
}));

describe('server status', () => {
  afterEach(() => {
    fakeBrowser.reset();
    vi.unstubAllGlobals();
  });

  it('keeps both servers when their checks write at the same time', async () => {
    // Tidy Reel answers its settings, the sync server does not answer at all.
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('sync.test')) throw new TypeError('Failed to fetch');
        return new Response('{}');
      }),
    );
    startServerStatus();
    onLocalSocket('online');
    requestServerCheck('sync');
    await vi.waitFor(async () => {
      expect(await getServerStatus('local')).toBe('online');
      expect(await getServerStatus('sync')).toBe('offline');
    });
  });
});
