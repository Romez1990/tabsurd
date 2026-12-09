import type { NowPlaying, VideoCard } from '../api/player';
import type { WatchMap } from '../api/watch';

/** Session state and the page port for the background player (player.md, sections 1–3). */
export const PLAYER_STATE_KEY = 'sharedPlayer';
export const PLAYER_LIVE_KEY = 'sharedPlayerLive';
export const PLAYER_PORT = 'shared-player';

type Read<T> = 'loading' | 'failed' | { data: T };

export interface PlayerVideo {
  key: string;
  source: 'vlc' | 'browser';
  videoId: number | null;
  fileId: number | null;
  title: string;
  preview: string | null;
  url: string | null;
  tabId: number | null;
}

export interface PlayerPosition {
  key: string;
  position: number;
  length: number;
  queue: NowPlaying['queue'];
  loop: boolean;
  hasNext: boolean;
  hasPrevious: boolean;
  map: WatchMap | null;
}

export type Playing = PlayerVideo & Omit<PlayerPosition, 'map'>;

export interface SharedPlayer {
  video: PlayerVideo;
  closed: boolean;
  card: Read<VideoCard>;
  previewRevision?: number;
}

/** Whether closing the player still hides the selected video (player.md, section 1). */
export function remainsClosed(previous: SharedPlayer | null, next: PlayerVideo): boolean {
  return previous?.closed === true && previous.video.key === next.key;
}
