import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useLayoutEffect, useState } from 'react';
import type { ModelMatch } from '@/entities/download';
import { displayPath } from '@/shared/lib';
import { canSaveLink, linkTarget } from '../model/link-target';
import { CreateModel } from './CreateModel';
import { ModelSearchField } from './ModelSearchField';

const CREATE = 'create';
const ADD = 'add';

/** The day of queueing, "2026-10-18" (local time): the name of the folder inside `All`. */
export function todayFolderName(now = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/**
 * Where a channel or a subscription goes (docs/extension/pages/downloads.md, section 0): always a model, its
 * `All/<date>`. No model found — "Create a model" is chosen; "Add to a model…" picks any model by name. `onChange` gets the model folder (null while there is none)
 * and the model to save the channel link in (null — nothing to save).
 */
export function ChannelTarget({
  found,
  channelUrl,
  channelName,
  onChange,
}: {
  found: { models: string[]; found_by: string | null };
  channelUrl: string;
  channelName: string;
  onChange: (model: string | null, linkTo: string | null) => void;
}) {
  const [choice, setChoice] = useState(found.models[0] ?? CREATE);
  const [created, setCreated] = useState<string | null>(null);
  const [added, setAdded] = useState<ModelMatch | null>(null);
  const [saveLink, setSaveLink] = useState(true);
  const model = choice === CREATE ? created : choice === ADD ? (added?.folder ?? null) : choice;
  // A model found by the nick or the name has no link to this channel yet; a created one gets it from the service.
  const picked = choice === ADD;
  const linkTo = choice === CREATE ? null : linkTarget({ model, picked, foundBy: found.found_by, saveLink });

  useLayoutEffect(() => onChange(model, linkTo), [model, linkTo, onChange]);

  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2">Модель (видео уйдут в её папку All/{todayFolderName()})</Typography>
      {found.found_by === 'name' && (
        <Typography variant="body2">Модель нашлась только по имени канала — проверьте выбор.</Typography>
      )}
      <RadioGroup value={choice} onChange={(_, value) => setChoice(value)}>
        {found.models.map((path) => (
          <FormControlLabel key={path} value={path} control={<Radio size="small" />} label={displayPath(path)} />
        ))}
        <FormControlLabel value={CREATE} control={<Radio size="small" />} label="Создать модель" />
        <FormControlLabel value={ADD} control={<Radio size="small" />} label="Добавить к модели…" />
      </RadioGroup>
      {choice === CREATE && !created && (
        <CreateModel channelUrl={channelUrl} channelName={channelName} onCreated={setCreated} />
      )}
      {choice === CREATE && created && (
        <Typography variant="body2" color="text.secondary">
          Модель создана: {displayPath(created)}
        </Typography>
      )}
      {choice === ADD && (
        <Stack spacing={0.5}>
          <ModelSearchField onPick={setAdded} />
          {added && (
            <Typography variant="body2" color="text.secondary">
              Видео уйдут в {displayPath(`${added.folder}\\All\\${todayFolderName()}`)}
            </Typography>
          )}
        </Stack>
      )}
      {choice !== CREATE && canSaveLink({ model, picked, foundBy: found.found_by }) && (
        <FormControlLabel
          control={<Checkbox size="small" checked={saveLink} onChange={(_, value) => setSaveLink(value)} />}
          label="Сохранить ссылку в модели"
        />
      )}
    </Stack>
  );
}
