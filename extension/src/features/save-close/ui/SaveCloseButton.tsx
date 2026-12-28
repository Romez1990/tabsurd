import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined';
import Tooltip from '@mui/material/Tooltip';
import { useState } from 'react';
import { errorText } from '@/shared/lib';
import { AsyncIconButton } from '@/shared/ui';
import { saveAndCloseGroup, saveAndCloseWindow } from '../model/save-close';

/** "Save and close" button for a window (`windowId`) or a group (`groupId`). */
export function SaveCloseButton({
  windowId,
  groupId,
  onDone,
  size = 'medium',
}: {
  windowId?: number;
  groupId?: number;
  onDone?: () => void;
  size?: 'small' | 'medium';
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const what = groupId !== undefined ? 'группу' : 'окно';

  async function handleClick() {
    setBusy(true);
    setError(null);
    try {
      if (groupId !== undefined) await saveAndCloseGroup(groupId);
      else if (windowId !== undefined) await saveAndCloseWindow(windowId);
      onDone?.();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Tooltip title={error ?? `Сохранить и закрыть ${what}`}>
      <span>
        <AsyncIconButton
          aria-label={`Сохранить и закрыть ${what}`}
          size={size}
          disabled={busy}
          onClick={handleClick}
          color={error ? 'error' : 'default'}
        >
          <ArchiveOutlinedIcon fontSize={size === 'small' ? 'small' : 'medium'} />
        </AsyncIconButton>
      </span>
    </Tooltip>
  );
}
