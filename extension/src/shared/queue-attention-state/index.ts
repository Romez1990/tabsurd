import type { LocalServiceSchemas } from '@/shared/api';
import { watchSession } from '@/shared/session-state';

export type AttentionSnapshot = LocalServiceSchemas['AttentionSnapshot'];
export const ATTENTION_KEY = 'queueAttention';

/** Follow the service's shared attention snapshot (queues.md, section 6). */
export function watchAttention(update: (snapshot: AttentionSnapshot | null) => void): () => void {
  return watchSession([ATTENTION_KEY], (values) =>
    update((values[ATTENTION_KEY] as AttentionSnapshot | undefined) ?? null),
  );
}
