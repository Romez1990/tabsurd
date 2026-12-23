import { getSettings } from '@/shared/config';

/** Read the preference on each click so already open pages see changes. */
export async function playbackQuery() {
  return (await getSettings()).preferCensored ? { prefer_censored: true } : {};
}
