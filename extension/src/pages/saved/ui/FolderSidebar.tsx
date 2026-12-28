import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import { useState } from 'react';
import {
  deleteFolder,
  moveFolder,
  moveSavedItem,
  ROOT_FOLDER_ID,
  type SavedFolder,
  SavedFolderTree,
  saveFolder,
} from '@/entities/saved';
import { usePendingAction, useSavingGuard } from '@/shared/ui';

interface Props {
  folders: readonly SavedFolder[];
  occupied: ReadonlySet<string>;
  selectedId: string;
  includesDescendants: boolean;
  onSelect: (id: string) => void;
  onError: (error: unknown) => void;
  onMoved: () => void;
}

/** Folder actions beside the saved list (saved.md, section 2). */
export function FolderSidebar({
  folders,
  occupied,
  selectedId,
  includesDescendants,
  onSelect,
  onError,
  onMoved,
}: Props) {
  const [menu, setMenu] = useState<{ id: string; top: number; left: number }>();
  const [editor, setEditor] = useState<{ parentId: string; id?: string; name: string }>();
  const guard = useSavingGuard();
  const active = folders.find((folder) => folder.id === menu?.id);

  const saving = usePendingAction();
  async function save() {
    if (!editor?.name.trim()) return;
    try {
      await guard.track('saved-folder', () => saveFolder(editor.parentId, editor.name, editor.id));
      setEditor(undefined);
    } catch (error) {
      onError(error);
    }
  }

  return (
    <Box
      component="aside"
      sx={{ position: 'sticky', top: 0, alignSelf: 'start', maxHeight: '75vh', overflow: 'auto', minWidth: 0 }}
    >
      <SavedFolderTree
        folders={folders}
        selectedId={selectedId}
        includesDescendants={includesDescendants}
        onSelect={onSelect}
        onContextMenu={(event, id) => {
          event.preventDefault();
          setMenu({ id, top: event.clientY, left: event.clientX });
        }}
        onDrop={(kind, id, destination) => {
          void guard
            .track('saved-folder-drop', () =>
              kind === 'folder' ? moveFolder(id, destination) : moveSavedItem(id, destination),
            )
            .then(onMoved, onError);
        }}
      />
      {guard.indicator}
      <Menu
        open={!!menu}
        onClose={() => setMenu(undefined)}
        anchorReference="anchorPosition"
        anchorPosition={menu && { top: menu.top, left: menu.left }}
      >
        <MenuItem
          onClick={() => {
            setEditor({ parentId: menu?.id ?? ROOT_FOLDER_ID, name: '' });
            setMenu(undefined);
          }}
        >
          Создать подпапку
        </MenuItem>
        {active && (
          <MenuItem
            onClick={() => {
              setEditor({ id: active.id, parentId: active.parentId, name: active.name });
              setMenu(undefined);
            }}
          >
            Переименовать
          </MenuItem>
        )}
        {active && (
          <MenuItem
            disabled={occupied.has(active.id)}
            onClick={() => {
              setMenu(undefined);
              void guard.track('saved-folder-delete', () => deleteFolder(active.id)).catch(onError);
            }}
          >
            Удалить
          </MenuItem>
        )}
      </Menu>
      <Dialog open={!!editor} onClose={() => setEditor(undefined)}>
        <Box
          component="form"
          onSubmit={(event) => {
            event.preventDefault();
            void saving.run(save);
          }}
        >
          <DialogTitle>{editor?.id ? 'Переименовать папку' : 'Создать подпапку'}</DialogTitle>
          <DialogContent>
            <TextField
              autoFocus
              fullWidth
              margin="dense"
              label="Название папки"
              value={editor?.name ?? ''}
              onChange={(event) => setEditor((current) => current && { ...current, name: event.target.value })}
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setEditor(undefined)}>Отмена</Button>
            <Button
              type="submit"
              loading={saving.slow}
              aria-busy={saving.pending}
              disabled={saving.pending || !editor?.name.trim()}
            >
              Сохранить
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
    </Box>
  );
}
