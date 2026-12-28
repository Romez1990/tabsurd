import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { listFolders } from '@/entities/download';
import { errorText } from '@/shared/lib';
import { canSaveLink, linkTarget } from '../model/link-target';
import {
  absolutePath,
  DEFAULT_INSIDE,
  folderInside,
  insidePath,
  libraryPath,
  modelOfFolder,
} from '../model/model-path';
import type { PreparedForm } from '../model/prepare';
import { CreateModel } from './CreateModel';
import { ModelSearchField } from './ModelSearchField';
import { PathField } from './PathField';

const CREATE = 'create';
const ADD = 'add';
const LOOSE = 'loose';

/**
 * What the form passes on: the folder (null while it is not valid), the model to save the link in, the model of the
 * folder and whether the folder is meant inside a model (false for «Папка без модели»).
 */
export interface FolderPick {
  folder: string | null;
  linkTo: string | null;
  model: string | null;
  insideModel: boolean;
}

/**
 * Where one video goes (docs/extension/pages/downloads.md, section 0): a model found, created or picked by name with the
 * path inside it, or a folder without a model in a library or on a local drive.
 */
export function FolderChoice({
  folders: { roots, history },
  previous,
  previousModel,
  found,
  channelUrl,
  channelName,
  linkable,
  onChange,
}: {
  folders: NonNullable<PreparedForm['folders']>;
  previousModel: string | null;
  previous?: string | undefined;
  found: { models: string[]; found_by: string | null };
  channelUrl: string;
  channelName: string;
  /** Whether the address of the channel is known: without it there is no link to save. */
  linkable: boolean;
  onChange: (pick: FolderPick) => void;
}) {
  const request = useRef(0);
  const [resolving, setResolving] = useState(false);
  const recent = history.recent;
  const [choice, setChoice] = useState(
    previous
      ? previousModel
        ? found.models.includes(previousModel)
          ? previousModel
          : ADD
        : LOOSE
      : (found.models[0] ?? LOOSE),
  );
  const [created, setCreated] = useState<string | null>(null);
  const [added, setAdded] = useState(previousModel);
  /** The path inside each model as the user left it, by the model folder. */
  const [insides, setInsides] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [loose, setLoose] = useState<string | null>(previous && !previousModel ? libraryPath(previous, roots) : null);
  const [saveLink, setSaveLink] = useState(true);
  const [pickError, setPickError] = useState('');

  const model = choice === CREATE ? created : choice === ADD ? added : choice === LOOSE ? null : choice;
  const picked = choice === ADD;
  const linkTo = linkable ? linkTarget({ model, picked, foundBy: found.found_by, saveLink }) : null;
  const last = model && (previous && model === previousModel ? previous : history.last(model));
  const inside = model ? (insides[model] ?? (last ? insidePath(model, last) : null) ?? DEFAULT_INSIDE) : undefined;
  const looseShown = loose ?? (recent[0] ? libraryPath(recent[0], roots) : '');
  const looseFull = absolutePath(looseShown, roots);
  const unknownLibrary = looseShown.trim() !== '' && roots.length > 0 && looseFull === null;
  const folder =
    resolving || pickError
      ? null
      : model
        ? inside === undefined || problem
          ? null
          : folderInside(model, inside)
        : choice === LOOSE && !problem
          ? looseFull
          : null;
  const insideModel = choice !== LOOSE;

  useLayoutEffect(
    () => onChange({ folder, linkTo, model, insideModel }),
    [folder, linkTo, model, insideModel, onChange],
  );

  const setInside = useCallback((value: string) => model && setInsides((all) => ({ ...all, [model]: value })), [model]);

  useLayoutEffect(
    () => () => {
      request.current++;
    },
    [],
  );
  function cancelLookup() {
    request.current++;
    setResolving(false);
    setPickError('');
  }

  function startPick() {
    cancelLookup();
    const current = request.current;
    return () => current === request.current;
  }

  function confirmLoose(value: string) {
    const path = absolutePath(value, roots);
    if (path) void pickedForModel(path, true);
  }

  /** Resolve both path fields against the same model list, ignoring stale responses. */
  async function pickedForModel(chosen: string, fromInput = false) {
    const current = ++request.current;
    setPickError('');
    setResolving(true);
    let chosenModel: string | null;
    try {
      chosenModel = await modelOfFolder(chosen, roots, listFolders, found.models);
    } catch (e) {
      if (current === request.current) setPickError(errorText(e));
      return;
    } finally {
      if (current === request.current) setResolving(false);
    }
    if (current !== request.current) return;
    if (!chosenModel) {
      if (fromInput) return;
      setChoice(LOOSE);
      setLoose(libraryPath(chosen, roots));
      return;
    }
    if (choice === LOOSE) setLoose(null);
    setProblem(null);
    const value = insidePath(chosenModel, chosen) ?? '';
    setInsides((all) => ({ ...all, [chosenModel]: value }));
    if (chosenModel.toLowerCase() === model?.toLowerCase()) return;
    if (found.models.includes(chosenModel)) return setChoice(chosenModel);
    setAdded(chosenModel);
    setChoice(ADD);
  }

  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2">Куда</Typography>
      {found.found_by === 'name' && (
        <Typography variant="body2">Модель нашлась только по имени канала — проверьте выбор.</Typography>
      )}
      <RadioGroup
        value={choice}
        onChange={(_, value) => {
          cancelLookup();
          setChoice(value);
          setProblem(null);
        }}
      >
        {found.models.map((path) => (
          <FormControlLabel key={path} value={path} control={<Radio size="small" />} label={libraryPath(path, roots)} />
        ))}
        <FormControlLabel value={CREATE} control={<Radio size="small" />} label="Создать модель" />
        <FormControlLabel value={ADD} control={<Radio size="small" />} label="Добавить к модели…" />
        <FormControlLabel value={LOOSE} control={<Radio size="small" />} label="Папка без модели" />
      </RadioGroup>
      {choice === CREATE && !created && (
        <CreateModel channelUrl={channelUrl} channelName={channelName} onCreated={setCreated} />
      )}
      {choice === ADD && (
        <ModelSearchField
          onPick={(match) => {
            cancelLookup();
            setAdded(match.folder);
            setProblem(null);
          }}
        />
      )}
      {model && (
        <Stack spacing={0.5}>
          <Typography variant="body2" color="text.secondary">
            {libraryPath(model, roots)} /
          </Typography>
          {inside !== undefined && (
            <PathField
              key={model}
              label="Папка в модели"
              placeholder="Корень модели"
              value={inside}
              onChange={(value) => {
                cancelLookup();
                setInside(value);
              }}
              insideModel
              prefix={libraryPath(model, roots)}
              pickInitial={problem ? model : folderInside(model, inside)}
              onPickStart={startPick}
              onPicked={pickedForModel}
              onProblem={setProblem}
            />
          )}
        </Stack>
      )}
      {choice === LOOSE && (
        <PathField
          label="Папка"
          placeholder="R lang T/Dance/_Tag или D:/Видео"
          value={looseShown}
          onChange={(value) => {
            cancelLookup();
            setLoose(value);
          }}
          onConfirm={confirmLoose}
          insideModel={false}
          recent={recent.map((item) => libraryPath(item, roots))}
          pickInitial={looseFull ?? undefined}
          onPickStart={startPick}
          onPicked={pickedForModel}
          onProblem={setProblem}
        />
      )}
      {choice === LOOSE && unknownLibrary && (
        <Typography variant="body2" color="error">
          Укажите имя библиотеки или полный путь с буквой диска
        </Typography>
      )}
      {pickError && (
        <Typography variant="body2" color="error">
          {pickError}
        </Typography>
      )}
      {linkable && canSaveLink({ model, picked, foundBy: found.found_by }) && (
        <FormControlLabel
          control={<Checkbox size="small" checked={saveLink} onChange={(_, v) => setSaveLink(v)} />}
          label="Сохранить ссылку в модели"
        />
      )}
    </Stack>
  );
}
