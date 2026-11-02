import { useCallback, useEffect } from 'react';
import { browser } from '@/shared/browser';
import { useVisibleState } from '@/shared/ui';

/**
 * The player closed by its cross (docs/extension/pages/player.md, section 1): only on the side of the extension, in
 * `chrome.storage.session` for every extension page and after a reload, until a playback starts.
 */
export const PLAYER_CLOSED_KEY = 'playerClosed';

/**
 * What plays now in each source: a key of the video while it plays, null while nothing plays there (paused, stopped,
 * nothing). A start is a key that was not there before.
 */
export interface LivePlayback {
  vlc: string | null;
  browser: string | null;
}

/** The closed player: what played when it was closed; a source that stops playing since then is forgotten. */
export type PlayerClosed = LivePlayback;

/**
 * The closed state after what plays now: null — the player shows again, because a playback started (another video,
 * or the same one after a pause); else the closed state with the sources that stopped forgotten, so their next start
 * counts.
 */
export function closedAfter(closed: PlayerClosed, live: LivePlayback): PlayerClosed | null {
  const sources = ['vlc', 'browser'] as const;
  if (sources.some((source) => live[source] !== null && live[source] !== closed[source])) return null;
  return { vlc: live.vlc && closed.vlc, browser: live.browser && closed.browser };
}

/** Returns whether the player is closed and its closing; every open extension page follows it. */
export function usePlayerClosed({ vlc, browser: inTab }: LivePlayback): [boolean, () => void] {
  const [closed, setClosed] = useVisibleState<PlayerClosed | null>(null);
  useEffect(() => {
    const read = (value: unknown) => setClosed(closedOf(value));
    void browser.storage.session.get(PLAYER_CLOSED_KEY).then((all) => read(all[PLAYER_CLOSED_KEY]));
    const listener = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      if (area === 'session' && PLAYER_CLOSED_KEY in changes) read(changes[PLAYER_CLOSED_KEY]?.newValue);
    };
    browser.storage.onChanged.addListener(listener);
    return () => browser.storage.onChanged.removeListener(listener);
  }, [setClosed]);
  useEffect(() => {
    if (!closed) return;
    const next = closedAfter(closed, { vlc, browser: inTab });
    if (next?.vlc === closed.vlc && next?.browser === closed.browser) return;
    setClosed(next);
    if (next) void browser.storage.session.set({ [PLAYER_CLOSED_KEY]: next });
    else void browser.storage.session.remove(PLAYER_CLOSED_KEY);
  }, [closed, vlc, inTab, setClosed]);
  const close = useCallback(() => {
    const next = { vlc, browser: inTab };
    setClosed(next);
    void browser.storage.session.set({ [PLAYER_CLOSED_KEY]: next });
  }, [vlc, inTab, setClosed]);
  return [closed !== null, close];
}

/** The stored value checked on the way in: anything else is an open player. */
function closedOf(value: unknown): PlayerClosed | null {
  const stored = value as Partial<PlayerClosed> | null | undefined;
  if (!stored || typeof stored !== 'object') return null;
  return {
    vlc: typeof stored.vlc === 'string' ? stored.vlc : null,
    browser: typeof stored.browser === 'string' ? stored.browser : null,
  };
}
