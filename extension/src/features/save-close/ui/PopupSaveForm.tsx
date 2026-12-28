import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Popover from '@mui/material/Popover';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { folderTrail, ROOT_FOLDER_ID, type SavedFolder, SavedFolderTree, watchSavedFolders } from '@/entities/saved';
import type { Browser } from '@/shared/browser';
import { errorText } from '@/shared/lib';
import { usePendingAction } from '@/shared/ui';
import {
  getPopupCheckScope,
  loadPopupSaveTarget,
  PopupTabsCloseError,
  saveAndClosePopupTabs,
} from '../model/save-close';

/** Save the highlighted tabs or current window from the popup (docs/extension/pages/popup.md). */
export function PopupSaveForm({
  onDone,
  renderAnalysis,
}: {
  onDone: () => void;
  renderAnalysis: (tabs: readonly Browser.tabs.Tab[], saveTabs: readonly Browser.tabs.Tab[]) => ReactNode;
}) {
  const [target, setTarget] = useState<Awaited<ReturnType<typeof loadPopupSaveTarget>>>();
  const [name, setName] = useState('');
  const [folders, setFolders] = useState<SavedFolder[]>([]);
  const [folderId, setFolderId] = useState(ROOT_FOLDER_ID);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const folderLabel =
    folderTrail(folders, folderId)
      .map((folder) => folder.name)
      .join(' / ') || 'Корень';
  const [checkRequested, setCheckRequested] = useState(false);
  const scope = target && getPopupCheckScope(target, checkRequested);
  const { pending: busy, slow, run } = usePendingAction();
  const [error, setError] = useState<string>();

  useEffect(() => {
    void loadPopupSaveTarget().then(setTarget, (e: unknown) => setError(errorText(e)));
  }, []);

  useEffect(() => watchSavedFolders(setFolders, (e) => setError(errorText(e))), []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!target || !scope || busy) return;
    if (!scope.canSave) {
      setCheckRequested(true);
      return;
    }
    return run(async () => {
      setError(undefined);
      try {
        await saveAndClosePopupTabs(target, name, folderId);
        onDone();
      } catch (e) {
        if (e instanceof PopupTabsCloseError) setTarget(null);
        setError(errorText(e));
      }
    });
  }

  return (
    <>
      <Stack component="form" spacing={1.5} onSubmit={handleSubmit} sx={{ px: 2, py: 1.5 }}>
        {target && (
          <Typography color="text.secondary" variant="body2">
            {target.hasSelection
              ? `Выделенные вкладки · ${target.tabs.length}`
              : `Текущее окно · ${target.tabs.length}`}
          </Typography>
        )}
        <TextField
          disabled={!target || busy}
          label="Название группы"
          onChange={(event) => setName(event.target.value)}
          placeholder={target?.defaultTitle}
          size="small"
          slotProps={{ inputLabel: { shrink: true } }}
          value={name}
        />
        <Button
          disabled={!target || busy}
          type="button"
          variant="outlined"
          aria-haspopup="dialog"
          aria-expanded={!!anchor}
          onClick={(event) => setAnchor(event.currentTarget)}
          sx={{ justifyContent: 'flex-start', textAlign: 'left' }}
        >
          Папка: {folderLabel}
        </Button>
        <Popover
          open={!!anchor}
          anchorEl={anchor}
          onClose={() => setAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
          slotProps={{
            paper: {
              role: 'dialog',
              'aria-label': 'Выбрать папку',
              sx: { width: 360, maxHeight: 280, overflow: 'auto' },
            },
          }}
        >
          {anchor && (
            <SavedFolderTree
              folders={folders}
              selectedId={folderId}
              onSelect={(id) => {
                setFolderId(id);
                setAnchor(null);
              }}
            />
          )}
        </Popover>
        <Button
          disabled={!target || busy}
          type="submit"
          loading={slow}
          aria-busy={busy}
          variant="contained"
          sx={{ alignSelf: 'flex-end' }}
        >
          {scope?.canSave ? 'Сохранить и закрыть' : 'Проверить'}
        </Button>
        {error && <Alert severity="error">{error}</Alert>}
      </Stack>
      {target && scope && renderAnalysis(scope.tabs, target.tabs)}
    </>
  );
}
