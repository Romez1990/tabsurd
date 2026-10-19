import ArrowUpward from '@mui/icons-material/ArrowUpward';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useEffect, useState } from 'react';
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
 * `start` is the folder to open at, or null for the libraries.
 */
export function FolderBrowser({ start, onChoose }: { start: string | null; onChoose: (folder: string) => void }) {
  const [path, setPath] = useState<string | null>(start);
  const [listing, setListing] = useState<FolderListing | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    listFolders(path ?? undefined)
      .then((found) => {
        if (!alive) return;
        setListing(found);
        setError('');
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setError(errorText(e));
        // A folder that is gone or lies outside the libraries: start again from the libraries.
        if (path !== null) setPath(null);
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
        <Button size="small" variant="outlined" disabled={path === null} onClick={() => path && onChoose(path)}>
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
