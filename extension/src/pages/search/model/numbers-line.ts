import { formatCount } from '@/shared/lib';
import type { Found } from './collect';

/** "1,2 млн просмотров · 34 тыс. лайков · популярность 92": only what the site gave (docs/extension/pages/search.md, section 3). */
export function numbersLine(found: Extract<Found, { source: 'archive' }>): string {
  const parts: string[] = [];
  if (found.viewCount !== null) parts.push(formatCount(found.viewCount, ['просмотр', 'просмотра', 'просмотров']));
  if (found.likeCount !== null) parts.push(formatCount(found.likeCount, ['лайк', 'лайка', 'лайков']));
  if (found.popularity !== null) parts.push(`популярность ${Math.round(found.popularity)}`);
  return parts.join(' · ');
}
