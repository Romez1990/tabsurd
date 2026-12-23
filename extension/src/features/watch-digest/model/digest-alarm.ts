import { monthStart, weekStart } from '@/entities/watch';
import { browser } from '@/shared/browser';
import { getSettings } from '@/shared/config';
import { HOUR } from '@/shared/lib';
import { openNextTab } from '@/shared/tab-opening';

/**
 * The notification of a ready digest (docs/extension/pages/videos.md, section 1): a week is ready on Wednesday at 6:00,
 * a month on the 1st at 6:00. The alarm looks every hour; a digest missed while the computer slept or Chrome was
 * closed is told at the first look after it. Digests are not stored: the page asks the service for them.
 */
export const DIGEST_ALARM = 'watchDigest';
export const DIGEST_NOTIFICATION_PREFIX = 'watchDigest:';
/** Which digests were already told; not part of a backup (docs/extension/pages/settings.md, section 8). */
export const DIGEST_TOLD_KEY = 'watchDigestTold';

interface Told {
  /** The start of the last period told, ms. */
  week: number;
  month: number;
}

export async function ensureDigestAlarm(): Promise<void> {
  if (!(await browser.alarms.get(DIGEST_ALARM)))
    await browser.alarms.create(DIGEST_ALARM, { periodInMinutes: HOUR / 60_000 });
}

/** Tells the digests that became ready since the last look; only in a profile connected to Tidy Reel. */
export async function checkDigests(now = new Date()): Promise<void> {
  if (!(await getSettings()).localServiceKey) return;
  const stored = (await browser.storage.local.get(DIGEST_TOLD_KEY))[DIGEST_TOLD_KEY] as Told | undefined;
  const week = weekStart(now).getTime();
  const month = monthStart(now).getTime();
  // The first look ever only remembers: there is nothing to tell about the time before watch tracking.
  if (!stored) {
    await browser.storage.local.set({ [DIGEST_TOLD_KEY]: { week, month } satisfies Told });
    return;
  }
  if (week > stored.week)
    await notify('week', 'Итоги недели готовы', 'Топ видео, каналов и сайтов за прошедшие 7 дней');
  if (month > stored.month)
    await notify('month', 'Итоги месяца готовы', 'Топ видео, каналов и сайтов за прошлый месяц');
  if (week > stored.week || month > stored.month)
    await browser.storage.local.set({ [DIGEST_TOLD_KEY]: { week, month } satisfies Told });
}

async function notify(period: 'week' | 'month', title: string, message: string): Promise<void> {
  await browser.notifications.create(`${DIGEST_NOTIFICATION_PREFIX}${period}`, {
    type: 'basic',
    iconUrl: browser.runtime.getURL('/icon/128.png'),
    title,
    message,
  });
}

/** A click on the notification opens the digests. */
export function onDigestNotificationClick(id: string): boolean {
  if (!id.startsWith(DIGEST_NOTIFICATION_PREFIX)) return false;
  const period = id.slice(DIGEST_NOTIFICATION_PREFIX.length);
  void browser.notifications.clear(id);
  void openNextTab({ url: `${browser.runtime.getURL('/app.html')}#videos?tab=digest&period=${period}` });
  return true;
}
