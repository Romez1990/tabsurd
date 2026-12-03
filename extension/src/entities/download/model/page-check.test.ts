import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Check, checkVideo } from '../api/downloads';
import { checkBannerPage, readPageCheck, requestPageCheck, startPageChecks } from './page-check';

const { events, session } = vi.hoisted(() => ({
  events: {
    message: vi.fn(),
    alarm: vi.fn(),
    removed: vi.fn(),
    updated: vi.fn(),
  },
  session: new Map<string, unknown>(),
}));
vi.mock('@/shared/browser', () => ({
  browser: {
    runtime: {
      onMessage: { addListener: events.message },
      sendMessage: (request: unknown) =>
        new Promise((resolve) => events.message.mock.calls[0]?.[0](request, {}, resolve)),
    },
    tabs: {
      get: vi.fn(async () => ({ url: 'https://example.com/video' })),
      onRemoved: { addListener: events.removed },
      onUpdated: { addListener: events.updated },
      onActivated: { addListener: vi.fn() },
    },
    windows: { onFocusChanged: { addListener: vi.fn() }, onBoundsChanged: { addListener: vi.fn() } },
    alarms: { onAlarm: { addListener: events.alarm }, get: vi.fn(async () => ({ name: 'tabsurd.pageCheckCleanup' })) },
    storage: {
      session: {
        get: vi.fn(async (key: string | null) =>
          key === null ? Object.fromEntries(session) : { [key]: session.get(key) },
        ),
        remove: vi.fn(async (keys: string | string[]) => {
          for (const key of [keys].flat()) session.delete(key);
        }),
        set: vi.fn(async (entries: Record<string, unknown>) => {
          for (const [key, value] of Object.entries(entries)) session.set(key, value);
        }),
      },
    },
  },
}));
vi.mock('../api/downloads', () => ({ checkVideo: vi.fn() }));

const url = 'https://example.com/video';
const data = { video: { url } } as Check;

describe('shared page check', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    session.clear();
    vi.mocked(checkVideo).mockReset();
    startPageChecks();
  });
  afterEach(() => vi.restoreAllMocks());

  it('joins simultaneous checks and reuses the result on a later request', async () => {
    vi.mocked(checkVideo).mockResolvedValue(data);
    const first = checkBannerPage(1, url, 'video');
    const second = checkBannerPage(1, url, 'video');
    expect(second).toBe(first);
    await expect(first).resolves.toMatchObject({ data });
    await expect(checkBannerPage(1, url, 'video')).resolves.toMatchObject({ data });
    expect(checkVideo).toHaveBeenCalledTimes(1);
  });

  it('promotes an existing queued check ahead of passive checks when the popup opens', async () => {
    const finish: ((value: Check) => void)[] = [];
    vi.mocked(checkVideo).mockImplementation(() => new Promise((resolve) => finish.push(resolve)));
    const passive = [1, 2, 3, 4, 5].map((id) => checkBannerPage(id, url, 'video'));
    await vi.waitFor(() => expect(session.size).toBe(5));
    expect(finish).toHaveLength(3);
    const interactive = requestPageCheck(5, url, true);
    finish[0]!(data);
    await vi.waitFor(() => expect(finish).toHaveLength(4));
    expect((await readPageCheck(5, url))?.queued).toBeUndefined();
    expect((await readPageCheck(4, url))?.queued).toBe(true);
    finish[3]!(data);
    await expect(interactive).resolves.toBe(data);
    await vi.waitFor(() => expect(finish).toHaveLength(5));
    for (const complete of finish) complete(data);
    await Promise.all(passive);
  });

  it('does not reuse a result after ten minutes', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1000);
    vi.mocked(checkVideo).mockResolvedValue(data);
    await checkBannerPage(1, url, 'video');
    clock.mockReturnValue(601_000);
    await expect(readPageCheck(1, url)).resolves.toBeUndefined();
    await checkBannerPage(1, url, 'video');
    expect(checkVideo).toHaveBeenCalledTimes(2);
  });

  it('keeps the previous error while a popup retry runs and clears it on success', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.mocked(checkVideo).mockRejectedValueOnce(new Error('Previous failure'));
    await expect(checkBannerPage(1, url, 'video')).resolves.toMatchObject({ error: 'Previous failure' });
    let finish!: (value: Check) => void;
    vi.mocked(checkVideo).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const retry = requestPageCheck(1, url, true);
    await vi.waitFor(() => expect(finish).toBeDefined());
    await expect(readPageCheck(1, url)).resolves.toMatchObject({ pending: true, error: 'Previous failure' });
    finish(data);
    await expect(retry).resolves.toBe(data);
    expect((await readPageCheck(1, url))?.error).toBeUndefined();
  });

  it('deletes expired errors but keeps fresh results during the cleanup alarm', async () => {
    session.set('tabsurd.pageCheck.1', { url, kind: 'video', error: 'Expired', expiresAt: Date.now() - 1 });
    session.set('tabsurd.pageCheck.2', { url, kind: 'video', data, expiresAt: Date.now() + 60_000 });
    events.alarm.mock.calls[0]?.[0]({ name: 'tabsurd.pageCheckCleanup' });
    await vi.waitFor(() => expect(session.has('tabsurd.pageCheck.1')).toBe(false));
    expect(session.has('tabsurd.pageCheck.2')).toBe(true);
  });

  it('ignores a pending entry left by an interrupted background process', async () => {
    session.set('tabsurd.pageCheck.1', { url, kind: 'video', pending: true, expiresAt: Date.now() + 1000 });
    vi.mocked(checkVideo).mockResolvedValue(data);
    await expect(checkBannerPage(1, url, 'video')).resolves.toMatchObject({ data });
    expect(checkVideo).toHaveBeenCalledTimes(1);
  });
});
