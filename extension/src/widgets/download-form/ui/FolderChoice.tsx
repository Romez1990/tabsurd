import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useEffect, useMemo, useState } from 'react';
import type { ModelMatch } from '@/entities/download';
import { displayPath } from '@/shared/lib';
import { canSaveLink, linkTarget } from '../model/link-target';
import { CreateModel } from './CreateModel';
import { FolderBrowser } from './FolderBrowser';
import { ModelSearchField } from './ModelSearchField';

/**
 * Where to: the `New` folder of a model, a created model, a model picked by name, or any folder from the browser.
 * `model` is the model the folder lies in when that is known (the link of the channel can be saved in it).
 */
type Target =
  | { kind: 'folder'; folder: string; model: string | null }
  | { kind: 'create' }
  | { kind: 'add'; added: ModelMatch | null }
  | { kind: 'browse'; chosen: string | null };

/** Where one video goes (docs/extension/pages/downloads.md, section 0). */
export function FolderChoice({
  found,
  channelUrl,
  channelName,
  linkable,
  onChange,
}: {
  found: { models: string[]; folder: string | null; found_by: string | null; recent: string[] };
  channelUrl: string;
  channelName: string;
  /** Whether the address of the channel is known: without it there is no link to save. */
  linkable: boolean;
  onChange: (folder: string | null, linkTo: string | null) => void;
}) {
  const options = useMemo(
    () => found.models.map((model) => ({ label: displayPath(`${model}\\New`), folder: `${model}\\New`, model })),
    [found.models],
  );
  const [target, setTarget] = useState<Target>(() => {
    if (found.folder)
      return {
        kind: 'folder',
        folder: found.folder,
        model: found.models.length === 1 ? (found.models[0] ?? null) : null,
      };
    if (options[0]) return { kind: 'folder', folder: options[0].folder, model: options[0].model };
    return { kind: 'browse', chosen: null };
  });
  const [saveLink, setSaveLink] = useState(true);

  const folder = targetFolder(target);
  const model = target.kind === 'folder' ? target.model : target.kind === 'add' ? (target.added?.folder ?? null) : null;
  const picked = target.kind === 'add';
  const linkTo = linkable ? linkTarget({ model, picked, foundBy: found.found_by, saveLink }) : null;

  useEffect(() => onChange(folder, linkTo), [folder, linkTo, onChange]);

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
        onChange={(_, v) => {
          if (v === 'create') setTarget({ kind: 'create' });
          else if (v === 'add') setTarget({ kind: 'add', added: null });
          else if (v === 'browse') setTarget({ kind: 'browse', chosen: null });
          else setTarget({ kind: 'folder', folder: v, model: options.find((o) => o.folder === v)?.model ?? null });
        }}
      >
        {options.map((o) => (
          <FormControlLabel key={o.folder} value={o.folder} control={<Radio size="small" />} label={o.label} />
        ))}
        {extra && <FormControlLabel value={extra} control={<Radio size="small" />} label={displayPath(extra)} />}
        <FormControlLabel value="create" control={<Radio size="small" />} label="Создать модель" />
        <FormControlLabel value="add" control={<Radio size="small" />} label="Добавить к модели…" />
        <FormControlLabel value="browse" control={<Radio size="small" />} label="Папка без модели" />
      </RadioGroup>
      {target.kind === 'create' && (
        <CreateModel
          channelUrl={channelUrl}
          channelName={channelName}
          onCreated={(created) => setTarget({ kind: 'folder', folder: created, model: created })}
        />
      )}
      {target.kind === 'add' && (
        <Stack spacing={0.5}>
          <ModelSearchField onPick={(added) => setTarget({ kind: 'add', added })} />
          {target.added && (
            <Typography variant="body2" color="text.secondary">
              Видео уйдёт в {displayPath(`${target.added.folder}\\New`)}
            </Typography>
          )}
        </Stack>
      )}
      {target.kind === 'browse' && (
        <Stack spacing={0.5}>
          <FolderBrowser
            start={target.chosen ?? found.folder ?? found.recent[0] ?? null}
            onChoose={(chosen) => setTarget({ kind: 'browse', chosen })}
          />
          {target.chosen && (
            <Typography variant="body2" color="text.secondary">
              Выбрана папка: {displayPath(target.chosen)}
            </Typography>
          )}
        </Stack>
      )}
      {linkable && canSaveLink({ model, picked, foundBy: found.found_by }) && (
        <FormControlLabel
          control={<Checkbox size="small" checked={saveLink} onChange={(_, v) => setSaveLink(v)} />}
          label="Сохранить ссылку в модели"
        />
      )}
      <Stack spacing={0.5}>
        <Typography variant="body2" color="text.secondary">
          Недавние папки без модели
        </Typography>
        {found.recent.map((recent) => (
          <Button
            key={recent}
            size="small"
            sx={{ alignSelf: 'flex-start', textTransform: 'none' }}
            onClick={() => setTarget({ kind: 'browse', chosen: recent })}
          >
            {displayPath(recent)}
          </Button>
        ))}
        {found.recent.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            Недавних папок нет
          </Typography>
        )}
      </Stack>
    </Stack>
  );
}

function targetFolder(target: Target): string | null {
  switch (target.kind) {
    case 'folder':
      return target.folder;
    case 'add':
      return target.added ? `${target.added.folder}\\New` : null;
    case 'browse':
      return target.chosen;
    case 'create':
      return null;
  }
}
