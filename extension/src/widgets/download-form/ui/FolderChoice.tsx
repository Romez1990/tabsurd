import Button from '@mui/material/Button';
import FormControlLabel from '@mui/material/FormControlLabel';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useEffect, useMemo, useState } from 'react';
import { displayPath } from '@/shared/lib';
import { CreateModel } from './CreateModel';

/** Where to: the model's `New` folder, a new model or a folder without a model. */
type Target = { kind: 'folder'; folder: string } | { kind: 'create' } | { kind: 'other' };

/** Where one video goes (docs/extension/pages/downloads.md, section 0). */
export function FolderChoice({
  found,
  channelUrl,
  channelName,
  onFolder,
}: {
  found: { models: string[]; folder: string | null; found_by: string | null; recent: string[] };
  channelUrl: string;
  channelName: string;
  onFolder: (folder: string | null) => void;
}) {
  const options = useMemo(
    () => found.models.map((model) => ({ label: displayPath(`${model}\\New`), folder: `${model}\\New` })),
    [found.models],
  );
  const [target, setTarget] = useState<Target>(
    found.folder
      ? { kind: 'folder', folder: found.folder }
      : options[0]
        ? { kind: 'folder', folder: options[0].folder }
        : { kind: 'other' },
  );

  useEffect(() => onFolder(target.kind === 'folder' ? target.folder : null), [target, onFolder]);

  const value = target.kind === 'folder' ? target.folder : target.kind;
  const extra =
    target.kind === 'folder' && !options.some((o) => o.folder === target.folder) ? target.folder : undefined;
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2">Куда</Typography>
      {found.found_by === 'name' && (
        <Typography variant="body2">Модель нашлась только по имени канала — проверьте выбор.</Typography>
      )}
      <RadioGroup
        value={value}
        onChange={(_, v) => setTarget(v === 'create' || v === 'other' ? { kind: v } : { kind: 'folder', folder: v })}
      >
        {options.map((o) => (
          <FormControlLabel key={o.folder} value={o.folder} control={<Radio size="small" />} label={o.label} />
        ))}
        {extra && <FormControlLabel value={extra} control={<Radio size="small" />} label={displayPath(extra)} />}
        <FormControlLabel value="create" control={<Radio size="small" />} label="Создать модель" />
        <FormControlLabel value="other" control={<Radio size="small" />} label="Папка без модели" />
      </RadioGroup>
      {target.kind === 'create' && (
        <CreateModel
          channelUrl={channelUrl}
          channelName={channelName}
          onCreated={(folder) => setTarget({ kind: 'folder', folder })}
        />
      )}
      {target.kind === 'other' && (
        <Stack spacing={0.5}>
          {found.recent.map((folder) => (
            <Button
              key={folder}
              size="small"
              sx={{ alignSelf: 'flex-start', textTransform: 'none' }}
              onClick={() => setTarget({ kind: 'folder', folder })}
            >
              {displayPath(folder)}
            </Button>
          ))}
          {found.recent.length === 0 && (
            <Typography variant="body2" color="text.secondary">
              Недавних папок нет
            </Typography>
          )}
        </Stack>
      )}
    </Stack>
  );
}
