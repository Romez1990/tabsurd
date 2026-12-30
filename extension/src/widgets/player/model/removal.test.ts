import { expect, it } from 'vitest';
import { toggleVersion } from './removal';

const videos = ['clip.mp4', 'clip_censored.mp4', 'clip_censored_2.mp4'];
const plan = { videos, original: 'clip.mp4', selected: videos };

it('keeps the original when a version is kept', () => {
  expect(toggleVersion(plan, 'clip_censored.mp4')).toEqual(['clip_censored_2.mp4']);
});

it('selects the whole family when removing the original', () => {
  expect(toggleVersion({ ...plan, selected: [] }, 'clip.mp4')).toEqual(videos);
});

it('allows removing only the versions or clearing the selection', () => {
  expect(toggleVersion(plan, 'clip.mp4')).toEqual(videos.slice(1));
  expect(toggleVersion({ ...plan, selected: ['clip_censored.mp4'] }, 'clip_censored.mp4')).toEqual([]);
});
