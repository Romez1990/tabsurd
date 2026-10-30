import type { WatchMap } from '@/entities/watch';
import { type ServiceMessage, useServiceTopic } from '@/shared/api';

type WatchMapSnapshot = Extract<ServiceMessage, { watch_map: unknown }>['watch_map'];

/**
 * The map of the video playing from a snapshot of the topic: a snapshot of another video (the one before) is not
 * shown. undefined — the map has not come yet; null — the video has no map (a short one, nothing watched).
 */
export function mapOf(snapshot: WatchMapSnapshot | null, videoId: number | null): WatchMap | null | undefined {
  if (videoId === null) return null;
  return snapshot?.video_id === videoId ? snapshot.map : undefined;
}

/**
 * The watch map of the video playing, again after each written session, about every 10 seconds while it plays
 * (docs/extension/pages/player.md, section 3.1). A new video is a new subscription; a hidden tab unsubscribes.
 */
export function usePlayingMap(videoId: number | null): WatchMap | null | undefined {
  const { snapshot } = useServiceTopic('watch_map', videoId === null ? null : { video_id: videoId });
  return mapOf(snapshot, videoId);
}
