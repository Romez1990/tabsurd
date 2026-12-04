import type { SnapshotTab, SnapshotWindow } from '@/entities/snapshot/@x/saved';

/** A tab of a saved record; `deletedAt` marks one in the trash (docs/extension/pages/trash.md). */
export type SavedTab = SnapshotTab & { deletedAt?: number | undefined };

/**
 * A saved window or group (docs/extension/pages/saved.md, section 1). A group is stored as a window
 * whose tabs are all in one group.
 */
export interface SavedItem {
  id: string;
  kind: 'window' | 'group';
  title: string;
  savedAt: number;
  /** `auto`: closed by auto-close (section 2.5). */
  reason: 'manual' | 'auto';
  /** When the record went to the trash; absent for a live record (docs/extension/pages/trash.md). */
  deletedAt?: number | undefined;
  folderId?: string | undefined;
  folderPath?: string[] | undefined;
  window: Omit<SnapshotWindow, 'tabs'> & { tabs: SavedTab[] };
}
