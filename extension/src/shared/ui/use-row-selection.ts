import { useEffect, useState } from 'react';
import { LIST_ITEM_ATTRIBUTE } from './ListPanel';

/** The frame of the row that the keys act on. */
export const SELECTED_ROW_SX = { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 } as const;

/**
 * The row of a list chosen by `↑`/`↓` and `J`/`K` (docs/extension/hotkeys.md, section 2). Rows are known by their
 * `LIST_ITEM_ATTRIBUTE` key. The place is kept, so after a row is removed the next one is chosen.
 */
export function useRowSelection(keys: readonly string[]): {
  selected: string | null;
  move: (delta: number) => void;
  clear: () => void;
} {
  const [place, setPlace] = useState<number | null>(null);
  const clamped = place === null || keys.length === 0 ? null : Math.min(place, keys.length - 1);
  const selected = clamped === null ? null : (keys[clamped] ?? null);

  useEffect(() => {
    if (selected === null) return;
    document.querySelector(`[${LIST_ITEM_ATTRIBUTE}="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  const move = (delta: number) => {
    if (keys.length === 0) return;
    setPlace(
      clamped === null ? (delta > 0 ? 0 : keys.length - 1) : Math.min(keys.length - 1, Math.max(0, clamped + delta)),
    );
  };
  return { selected, move, clear: () => setPlace(null) };
}

/** The keys `↑`/`↓` and `J`/`K` for `useRowSelection`: the second one is the other half of the pair. */
export function selectionHotkeys(move: (delta: number) => void) {
  return [
    { keys: ['ArrowDown', 'KeyJ'], shown: '↑↓ J K', label: 'выбор', run: () => move(1) },
    { keys: ['ArrowUp', 'KeyK'], shown: '↑ K', label: 'вверх', secondary: true, run: () => move(-1) },
  ];
}
