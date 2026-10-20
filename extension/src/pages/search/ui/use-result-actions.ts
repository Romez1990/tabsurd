import type { MouseEvent } from 'react';
import { archiveAction, goTo } from '../model/actions';
import type { Found } from '../model/collect';

/**
 * What a click does on a result, the same for a row and for a card (docs/extension/pages/search.md, section 3): the
 * click acts, the wheel does the same in the background where that makes sense. `onMessage` gets the answer of the
 * service when it refuses.
 */
export function useResultActions(found: Found, onMessage: (text: string) => void) {
  const open = (background: boolean) => {
    if (found.source === 'archive') return void archiveAction(found.fileId, 'open').then((m) => m && onMessage(m));
    void goTo(found, background);
  };
  return {
    onClick: () => open(false),
    // The wheel does not make sense for an open tab: it only switches to it.
    onAuxClick: (event: MouseEvent) => event.button === 1 && found.source !== 'open' && open(true),
    /** Select the video, or the shortcut of it, in Explorer. */
    show(shortcut?: string) {
      if (found.source === 'archive') void archiveAction(found.fileId, 'show', shortcut).then((m) => m && onMessage(m));
    },
  };
}
