import ArrowUpward from '@mui/icons-material/ArrowUpward';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useEffect, useRef, useState } from 'react';
import { type FolderKind, type FolderListing, listFolders } from '@/entities/download';
import { displayPath, errorText } from '@/shared/lib';

const KIND_LABEL: Record<FolderKind, string> = {
  library: 'библиотека',
  category: 'категория',
  subcategory: 'подкатегория',
  tag: 'тег',
  model: 'модель',
  service: 'служебная',
};

/**
 * The folder browser inside the form (docs/extension/pages/downloads.md, section 0): the current folder and its
 * subfolders in the main libraries, each with what it is; one can go deeper, go up and choose the current folder.
 * `start` is the folder to open at, or null for the libraries; `startModel` is the model it lies in, if any. `onChoose`
 * gets the folder and the model it lies in (null outside models): the browser knows it from the kinds of the folders it
 * has shown.
 */
export function FolderBrowser({
  start,
  startModel = null,
  onChoose,
}: {
  start: string | null;
  startModel?: string | null;
  onChoose: (folder: string, model: string | null) => void;
}) {
  const [path, setPath] = useState<string | null>(start);
  const kinds = useRef(new Map<string, FolderKind>(startModel ? [[folderKey(startModel), 'model']] : []));
  const [listing, setListing] = useState<FolderListing | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    listFolders(path ?? undefined)
      .then((found) => {
        if (!alive) return;
        for (const folder of found.folders) kinds.current.set(folderKey(folder.path), folder.kind);
        setListing(found);
        setError('');
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setError(errorText(e));
        // A folder that is not there yet or lies outside the libraries: open the nearest one above it.
        if (path !== null) setPath(parentPath(path));
      });
    return () => {
      alive = false;
    };
  }, [path]);

  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Button
          size="small"
          startIcon={<ArrowUpward />}
          disabled={path === null}
          onClick={() => setPath(listing?.parent ?? null)}
        >
          Наверх
        </Button>
        <Typography variant="body2" noWrap sx={{ flex: 1 }} title={path ? displayPath(path) : undefined}>
          {path ? displayPath(path) : 'Основные библиотеки'}
        </Typography>
        <Button
          size="small"
          variant="outlined"
          disabled={path === null}
          onClick={() => path && onChoose(path, modelOf(path, kinds.current))}
        >
          Выбрать эту папку
        </Button>
      </Stack>
      {error && <Alert severity="warning">{error}</Alert>}
      <List dense disablePadding sx={{ maxHeight: 220, overflowY: 'auto', border: 1, borderColor: 'divider' }}>
        {listing?.folders.map((folder) => (
          <ListItemButton key={folder.path} onClick={() => setPath(folder.path)}>
            <ListItemText primary={folder.name} />
            <Chip size="small" variant="outlined" label={KIND_LABEL[folder.kind]} />
          </ListItemButton>
        ))}
        {listing && listing.folders.length === 0 && (
          <Typography variant="body2" color="text.secondary" sx={{ p: 1 }}>
            Подпапок нет
          </Typography>
        )}
      </List>
    </Stack>
  );
}

function folderKey(path: string): string {
  return displayPath(path).toLowerCase();
}

/** The folder above, or null when the path has no parent left. */
function parentPath(path: string): string | null {
  const cut = Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/'));
  return cut > 0 ? path.slice(0, cut) : null;
}

/** The topmost folder on the way to `path` (itself included) that is a model, null if there is none. */
function modelOf(path: string, kinds: ReadonlyMap<string, FolderKind>): string | null {
  const parts = path.split(/[\\/]/);
  for (let end = 1; end <= parts.length; end += 1) {
    const prefix = parts.slice(0, end).join('\\');
    if (kinds.get(folderKey(prefix)) === 'model') return prefix;
  }
  return null;
}
