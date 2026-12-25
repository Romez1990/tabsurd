import type { Observation } from '@/entities/observation';

/**
 * Watch tracking on a page (docs/extension/specification.md, section 3.4; docs/extension/technologies.md,
 * section 2.7): every HTML5 player of the page, in any frame, gives raw observations — opening, playing,
 * pause, seeking, the position and the length. Sessions are counted by the local service, not here
 * (tidy-reel/docs/Prime Time/watch_stats.md, section 3.6).
 */

/** While playing, the position is told this often: the service sees short seeks back by it. */
export const HEARTBEAT_MS = 1000;

/** What the page tells about the video: taken when the player gives its first observation. */
export interface PageInfo {
  url: string;
  title: string | null;
  channelUrl: string | null;
  channelTitle: string | null;
  thumbnailUrl: string | null;
}

/** What the tracker reads of a player element; a `HTMLMediaElement` fits. */
export interface MediaLike {
  currentTime: number;
  duration: number;
  paused: boolean;
  ended: boolean;
  currentSrc: string;
}

interface PlayerState {
  id: string;
  seq: number;
  src: string;
  lastAt: number;
  state: Observation['state'] | null;
}

export class PlayerTracker {
  private readonly players = new Map<MediaLike, PlayerState>();

  constructor(
    private readonly send: (observation: Observation, reason: 'progress' | 'seek' | 'update') => void,
    private readonly page: () => PageInfo,
    private readonly now: () => number = Date.now,
    private readonly newId: () => string = () => crypto.randomUUID(),
  ) {}

  /** A media event of a player of the page (they do not bubble, so they are caught on `document`). */
  onEvent(media: MediaLike, type: string): void {
    const player = this.playerOf(media);
    const state: Observation['state'] = media.ended ? 'stopped' : media.paused ? 'paused' : 'playing';
    if (type === 'timeupdate') {
      if (state !== 'playing' || this.now() - player.lastAt < HEARTBEAT_MS) return;
    } else if (!TOLD.has(type)) {
      return;
    }
    this.observe(media, player, state, type === 'timeupdate' ? 'progress' : type === 'seeked' ? 'seek' : 'update');
  }

  /** The page is leaving: every player still going is stopped. */
  stopAll(): void {
    for (const [media, player] of this.players) {
      if (player.state && player.state !== 'stopped') this.observe(media, player, 'stopped');
    }
  }

  private playerOf(media: MediaLike): PlayerState {
    const known = this.players.get(media);
    // Another video in the same element (the next one of a playlist) is another player for the service.
    if (known && known.src === media.currentSrc) return known;
    if (known?.state && known.state !== 'stopped') this.observe(media, known, 'stopped');
    const player: PlayerState = { id: this.newId(), seq: 0, src: media.currentSrc, lastAt: 0, state: null };
    this.players.set(media, player);
    return player;
  }

  private observe(
    media: MediaLike,
    player: PlayerState,
    state: Observation['state'],
    reason: 'progress' | 'seek' | 'update' = 'update',
  ): void {
    const page = this.page();
    const at = this.now();
    this.send(
      {
        player_id: player.id,
        seq: player.seq,
        at: new Date(at).toISOString(),
        state,
        position: Math.max(0, media.currentTime || 0),
        length: Number.isFinite(media.duration) && media.duration > 0 ? media.duration : null,
        url: page.url,
        title: page.title,
        channel_url: page.channelUrl,
        channel_title: page.channelTitle,
        thumbnail_url: page.thumbnailUrl,
      },
      reason,
    );
    player.seq += 1;
    player.lastAt = at;
    player.state = state;
  }
}

/** The events told at once; `timeupdate` only as the heartbeat. */
const TOLD = new Set(['play', 'playing', 'pause', 'seeked', 'ended', 'loadedmetadata']);

/** The events the page script listens to on `document`, in the capture phase. */
export const MEDIA_EVENTS = [...TOLD, 'timeupdate'];
