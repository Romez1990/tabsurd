import { useCallback, useEffect } from 'react';
import { browser } from '@/shared/browser';
import { useVisibleState } from '@/shared/ui';

/**
 * The expanded player beside the page (docs/extension/pages/player.md, section 3): whether it is expanded and its
 * width, remembered in `chrome.storage.local` for every extension page and after a reload.
 */
export const PLAYER_PANEL_KEY = 'playerPanel';
export const DEFAULT_PANEL_WIDTH = 440;
const MIN_PANEL_WIDTH = 360;
/** The page keeps at least 30% of the window. */
const MAX_PANEL_SHARE = 0.7;

export interface PlayerPanelState {
  isExpanded: boolean;
  width: number;
}

const DEFAULT_STATE: PlayerPanelState = { isExpanded: false, width: DEFAULT_PANEL_WIDTH };

/** The width within 360 px and 70% of the window; a window narrower than that gets the minimum. */
export function clampPanelWidth(width: number, windowWidth: number): number {
  return Math.round(Math.max(MIN_PANEL_WIDTH, Math.min(width, windowWidth * MAX_PANEL_SHARE)));
}

/** Returns the remembered state and its change; every open extension page follows it. */
export function usePlayerPanel(): [PlayerPanelState, (change: Partial<PlayerPanelState>) => void] {
  const [state, setState] = useVisibleState<PlayerPanelState>(DEFAULT_STATE);
  useEffect(() => {
    const read = (value: unknown) => setState(panelStateOf(value));
    void browser.storage.local.get(PLAYER_PANEL_KEY).then((all) => read(all[PLAYER_PANEL_KEY]));
    const listener = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      if (area === 'local' && PLAYER_PANEL_KEY in changes) read(changes[PLAYER_PANEL_KEY]?.newValue);
    };
    browser.storage.onChanged.addListener(listener);
    return () => browser.storage.onChanged.removeListener(listener);
  }, [setState]);
  const change = useCallback(
    (part: Partial<PlayerPanelState>) => {
      const next = { ...state, ...part };
      setState(next);
      void browser.storage.local.set({ [PLAYER_PANEL_KEY]: next });
    },
    [state, setState],
  );
  return [state, change];
}

/** The stored value checked on the way in: anything else is the default. */
export function panelStateOf(value: unknown): PlayerPanelState {
  const stored = value as Partial<PlayerPanelState> | undefined;
  return {
    isExpanded: stored?.isExpanded === true,
    width: typeof stored?.width === 'number' && stored.width > 0 ? stored.width : DEFAULT_PANEL_WIDTH,
  };
}
