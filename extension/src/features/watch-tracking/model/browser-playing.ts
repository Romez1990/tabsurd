import { useEffect } from 'react';
import type { Observation } from '@/entities/observation';
import { browser } from '@/shared/browser';
import { MINUTE } from '@/shared/lib';
import { useVisibleState } from '@/shared/ui';

/** The last observation of a player in a tab and its tab, kept by the background script for the player. */
export const BROWSER_PLAYING_KEY = 'browserPlaying';
/** A paused video stays in the player this long; then nothing plays any more. */
const PAUSED_SHOWN_MS = 10 * MINUTE;

/** The video of a tab the player shows: the last observation and the tab it came from. */
export interface BrowserPlaying {
  observation: Observation;
  /** Null when the sender had no tab. */
  tabId: number | null;
}

/** Whether the last observation is still a video that plays: playing, or paused not long ago. */
export function isStillPlaying(observation: Observation | null, now = Date.now()): boolean {
  if (!observation || observation.state === 'stopped') return false;
  return observation.state === 'playing' || now - Date.parse(observation.at) < PAUSED_SHOWN_MS;
}

/** The video playing in a tab of the browser, or null (docs/extension/pages/player.md, section 1). */
export function useBrowserPlaying(): BrowserPlaying | null {
  const [playing, setPlaying] = useVisibleState<BrowserPlaying | null>(null);
  useEffect(() => {
    const read = (value: unknown) => {
      const stored = (value as BrowserPlaying | undefined) ?? null;
      setPlaying(stored && isStillPlaying(stored.observation) ? stored : null);
    };
    void browser.storage.session.get(BROWSER_PLAYING_KEY).then((all) => read(all[BROWSER_PLAYING_KEY]));
    const listener = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      if (area === 'session' && BROWSER_PLAYING_KEY in changes) read(changes[BROWSER_PLAYING_KEY]?.newValue);
    };
    browser.storage.onChanged.addListener(listener);
    return () => browser.storage.onChanged.removeListener(listener);
  }, [setPlaying]);
  return playing;
}
