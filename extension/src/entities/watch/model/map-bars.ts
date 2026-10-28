import type { WatchMap } from '../api/watch';

export interface MapBar {
  /** From 0 to 1: how often the place was watched against the most watched place. */
  height: number;
  /** Most of its views came after a short seek back (watch_stats.md, section 3.5). */
  replayed: boolean;
}

/** The bars of a watch map, one per place of the video. */
export function mapBars(map: WatchMap): MapBar[] {
  const most = Math.max(0, ...map.views);
  return map.views.map((views, index) => ({
    height: most ? views / most : 0,
    replayed: views > 0 && (map.replays[index] ?? 0) * 2 >= views,
  }));
}
