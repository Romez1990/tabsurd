import { purgeSavedTrash } from '@/entities/saved';
import { browser } from '@/shared/browser';

export const TRASH_ALARM = 'trash-cleanup';

const TRASH_PERIOD_MINUTES = 24 * 60;

/** Starts the daily cleaning of the trash (docs/extension/pages/trash.md); a missed run is made up by the next one. */
export async function ensureTrashAlarm(): Promise<void> {
  if (!(await browser.alarms.get(TRASH_ALARM))) {
    await browser.alarms.create(TRASH_ALARM, { periodInMinutes: TRASH_PERIOD_MINUTES });
  }
}

/** Erases what was deleted more than 30 days ago: on Chrome start and from the alarm. */
export async function cleanTrash(now = Date.now()): Promise<void> {
  await purgeSavedTrash(now);
}
