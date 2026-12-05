import { afterEach, describe, expect, it, vi } from 'vitest';
import { reindexErrorText, reindexModels } from './reindex';

afterEach(() => vi.unstubAllGlobals());

function answer(status: number, body: string | null = null) {
  const sent: Request[] = [];
  vi.stubGlobal('fetch', async (request: Request) => {
    sent.push(request.clone());
    return new Response(body, { status });
  });
  return sent;
}

describe('reindexErrorText', () => {
  it('tells the port of the service that did not answer', () => {
    const result = { ok: false, reason: 'unreachable' } as const;
    expect(reindexErrorText(result, 47810)).toBe('Tidy Reel не отвечает на порту 47810: запущен ли локальный сервис?');
  });

  it('names the reason of a refused answer', () => {
    const result = { ok: false, reason: 'error', message: 'Traversal failed' } as const;
    expect(reindexErrorText(result, 47810)).toBe('Не удалось обновить модели: Traversal failed');
  });

  it('says nothing after a rebuilt index', () => {
    expect(reindexErrorText({ ok: true }, 47810)).toBeUndefined();
  });
});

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
