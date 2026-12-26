import { expect, it } from 'vitest';
import { videoJobLink, videoStatusLabel } from './label';

const status = {
  job_queue: null,
  job_id: null,
  queue_stage: null,
  file_id: null,
  queued: null,
  downloaded: 'clip.mp4',
  no_music: false,
  paused: false,
  reupload: false,
};

it('keeps a reupload label without a link in the trash', () => {
  const reupload = { ...status, reupload: true };
  expect(videoStatusLabel(reupload)).toBe('Перезалив');
  expect(videoJobLink(reupload)).toBeNull();
  expect(videoJobLink({ ...reupload, job_queue: 'downloads', job_id: 14 })).toBe('#downloads?job=14');
});

it.each(['downloads', 'recompress'] as const)('links compression to its owning queue %s', (queue) => {
  const work = { ...status, queue_stage: 'compression', job_queue: queue, job_id: 17 } as const;
  expect(videoStatusLabel(work)).toBe('В очереди сжатия');
  expect(videoJobLink(work)).toBe(`#${queue}?job=17`);
});
