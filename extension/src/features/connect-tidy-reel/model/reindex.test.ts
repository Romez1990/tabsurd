import { afterEach, describe, expect, it, vi } from 'vitest';
import { reindexModels } from './reindex';

afterEach(() => vi.unstubAllGlobals());

function answer(status: number, body: string | null = null) {
  const sent: Request[] = [];
  vi.stubGlobal('fetch', async (request: Request) => {
    sent.push(request.clone());
    return new Response(body, { status });
  });
  return sent;
}

describe('reindexModels', () => {
  it('asks the connected service to rebuild the index and waits for the answer', async () => {
    const sent = answer(204);
    expect(await reindexModels(47810, 'key')).toEqual({ ok: true });
    expect(sent).toHaveLength(1);
    const request = sent[0]!;
    expect(request.method).toBe('POST');
    expect(request.url).toBe('http://127.0.0.1:47810/api/library/models/reindex');
    expect(request.headers.get('Authorization')).toBe('Bearer key');
  });

  it('tells the detail of a refused answer', async () => {
    answer(500, JSON.stringify({ detail: 'Traversal failed' }));
    expect(await reindexModels(47810, 'key')).toEqual({ ok: false, reason: 'error', message: 'Traversal failed' });
  });

  it('tells when the service does not answer', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await reindexModels(47810, 'key')).toEqual({ ok: false, reason: 'unreachable' });
  });
});
