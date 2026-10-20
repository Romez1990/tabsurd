import { useEffect, useState } from 'react';
import {
  CARD_SIZE_DEFAULT,
  CARD_SIZE_MAX,
  CARD_SIZE_MIN,
  CARD_SIZE_STEP,
  type ListView,
  updateSettings,
  useSettings,
} from '@/shared/config';

/**
 * The view of the lists (docs/extension/specification.md, section 2): rows or a grid, the width of a card and the way
 * to move through a long list. One value for all lists, kept in the settings that Chrome syncs.
 */
export interface ListPrefs {
  view: ListView;
  cardSize: number;
  /** Lists scroll on instead of going by pages. */
  scroll: boolean;
  setView: (view: ListView) => void;
  /** `save` is off while the slider is dragged: the grid follows it, the settings are written when it is let go. */
  setCardSize: (size: number, save?: boolean) => void;
  setScroll: (scroll: boolean) => void;
}

/** The card width the settings allow: whole steps from the minimum to the maximum. */
export function fitCardSize(size: number): number {
  if (!Number.isFinite(size)) return CARD_SIZE_DEFAULT;
  const steps = Math.round((size - CARD_SIZE_MIN) / CARD_SIZE_STEP);
  return Math.min(CARD_SIZE_MAX, Math.max(CARD_SIZE_MIN, CARD_SIZE_MIN + steps * CARD_SIZE_STEP));
}

export function useListPrefs(): ListPrefs {
  const settings = useSettings();
  const [view, setViewState] = useState<ListView>('rows');
  const [cardSize, setCardSizeState] = useState(CARD_SIZE_DEFAULT);
  const [scroll, setScrollState] = useState(false);

  // The choice shows at once; the settings catch up, and a change made on another page arrives the same way.
  useEffect(() => {
    if (!settings) return;
    setViewState(settings.listView);
    setCardSizeState(fitCardSize(settings.cardSize));
    setScrollState(settings.listScroll);
  }, [settings]);

  return {
    view,
    cardSize,
    scroll,
    setView(next) {
      setViewState(next);
      void updateSettings({ listView: next });
    },
    setCardSize(next, save = true) {
      const size = fitCardSize(next);
      setCardSizeState(size);
      if (save) void updateSettings({ cardSize: size });
    },
    setScroll(next) {
      setScrollState(next);
      void updateSettings({ listScroll: next });
    },
  };
}
