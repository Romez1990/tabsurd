import { describe, expect, it } from 'vitest';
import type { Observation } from '@/entities/observation';
import { HEARTBEAT_MS, type MediaLike, PlayerTracker } from './tracker';

const PAGE = {
  url: 'https://www.youtube.com/watch?v=x',
  title: 'Song',
  channelUrl: 'https://www.youtube.com/@chan',
  channelTitle: 'Chan',
  thumbnailUrl: 'https://i.ytimg.com/vi/x/hq.jpg',
};

function setup() {
  const sent: Observation[] = [];
  const reasons: string[] = [];
  let now = 1_000_000;
  let ids = 0;
  const tracker = new PlayerTracker(
    (observation, reason) => {
      reasons.push(reason);
      sent.push(observation);
    },
    () => PAGE,
    () => now,
    () => `p${++ids}`,
  );
  const media: MediaLike = { currentTime: 0, duration: 300, paused: true, ended: false, currentSrc: 'blob:a' };
  return { tracker, media, sent, reasons, tick: (ms: number) => (now += ms) };
}

describe('PlayerTracker', () => {
  it('distinguishes a seek while playing from the heartbeat', () => {
    const { tracker, media, reasons, tick } = setup();
    media.paused = false;
    tracker.onEvent(media, 'play');
    tick(HEARTBEAT_MS);
    tracker.onEvent(media, 'timeupdate');
    tracker.onEvent(media, 'seeked');
    expect(reasons).toEqual(['update', 'progress', 'seek']);
  });

  it('tells play and pause at once with the page and numbers the observations of a player', () => {
    const { tracker, media, sent } = setup();
    media.paused = false;
    tracker.onEvent(media, 'play');
    media.paused = true;
    media.currentTime = 12;
    tracker.onEvent(media, 'pause');
    expect(sent.map((o) => [o.player_id, o.seq, o.state, o.position])).toEqual([
      ['p1', 0, 'playing', 0],
      ['p1', 1, 'paused', 12],
    ]);
    expect(sent[0]).toMatchObject({ url: PAGE.url, title: 'Song', thumbnail_url: PAGE.thumbnailUrl, length: 300 });
  });

  it('tells the position while playing only once a heartbeat', () => {
    const { tracker, media, sent, tick } = setup();
    media.paused = false;
    tracker.onEvent(media, 'play');
    tick(HEARTBEAT_MS / 4);
    tracker.onEvent(media, 'timeupdate');
    tick(HEARTBEAT_MS);
    tracker.onEvent(media, 'timeupdate');
    expect(sent).toHaveLength(2);
  });

  it('makes another video in the same element another player and stops the first', () => {
    const { tracker, media, sent } = setup();
    media.paused = false;
    tracker.onEvent(media, 'play');
    media.currentSrc = 'blob:b';
    tracker.onEvent(media, 'play');
    expect(sent.map((o) => [o.player_id, o.state])).toEqual([
      ['p1', 'playing'],
      ['p1', 'stopped'],
      ['p2', 'playing'],
    ]);
  });

  it('stops the players still going when the page leaves, and not the stopped ones', () => {
    const { tracker, media, sent } = setup();
    media.paused = false;
    tracker.onEvent(media, 'play');
    tracker.stopAll();
    tracker.stopAll();
    expect(sent.map((o) => o.state)).toEqual(['playing', 'stopped']);
  });

  it('leaves an unknown length empty', () => {
    const { tracker, media, sent } = setup();
    media.duration = Number.POSITIVE_INFINITY;
    tracker.onEvent(media, 'loadedmetadata');
    expect(sent[0]).toMatchObject({ state: 'paused', length: null });
  });
});
