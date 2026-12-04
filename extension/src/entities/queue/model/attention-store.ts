import { useEffect } from 'react';
import type { LocalServiceSchemas } from '@/shared/api';
import { browser } from '@/shared/browser';
import { ATTENTION_KEY, watchAttention } from '@/shared/queue-attention-state';
import { useVisibleState } from '@/shared/ui';

/**
 * The "attention" topic kept by the background script in `chrome.storage.session`
 * (docs/extension/queues.md, section 6): the banners and the popup read it from here and follow
 * its changes, without connections of their own.
 */

export type AttentionSnapshot = LocalServiceSchemas['AttentionSnapshot'];
export type AttentionCase = LocalServiceSchemas['CaseModel'];

/** `null` — no connection with Tidy Reel: no banner, no numbers. */
export async function saveAttention(snapshot: AttentionSnapshot | null): Promise<void> {
  await browser.storage.session.set({ [ATTENTION_KEY]: snapshot });
}

/** The current snapshot, updated on every change; a hidden tab applies the last one when it opens. */
export function useAttention(): AttentionSnapshot | null {
  const [snapshot, setSnapshot] = useVisibleState<AttentionSnapshot | null>(null);
  useEffect(() => watchAttention(setSnapshot), [setSnapshot]);
  return snapshot;
}
