import type { Observation } from '@/entities/observation';

/** The last video started in a tab (player.md, section 1). */
export const BROWSER_PLAYING_KEY = 'browserPlaying';

export interface BrowserPlaying {
  observation: Observation;
  tabId: number | null;
  startedAt?: string;
}

/** Keep the last started browser video selected while earlier players report positions (player.md, section 1). */
export function selectBrowserPlayback(
  current: BrowserPlaying | undefined,
  observation: Observation,
  tabId: number | null,
  observed: Map<string, Observation['state']>,
): BrowserPlaying | undefined {
  const prior = observed.get(observation.player_id);
  if (observation.state === 'stopped') observed.delete(observation.player_id);
  else observed.set(observation.player_id, observation.state);
  const samePlayer = current?.observation.player_id === observation.player_id;
  if (samePlayer && current.observation.seq >= observation.seq) return undefined;
  const starts =
    observation.state === 'playing' &&
    (samePlayer
      ? current.observation.state !== 'playing'
      : prior === 'paused' || (!prior && (!current || observation.seq === 0)));
  if (!samePlayer && !starts) return undefined;
  const startedAt = starts ? observation.at : current?.startedAt;
  return { observation, tabId, ...(startedAt ? { startedAt } : {}) };
}
