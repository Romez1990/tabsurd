import { formatCount } from '@/shared/lib';
import type { Found } from './collect';

/**
 * "Интерес 87 · 1,2 млн просмотров · 34 тыс. лайков · популярность 92": only what is known
 * (docs/extension/pages/search.md, section 3); a video never watched has no interest.
 */
export function numbersLine(found: Extract<Found, { source: 'archive' }>): string {
  const parts: string[] = [];
  if (found.interest !== null) parts.push(`Интерес ${Math.round(found.interest)}`);
  if (found.viewCount !== null) parts.push(formatCount(found.viewCount, ['просмотр', 'просмотра', 'просмотров']));
  if (found.likeCount !== null) parts.push(formatCount(found.likeCount, ['лайк', 'лайка', 'лайков']));
  if (found.popularity !== null) parts.push(`популярность ${Math.round(found.popularity)}`);
  return parts.join(' · ');
}
