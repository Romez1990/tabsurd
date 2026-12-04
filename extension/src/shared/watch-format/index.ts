import { formatCount } from '@/shared/count';

/** How the numbers of viewing are shown (docs/extension/pages/site_page.md, section 2). */

const TIMES = ['раз', 'раза', 'раз'] as const;

/** "23 мин", "1 ч 5 мин"; less than a minute — "меньше минуты". */
export function formatWatched(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return 'меньше минуты';
  if (minutes < 60) return `${minutes} мин`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} ч ${rest} мин` : `${hours} ч`;
}

/** "Открывали 5 раз, смотрели 23 мин". */
export function openedText(opens: number, seconds: number): string {
  return `Открывали ${formatCount(opens, TIMES)}, смотрели ${formatWatched(seconds)}`;
}

/** "в VLC 3 раза, 12 мин". */
export function vlcText(opens: number, seconds: number): string {
  return `в VLC ${formatCount(opens, TIMES)}, ${formatWatched(seconds)}`;
}

/** The interest rounded for a list: "87". */
export function formatInterest(interest: number): string {
  return String(Math.round(interest));
}

/** The sympathy as typed: "7,5" (watch_stats.md, section 5.2). */
export function formatSympathy(sympathy: number): string {
  return sympathy.toLocaleString('ru', { maximumFractionDigits: 1 });
}

const PROFILES: Record<string, string> = {
  watches_long: 'смотрю подолгу',
  opens_often: 'часто открываю',
  both: 'и то и другое',
};

/** The profile of a video by its two components (watch_stats.md, section 5.1). */
export function profileText(profile: string | null | undefined): string | null {
  return profile ? (PROFILES[profile] ?? null) : null;
}

/** The position of a video: "12:48", "1:02:03". */
export function formatPosition(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}
