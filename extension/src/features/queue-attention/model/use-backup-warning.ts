import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import { type BackupState, backupWarning, RETRY_BACKUP, readBackupState, requestBackup } from '@/shared/backup';

/** Follows persisted backup failures across extension pages (extension/specification.md, 3.5). */
export function useBackupWarning() {
  const [state, setState] = useState<BackupState>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const subscription = liveQuery(readBackupState).subscribe({ next: setState, error: console.error });
    return () => subscription.unsubscribe();
  }, []);
  if (!state?.error) return null;
  return {
    text: backupWarning(state),
    busy: busy || state.downloadId !== undefined,
    retry: () => {
      setBusy(true);
      return requestBackup(RETRY_BACKUP)
        .catch(console.error)
        .finally(() => setBusy(false));
    },
  };
}
