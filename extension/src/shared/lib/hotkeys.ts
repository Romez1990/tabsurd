import { useEffect, useRef } from 'react';

/** Keys of the extension pages (docs/extension/hotkeys.md, section 2). */
export interface Hotkey {
  /** Values of `KeyboardEvent.key` or `.code`: `ArrowDown`, `KeyJ`, `Delete`, `/`, `?`. Letters go by `code`, so any layout works. */
  keys: readonly string[];
  /** How the key is written in hints: `↑↓ J K`. */
  shown: string;
  /** What it does, for the reminder line and the cheat sheet: `выбор`. */
  label: string;
  run: (event: KeyboardEvent) => void;
  /** Works while a text field has the focus (`Esc`). */
  inField?: boolean;
  /** The other half of a pair (`↑` after `↓`): left out of the reminder line and the cheat sheet. */
  secondary?: boolean;
}

/** A field where typing goes: the keys of the page must not take it. */
export function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

/** A focused button or link handles Enter itself. */
function isActivatable(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.closest('button, a, [role="button"], [role="menuitem"]') !== null;
}

export function matchesHotkey(event: KeyboardEvent, hotkey: Hotkey): boolean {
  if (event.ctrlKey || event.altKey || event.metaKey) return false;
  return hotkey.keys.some((key) => event.key === key || event.code === key);
}

/**
 * Page keys: work when the focus is not in a field (`inField` keys work in one), not while a dialog is open, and
 * `Enter` leaves a focused button alone. The first matching key runs and the event does not go further.
 */
export function useHotkeys(hotkeys: readonly Hotkey[]): void {
  const latest = useRef(hotkeys);
  latest.current = hotkeys;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.isComposing || event.defaultPrevented) return;
      const typing = isTypingTarget(event.target);
      const dialogOpen = document.querySelector('[role="dialog"]') !== null;
      const hotkey = latest.current.find((h) => matchesHotkey(event, h));
      if (!hotkey || (typing && !hotkey.inField) || (dialogOpen && !hotkey.inField)) return;
      if (event.key === 'Enter' && isActivatable(event.target)) return;
      event.preventDefault();
      hotkey.run(event);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
}

/** The marker of the field that `/` jumps to. */
export const SEARCH_FIELD_ATTRIBUTE = 'data-search-field';

/** `/`: the focus goes to the search or filter field of the page. */
export function focusSearchField(): void {
  const marked = document.querySelector<HTMLElement>(`[${SEARCH_FIELD_ATTRIBUTE}]`);
  const field = marked?.matches('input, textarea') ? marked : marked?.querySelector<HTMLElement>('input, textarea');
  field?.focus();
}

/** The title of a button that has a key: «Удалить — Del». */
export function hotkeyTitle(title: string, shown: string): string {
  return `${title} — ${shown}`;
}
