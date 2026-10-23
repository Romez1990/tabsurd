import { type ReactNode, useState } from 'react';
import { focusSearchField, type Hotkey, isTypingTarget, useHotkeys } from '@/shared/lib';
import { HotkeyHint } from './HotkeyHint';
import { HotkeysHelp } from './HotkeysHelp';

/**
 * The keys of an extension page (docs/extension/hotkeys.md, section 2): the page's own plus the common `/`, `Esc` and
 * `?`. Returns the reminder line and the cheat sheet, both to be put into the page.
 */
export function usePageHotkeys(pageHotkeys: readonly Hotkey[]): { hint: ReactNode; help: ReactNode } {
  const [helpOpen, setHelpOpen] = useState(false);
  const common: Hotkey[] = [
    { keys: ['/'], shown: '/', label: 'в поиск или фильтр', run: focusSearchField },
    {
      keys: ['Escape'],
      shown: 'Esc',
      label: 'снять фокус, закрыть диалог',
      inField: true,
      run: (event) => {
        if (isTypingTarget(event.target)) (event.target as HTMLElement).blur();
      },
    },
    { keys: ['?'], shown: '?', label: 'эта шпаргалка', run: () => setHelpOpen(true) },
  ];
  const all = [...pageHotkeys, ...common];
  useHotkeys(all);
  return {
    hint: <HotkeyHint hotkeys={pageHotkeys} />,
    help: <HotkeysHelp hotkeys={all} open={helpOpen} onClose={() => setHelpOpen(false)} />,
  };
}
