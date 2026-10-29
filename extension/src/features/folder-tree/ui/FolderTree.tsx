import ChevronRight from '@mui/icons-material/ChevronRight';
import ExpandMore from '@mui/icons-material/ExpandMore';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { errorText } from '@/shared/lib';
import { folderTree } from '../api/tree';
import {
  buildTree,
  folderState,
  lastPart,
  type ReasonOf,
  selectable,
  type TreeFile,
  type TreeFolder,
  toggleFile,
  toggleFolder,
} from '../model/tree';

const INDENT = 2.5; // theme spacing per level

/**
 * The videos of a folder with checkboxes (docs/extension/queues.md, section 1.1): one level open at first, all checked
 * that can be. `extra` is what the form shows at the right of a file: warnings, marks.
 */
export function FolderTree({
  tree,
  checked,
  onChange,
  reasonOf,
  extra,
}: {
  tree: TreeFolder;
  checked: ReadonlySet<string>;
  onChange: (checked: Set<string>) => void;
  reasonOf: ReasonOf;
  extra?: (file: TreeFile) => ReactNode;
}) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const all = selectable(tree, reasonOf);
  const on = all.filter((path) => checked.has(path)).length;
  const props = { checked, onChange, reasonOf, extra, open, onOpen: setOpen };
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
  folder: TreeFolder;
  depth: number;
  checked: ReadonlySet<string>;
  onChange: (checked: Set<string>) => void;
  reasonOf: ReasonOf;
  extra: ((file: TreeFile) => ReactNode) | undefined;
  open: ReadonlySet<string>;
  onOpen: (open: Set<string>) => void;
}

/** The folders and files right in the folder; a folder opens by its arrow. */
function Level(props: LevelProps) {
  const { folder, depth, checked, onChange, reasonOf, extra, open, onOpen } = props;
  return (
    <>
      {folder.folders.map((child) => {
        const state = folderState(child, checked, reasonOf);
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
              <Checkbox
                size="small"
                checked={state === 'all'}
                indeterminate={state === 'some'}
                disabled={selectable(child, reasonOf).length === 0}
                onChange={() => onChange(toggleFolder(child, checked, reasonOf))}
              />
              <Typography variant="body2" noWrap>
                {child.name}
              </Typography>
            </Stack>
            {isOpen && <Level {...props} folder={child} depth={depth + 1} />}
          </Box>
        );
      })}
      {folder.files.map((file) => {
        const reason = reasonOf(file);
        return (
          <Stack
            key={file.path}
            direction="row"
            spacing={1}
            sx={{ alignItems: 'center', pl: depth * INDENT + 4, opacity: reason ? 0.55 : 1 }}
          >
            <Checkbox
              size="small"
              checked={!reason && checked.has(file.path)}
              disabled={reason !== null}
              onChange={() => onChange(toggleFile(file.path, checked))}
              sx={{ ml: -1 }}
            />
            <Typography variant="body2" noWrap title={file.path} sx={{ minWidth: 0 }}>
              {lastPart(file.path)}
            </Typography>
            {reason && (
              <Typography variant="body2" color="text.secondary" noWrap>
                {reason}
              </Typography>
            )}
            <Box sx={{ flex: 1 }} />
            {extra?.(file)}
          </Stack>
        );
      })}
    </>
  );
}

/**
 * The tree of a folder chosen by the form: loaded when the folder changes, everything that can be checked is checked.
 */
export function useFolderTree(
  folder: string,
  reasonOf: ReasonOf,
): {
  tree: TreeFolder | null;
  checked: Set<string>;
  setChecked: (checked: Set<string>) => void;
  error: string;
  loading: boolean;
} {
  const [files, setFiles] = useState<TreeFile[] | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the rule of the form does not change, the folder does.
  useEffect(() => {
    setFiles(null);
    setChecked(new Set());
    setError('');
    if (!folder) return;
    let current = true;
    setLoading(true);
    void folderTree(folder)
      .then((found) => {
        if (!current) return;
        setFiles(found);
        setChecked(new Set(found.filter((file) => reasonOf(file) === null).map((file) => file.path)));
      })
      .catch((e: unknown) => current && setError(errorText(e)))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [folder]);
  const tree = useMemo(() => (files && folder ? buildTree(folder, files) : null), [files, folder]);
  return { tree, checked, setChecked, error, loading };
}
