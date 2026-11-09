import { liveTabs } from './trash';
import type { SavedItem } from './types';

/** What a record is called in lists: its title or, without one, the first live tab. */
export function savedTitle(item: SavedItem): string {
  const first = liveTabs(item)[0];
  return item.title || first?.title || first?.url || '';
}
