import FolderOpen from '@mui/icons-material/FolderOpen';
import PlayArrow from '@mui/icons-material/PlayArrow';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useRef, useState } from 'react';
import { pickFolder } from '@/entities/download';
import { displayPath, errorText } from '@/shared/lib';
import { treeAction } from '../api/tree';
import type { TreeFile } from '../model/tree';

function useCommand(action: () => Promise<void>) {
  const locked = useRef(false);
  const [pending, setPending] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState('');
  const run = async () => {
    if (locked.current) return;
    locked.current = true;
    setPending(true);
    setError('');
    const timer = setTimeout(() => setSlow(true), 200);
    try {
      await action();
    } catch (e) {
      setError(errorText(e));
    } finally {
      clearTimeout(timer);
      locked.current = false;
      setSlow(false);
      setPending(false);
    }
  };
  return { run, pending, slow, error };
}

/** Both the accordion and its button enter the same guarded command. */
export function useFolderPicker(title: string, folder: string, disabled: boolean, onPick: (path: string) => void) {
  const command = useCommand(async () => {
    const picked = await pickFolder(title, folder || undefined);
    if (picked) onPick(picked);
  });
  const choose = () => {
    if (!disabled) void command.run();
  };
  const field = (
    <>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Typography noWrap sx={{ flex: 1 }} color={folder ? 'text.primary' : 'text.secondary'}>
          {folder ? displayPath(folder) : 'Папка не выбрана'}
        </Typography>
        <Button
          size="small"
          onClick={choose}
          disabled={disabled || command.pending}
          startIcon={command.slow && <CircularProgress size={16} />}
        >
          Выбрать папку…
        </Button>
      </Stack>
      {command.error && <Alert severity="error">{command.error}</Alert>}
    </>
  );
  return { field, choose, pending: command.pending };
}

export function FileActions({ file }: { file: TreeFile }) {
  const play = useCommand(() => treeAction(file, 'play'));
  const show = useCommand(() => treeAction(file, 'show'));
  return (
    <Stack sx={{ alignItems: 'flex-end' }}>
      <Stack direction="row">
        {(
          [
            [play, 'Воспроизвести', <PlayArrow key="play" fontSize="small" />],
            [show, 'Показать в папке', <FolderOpen key="show" fontSize="small" />],
          ] as const
        ).map(([command, title, icon]) => (
          <Tooltip describeChild key={title} title={title}>
            <span>
              <IconButton
                size="small"
                aria-label={title}
                disabled={!file.token || command.pending}
                onClick={command.run}
              >
                {command.slow ? <CircularProgress size={20} /> : icon}
              </IconButton>
            </span>
          </Tooltip>
        ))}
      </Stack>
      {[play, show].map(
        (command) =>
          command.error && (
            <Alert
              key={command === play ? 'play' : 'show'}
              severity="error"
              sx={{ maxWidth: 300, overflowWrap: 'anywhere' }}
            >
              {command.error}
            </Alert>
          ),
      )}
    </Stack>
  );
}
