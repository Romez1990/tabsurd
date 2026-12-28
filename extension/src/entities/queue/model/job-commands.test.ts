import { afterEach, expect, it, vi } from 'vitest';
import { type LocalServiceSchemas, localServiceClient } from '@/shared/api';
import { jobCommands, runJobCommand } from './job-commands';

vi.mock('@/shared/api/local-service/connected', () => ({
  connectedClient: async () => localServiceClient(8123, 'key'),
  serviceErrorText: (status: number) => String(status),
}));
afterEach(() => {
  vi.unstubAllGlobals();
});

const match: LocalServiceSchemas['MatchingSelection'] = {
  groups: [],
  pause_groups: [],
  resume_groups: [],
  pause_jobs: [],
  resume_jobs: [],
  members: 0,
  hidden: 0,
  positions: {},
  jobs: [2, 1],
  retry_jobs: [1],
  unread_messages: { 2: [7, 8] },
  cancel_jobs: [2],
  delete_jobs: [1],
};
function record(current = match, fail = false) {
  const sent: string[] = [];
  vi.stubGlobal('window', { confirm: vi.fn(() => true) });
  vi.stubGlobal('fetch', async (request: Request) => {
    const path = new URL(request.url).pathname;
    if (path.endsWith('/selection')) return Response.json(current);
    if (request.method === 'GET')
      return Response.json(
        current.delete_jobs.length && path.includes('/1/')
          ? { files: ['copy'], protected: [], confirmation: 'token' }
          : { files: [], protected: [], confirmation: null },
      );
    sent.push(`${path} ${await request.text()}`);
    return new Response(null, { status: fail && path.includes('/2/') ? 409 : 204 });
  });
  return sent;
}

it('offers one cancellation and targets only applicable jobs for retry and read', async () => {
  expect(jobCommands(match).map((x) => x.action)).toEqual(['retry', 'read', 'delete']);
  const sent = record();
  await runJobCommand('downloads', match.jobs, '', 'retry');
  await runJobCommand('downloads', match.jobs, '', 'read');
  expect(sent).toEqual([
    '/api/downloads/jobs/1/retry ',
    '/api/downloads/messages/7/read ',
    '/api/downloads/messages/8/read ',
  ]);
});
it('confirms once and submits every selected job, including jobs without files', async () => {
  const sent = record();
  const send = () => runJobCommand('recompress', match.jobs, '', 'delete');
  await Promise.all([send(), send()]);
  expect(window.confirm).toHaveBeenCalledTimes(1);
  expect(sent).toEqual([
    '/api/recompress/jobs/2/cancel {"confirmation":null}',
    '/api/recompress/jobs/1/cancel {"confirmation":"token"}',
  ]);
});
it('reports partial failure, continues and releases the pending command', async () => {
  const sent = record(match, true);
  await expect(runJobCommand('downloads', match.jobs, '', 'delete')).rejects.toThrow('2 ·');
  expect(sent).toHaveLength(2);
  record();
  await runJobCommand('downloads', match.jobs, '', 'delete');
});
it('stops when the selection changes and only offers plain cancellation for an entirely eligible set', async () => {
  const current = { ...match, delete_jobs: [] };
  expect(jobCommands(current).some((x) => x.action === 'cancel')).toBe(false);
  expect(jobCommands({ ...current, cancel_jobs: [2, 1] }).some((x) => x.action === 'cancel')).toBe(true);
  const sent = record({ ...match, jobs: [1] });
  await expect(runJobCommand('downloads', match.jobs, '', 'delete')).rejects.toThrow('изменилось');
  expect(sent).toEqual([]);
});

it('cancels the full plain selection without a dialog', async () => {
  const sent = record({ ...match, cancel_jobs: [2, 1], delete_jobs: [] });
  await runJobCommand('downloads', match.jobs, '', 'cancel');
  expect(window.confirm).not.toHaveBeenCalled();
  expect(sent).toEqual([
    '/api/downloads/jobs/2/cancel {"confirmation":null}',
    '/api/downloads/jobs/1/cancel {"confirmation":null}',
  ]);
});
it('does not send any cancellation after dismissing the combined confirmation', async () => {
  const sent = record();
  vi.mocked(window.confirm).mockReturnValue(false);
  await runJobCommand('downloads', match.jobs, '', 'delete');
  expect(sent).toEqual([]);
});
