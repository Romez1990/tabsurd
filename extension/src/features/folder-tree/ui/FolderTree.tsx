import ChevronRight from '@mui/icons-material/ChevronRight';
import ExpandMore from '@mui/icons-material/ExpandMore';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { errorText, playbackMenu } from '@/shared/lib';
import { type CheckList, CheckRow, useCheckList } from '@/shared/ui';
import { folderTree, treeAction } from '../api/tree';
import { type Commands, createCommands } from '../model/commands';
import {
  buildTree,
  checkableRows,
  folderPaths,
  lastPart,
  orderedChildren,
  type ReasonOf,
  selectable,
  type TreeFile,
  type TreeFolder,
} from '../model/tree';
import { FileActions } from './Actions';

const INDENT = 2.5; // theme spacing per level

/**
 * The videos of a folder with checkboxes (docs/extension/queues.md, section 1.1): all folders open at first, all checked
 * that can be. `extra` is what the form shows at the right of a file: warnings, marks.
 */
export function FolderTree({
  tree,
  checked,
  onChange,
  reasonOf,
  extra,
  details,
}: {
  tree: TreeFolder;
  checked: ReadonlySet<string>;
  onChange: (checked: ReadonlySet<string>) => void;
  reasonOf: ReasonOf;
  details?: (file: TreeFile) => ReactNode;
  extra?: (file: TreeFile) => ReactNode;
}) {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(folderPaths(tree)));
  useEffect(() => setOpen(new Set(folderPaths(tree))), [tree]);
  const all = selectable(tree, reasonOf);
  const on = all.filter((path) => checked.has(path)).length;
  const rows = checkableRows(tree, open, reasonOf);
  const list = useCheckList({ rows: [...rows.keys()], checked, onChange, keysOf: (row) => rows.get(row) ?? [] });
  // FolderTree unmounts on a new selection, while individual branches may unmount at any time.
  const [commands] = useState(createCommands);
  const props = { commands, list, reasonOf, extra, details, checked, open, onOpen: setOpen };
  return (
    <Stack spacing={0.5}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Typography variant="body2" sx={{ flex: 1 }}>
          Отмечено {on} из {all.length}
        </Typography>
        <Button size="small" onClick={() => onChange(new Set(all))}>
          Отметить все
        </Button>
        <Button size="small" onClick={() => onChange(new Set())}>
          Снять все
        </Button>
      </Stack>
      <Box>
        <Level folder={tree} depth={0} {...props} />
      </Box>
    </Stack>
  );
}

interface LevelProps {
  commands: Commands;
  folder: TreeFolder;
  depth: number;
  list: CheckList<string>;
  reasonOf: ReasonOf;
  checked: ReadonlySet<string>;
  details: ((file: TreeFile) => ReactNode) | undefined;
  extra: ((file: TreeFile) => ReactNode) | undefined;
  open: ReadonlySet<string>;
  onOpen: (open: Set<string>) => void;
}

/** The folders and files right in the folder; a folder opens by its arrow. */
function Level(props: LevelProps) {
  const { folder, depth, list, reasonOf, extra, open, onOpen } = props;
  return (
    <>
      {orderedChildren(folder).map((child) => {
        if ('folders' in child) {
          const paths = selectable(child, reasonOf);
          const isOpen = open.has(child.path);
          return (
            <Box key={child.path}>
              <Stack direction="row" sx={{ alignItems: 'center', pl: depth * INDENT }}>
                <IconButton
                  size="small"
                  aria-label={isOpen ? 'Свернуть' : 'Развернуть'}
                  onClick={() => {
                    const next = new Set(open);
                    if (isOpen) next.delete(child.path);
                    else next.add(child.path);
                    onOpen(next);
                  }}
                >
                  {isOpen ? <ExpandMore fontSize="small" /> : <ChevronRight fontSize="small" />}
                </IconButton>
                <CheckRow row={child.path} list={list} disabled={paths.length === 0} sx={{ flex: 1 }}>
                  <Typography variant="body2" noWrap>
                    {child.name}
                  </Typography>
                </CheckRow>
                <Typography variant="caption">
                  {paths.filter((path) => props.checked.has(path)).length} из {paths.length}
                </Typography>
              </Stack>
              {isOpen && <Level {...props} folder={child} depth={depth + 1} />}
            </Box>
          );
        }
        const file = child;
        const reason = reasonOf(file);
        return (
          <Box
            key={file.path}
            onContextMenu={(event) => {
              if (file.token) playbackMenu(event, () => treeAction(file, 'play', true));
            }}
            sx={{ pl: depth * INDENT + 4 }}
          >
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <CheckRow row={file.path} list={list} disabled={reason !== null} sx={{ flex: 1, minWidth: 0, ml: -1 }}>
                <Stack direction="row" spacing={1} sx={{ minWidth: 0 }}>
                  <Typography variant="body2" noWrap title={file.path} sx={{ minWidth: 0 }}>
                    {lastPart(file.path)}
                  </Typography>
                  {reason && (
                    <Typography variant="body2" color="text.secondary" title={reason} noWrap>
                      {reason}
                    </Typography>
                  )}
                </Stack>
              </CheckRow>
              {extra?.(file)}
              <FileActions file={file} commands={props.commands} />
            </Stack>
            {!reason && props.checked.has(file.path) && props.details?.(file)}
          </Box>
        );
      })}
    </>
  );
}

/**
 * The tree of a folder chosen by the form: loaded when the folder changes, everything that can be checked is checked.
 */
export function useFolderTree(
  selection: { folder: string },
  reasonOf: ReasonOf,
): {
  available: readonly string[];
  tree: TreeFolder | null;
  checked: ReadonlySet<string>;
  setChecked: (checked: ReadonlySet<string>) => void;
  error: string;
  loading: boolean;
} {
  const [files, setFiles] = useState<Awaited<ReturnType<typeof folderTree>> | null>(null);
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const folder = selection.folder;
  useEffect(() => {
    const folder = selection.folder;
    setFiles(null);
    setChecked(new Set());
    setError('');
    setLoading(!!folder);
    if (!folder) return;
    let current = true;

    void folderTree(folder)
      .then((found) => {
        if (!current) return;
        setFiles(found);
        setChecked(new Set(found.files.filter((file) => reasonOf(file) === null).map((file) => file.path)));
      })
      .catch((e: unknown) => current && setError(errorText(e)))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [selection, reasonOf]);
  const tree = useMemo(
    () => (files && folder ? buildTree(folder, files.files, files.folders_modified_ms) : null),
    [files, folder],
  );
  const available = useMemo(
    () => files?.files.filter((file) => reasonOf(file) === null).map((file) => file.path) ?? [],
    [files, reasonOf],
  );
  return { tree, available, checked, setChecked, error, loading };
}
