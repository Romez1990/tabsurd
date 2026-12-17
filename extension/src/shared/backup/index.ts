import { browser } from '@/shared/browser';
import { db } from '@/shared/db';
import { formatDateTime } from '@/shared/lib';

export const BACKUP_STATE_KEY = 'weeklyBackupState';
export const BACKUP_LIMIT = 3;
export const RETRY_BACKUP = 'retry-weekly-backup';
export const EXPORT_BACKUP = 'export-full-backup';

export interface BackupState {
  weekEnd: number;
  attempts: number;
  nextAt: number;
  error?: string;
  downloadId?: number;
  automatic?: boolean;
}

/** Reads the worker's durable status for the banner (extension/specification.md, 3.5). */
export async function readBackupState(): Promise<BackupState | undefined> {
  return (await db.meta.get(BACKUP_STATE_KEY))?.value as BackupState | undefined;
}

/** Shares the same failure details between the banner and notification (extension/specification.md, 3.5). */
export function backupWarning(state: BackupState): string {
  return `Не удалось создать резервную копию. ${state.error} Автоматических попыток использовано: ${state.attempts} из ${BACKUP_LIMIT}. Следующий запуск: ${formatDateTime(state.nextAt)}.`;
}

/** Requests a tracked full export from the worker (extension/specification.md, 3.5). */
export async function requestBackup(command: typeof RETRY_BACKUP | typeof EXPORT_BACKUP): Promise<void> {
  const response = await browser.runtime.sendMessage(command);
  if (response?.error) throw new Error(response.error);
}
