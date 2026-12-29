import { afterEach, describe, expect, it, vi } from 'vitest';
import { updateSettings } from '@/shared/config';
import { localServiceClient } from './client';
import {
  doneKeptOriginal,
  moveQueueGroup,
  moveQueueItem,
  playQueueItem,
  queueGroupAction,
  queueItemAction,
  setQueuePause,
} from './queue-actions';

vi.mock('./connected', () => ({
  connectedClient: async () => localServiceClient(8123, 'key'),
  serviceErrorText: (status: number) => `Ошибка ${status}`,
}));

/** The requests the module sends, as «METHOD path body». */
function recordRequests(status = 204) {
  const sent: string[] = [];
  vi.stubGlobal('fetch', async (request: Request) => {
    const url = new URL(request.url);
    const body = request.method === 'POST' || request.method === 'PUT' ? await request.text() : '';
    sent.push(`${request.method} ${url.pathname}${url.search}${body ? ` ${body}` : ''}`);
    return new Response(null, { status });
  });
  return sent;
}

describe('actions on both queues', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('does not silently confirm again if the files change during the dialog', async () => {
    const confirm = vi.fn().mockReturnValue(true);
    vi.stubGlobal('window', { confirm });
    const fetch = vi.fn(async () =>
      Response.json({ missing: ['clip_censored.mp4'], confirmation: 'choice' }, { status: 428 }),
    );
    vi.stubGlobal('fetch', fetch);
    await expect(doneKeptOriginal('downloads', 2)).rejects.toThrow('Список файлов изменился');
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('returns to the waiting download or confirms only the missing files shown by the service', async () => {
    const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    vi.stubGlobal('window', { confirm });
    const sent: string[] = [];
    vi.stubGlobal('fetch', async (request: Request) => {
      const body = await request.text();
      sent.push(body);
      if (body) return new Response(null, { status: 204 });
      return Response.json({ missing: ['clip_censored.jpg'], confirmation: 'choice' }, { status: 428 });
    });
    await doneKeptOriginal('downloads', 2);
    expect(sent).toEqual(['']);
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('clip_censored.jpg'));
    await doneKeptOriginal('downloads', 2);
    expect(sent).toEqual(['', '', JSON.stringify({ confirmation: 'choice' })]);
  });

  it('only sends a deletion token after the listed files are confirmed', async () => {
    const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    const sent: string[] = [];
    vi.stubGlobal('window', { confirm });
    vi.stubGlobal('fetch', async (request: Request) => {
      if (request.method === 'GET') {
        return Response.json({ files: ['D:/copy.mp4'], protected: ['Оригинал'], confirmation: 'token' });
      }
      sent.push(await request.text());
      return new Response(null, { status: 204 });
    });

    await queueGroupAction('downloads', 4, 'cancel');
    expect(sent).toEqual([]);
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('D:/copy.mp4'));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Оригинал'));
    await queueGroupAction('downloads', 4, 'cancel');
    expect(sent.map((body) => JSON.parse(body))).toEqual([{ confirmation: 'token' }]);
  });

  it.each(['downloads', 'recompress'] as const)('sends the same requests for %s', async (queue) => {
    const sent = recordRequests();
    await setQueuePause(queue, true);
    await queueGroupAction(queue, 4, 'resume');
    await queueGroupAction(queue, 4, 'cancel');
    await queueGroupAction(queue, 4, 'delete');
    await moveQueueGroup(queue, 4, null);
    await queueItemAction(queue, 9, 'pause');
    await moveQueueItem(queue, 9, 7);
    await moveQueueItem(queue, 9, 'end');
    await queueItemAction(queue, 9, 'cancel');
    await queueItemAction(queue, 9, 'retry');
    await queueItemAction(queue, 9, 'show');
    expect(sent).toEqual([
      `PUT /api/${queue}/pause {"paused":true}`,
      `POST /api/${queue}/groups/4/pause {"paused":false}`,
      `GET /api/${queue}/groups/4/cancel`,
      `POST /api/${queue}/groups/4/cancel {"confirmation":null}`,
      `DELETE /api/${queue}/groups/4`,
      `POST /api/${queue}/groups/4/move {"after":null}`,
      `POST /api/${queue}/jobs/9/pause {"paused":true}`,
      `POST /api/${queue}/jobs/9/move {"after":7}`,
      `POST /api/${queue}/jobs/9/move {"after":"end"}`,
      `GET /api/${queue}/jobs/9/cancel`,
      `POST /api/${queue}/jobs/9/cancel {"confirmation":null}`,
      `POST /api/${queue}/jobs/9/retry`,
      `POST /api/${queue}/jobs/9/show?which=compressed`,
    ]);
  });

  it.each(['downloads', 'recompress'] as const)('shows the kept original in %s', async (queue) => {
    const sent = recordRequests();
    await queueItemAction(queue, 2, 'show-original');
    expect(sent).toEqual([`POST /api/${queue}/jobs/2/show?which=original`]);
  });

  it.each(['downloads', 'recompress'] as const)('opens a file of %s with the asked which', async (queue) => {
    const sent = recordRequests();
    await playQueueItem(queue, 2, 'compressed');
    await playQueueItem(queue, 2, 'original');
    expect(sent).toEqual([
      `POST /api/${queue}/jobs/2/play?which=compressed`,
      `POST /api/${queue}/jobs/2/play?which=original`,
    ]);
  });

  it.each(['downloads', 'recompress'] as const)('appends a file from %s without opening it', async (queue) => {
    const sent = recordRequests();
    await playQueueItem(queue, 2, 'compressed', true);
    expect(sent).toEqual([`POST /api/${queue}/jobs/2/play?which=compressed&enqueue=true`]);
  });

  it('uses the current censored preference only for playback', async () => {
    const sent = recordRequests();
    await updateSettings({ preferCensored: true });
    try {
      await playQueueItem('downloads', 2, 'compressed');
      await queueItemAction('downloads', 2, 'show');
    } finally {
      await updateSettings({ preferCensored: false });
    }
    expect(sent).toEqual([
      'POST /api/downloads/jobs/2/play?which=compressed&prefer_censored=true',
      'POST /api/downloads/jobs/2/show?which=compressed',
    ]);
  });

  it('ends the wait of a file in the queue it belongs to', async () => {
    const sent = recordRequests();
    await doneKeptOriginal('downloads', 2);
    await doneKeptOriginal('recompress', 5);
    expect(sent).toEqual(['POST /api/downloads/jobs/2/original/done', 'POST /api/recompress/jobs/5/original/done']);
  });

  it('throws the text of a failed request', async () => {
    recordRequests(409);
    await expect(queueItemAction('recompress', 1, 'cancel')).rejects.toThrow('Ошибка 409');
  });
});
