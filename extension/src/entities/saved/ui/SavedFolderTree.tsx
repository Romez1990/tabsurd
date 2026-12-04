import AccountTreeOutlinedIcon from '@mui/icons-material/AccountTreeOutlined';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import ListItemButton from '@mui/material/ListItemButton';
import Typography from '@mui/material/Typography';
import { type DragEvent, type MouseEvent, type ReactNode, useState } from 'react';
import { ROOT_FOLDER_ID, type SavedFolder } from '../model/folders';

export const SAVED_FOLDER_DRAG_TYPE = 'application/x-tabsurd-saved-folder';
export const SAVED_ITEM_DRAG_TYPE = 'application/x-tabsurd-saved-item';

interface Props {
  folders: readonly SavedFolder[];
  selectedId: string;
  includesDescendants?: boolean;

  onSelect: (id: string) => void;
  onContextMenu?: (event: MouseEvent, id: string) => void;
  onDrop?: (kind: 'folder' | 'item', id: string, destination: string) => void;
}

/** Render the shared folder tree for Saved and the popup (saved.md, section 2; popup.md). */
export function SavedFolderTree({ folders, selectedId, includesDescendants, onSelect, onContextMenu, onDrop }: Props) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [dropTarget, setDropTarget] = useState<string>();
  const children = new Map<string, SavedFolder[]>();
  for (const folder of folders) {
    const siblings = children.get(folder.parentId) ?? [];
    siblings.push(folder);
    children.set(folder.parentId, siblings);
  }
  for (const siblings of children.values()) siblings.sort((a, b) => a.name.localeCompare(b.name, 'ru'));

  function handleDrop(event: DragEvent, destination: string) {
    event.preventDefault();
    setDropTarget(undefined);
    const folder = event.dataTransfer.getData(SAVED_FOLDER_DRAG_TYPE);
    const item = event.dataTransfer.getData(SAVED_ITEM_DRAG_TYPE);
    if (folder) onDrop?.('folder', folder, destination);
    else if (item) onDrop?.('item', item, destination);
  }

  function renderRow(id: string, name: string, depth: number): ReactNode {
    const isRoot = id === ROOT_FOLDER_ID;
    const Icon = isRoot ? HomeOutlinedIcon : FolderOutlinedIcon;
    const descendants = children.get(id) ?? [];
    const expanded = isRoot || !collapsed.has(id);
    const recursive = selectedId === id && includesDescendants;
    return (
      <Box key={id}>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            pl: depth * 2,
            bgcolor: dropTarget === id ? 'action.focus' : undefined,
          }}
          onContextMenu={onContextMenu && ((event) => onContextMenu(event, id))}
          onDragOver={
            onDrop &&
            ((event) => {
              if (
                !event.dataTransfer.types.some(
                  (type) => type === SAVED_FOLDER_DRAG_TYPE || type === SAVED_ITEM_DRAG_TYPE,
                )
              )
                return;
              event.preventDefault();
              event.dataTransfer.dropEffect = 'move';
              setDropTarget(id);
            })
          }
          onDragLeave={(event) => {
            if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
              setDropTarget((current) => (current === id ? undefined : current));
            }
          }}
          onDrop={onDrop && ((event) => handleDrop(event, id))}
        >
          {!isRoot &&
            (descendants.length ? (
              <IconButton
                size="small"
                aria-expanded={expanded}
                aria-label={expanded ? 'Свернуть ветку' : 'Раскрыть ветку'}
                onClick={() =>
                  setCollapsed((current) => {
                    const next = new Set(current);
                    if (expanded) next.add(id);
                    else next.delete(id);
                    return next;
                  })
                }
              >
                {expanded ? <ExpandMoreIcon fontSize="small" /> : <ChevronRightIcon fontSize="small" />}
              </IconButton>
            ) : (
              <Box sx={{ width: 30, flexShrink: 0 }} />
            ))}
          <ListItemButton
            component="button"
            type="button"
            selected={selectedId === id}
            title={name}
            aria-label={recursive ? `${name}, с подпапками` : name}
            onClick={() => onSelect(id)}
            draggable={!!onDrop && !isRoot}
            onDragStart={(event) => {
              event.dataTransfer.setData(SAVED_FOLDER_DRAG_TYPE, id);
              event.dataTransfer.effectAllowed = 'move';
            }}
            onDragEnd={() => setDropTarget(undefined)}
            sx={{ minWidth: 0, gap: 1, py: 0.75 }}
          >
            <Icon fontSize="small" />
            {!isRoot && (
              <Typography variant="body2" noWrap>
                {name}
              </Typography>
            )}
            {recursive && (
              <>
                <AccountTreeOutlinedIcon fontSize="small" />
                <Typography variant="caption">С подпапками</Typography>
              </>
            )}
          </ListItemButton>
        </Box>
        {expanded && descendants.map((folder) => renderRow(folder.id, folder.name, depth + 1))}
      </Box>
    );
  }

  return <Box aria-label="Папки сохранённых вкладок">{renderRow(ROOT_FOLDER_ID, 'Корень', 0)}</Box>;
}
