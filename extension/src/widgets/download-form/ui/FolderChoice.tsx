import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useCallback, useEffect, useState } from 'react';
import {
  type LibraryRoot,
  lastModelFolder,
  libraryRoots,
  listFolders,
  type ModelMatch,
  recentFolders,
} from '@/entities/download';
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
import { CreateModel } from './CreateModel';
import { ModelSearchField } from './ModelSearchField';
import { PathField } from './PathField';

const CREATE = 'create';
const ADD = 'add';
const LOOSE = 'loose';
const NO_ROOTS: LibraryRoot[] = [];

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
 * path inside it, or a folder without a model written from the name of its library. Both paths are typed with
 * suggestions or chosen in the dialog of Windows.
 */
export function FolderChoice({
  found,
  channelUrl,
  channelName,
  linkable,
  onChange,
}: {
  found: { models: string[]; found_by: string | null };
  channelUrl: string;
  channelName: string;
  /** Whether the address of the channel is known: without it there is no link to save. */
  linkable: boolean;
  onChange: (pick: FolderPick) => void;
}) {
  const roots = useRoots();
  const recent = useRecent();
  const [choice, setChoice] = useState(found.models[0] ?? LOOSE);
  const [created, setCreated] = useState<string | null>(null);
  const [added, setAdded] = useState<ModelMatch | null>(null);
  /** The path inside each model as the user left it, by the model folder. */
  const [insides, setInsides] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [loose, setLoose] = useState<string | null>(null);
  const [saveLink, setSaveLink] = useState(true);
  const [pickError, setPickError] = useState('');

  const model =
    choice === CREATE ? created : choice === ADD ? (added?.folder ?? null) : choice === LOOSE ? null : choice;
  const picked = choice === ADD;
  const linkTo = linkable ? linkTarget({ model, picked, foundBy: found.found_by, saveLink }) : null;
  const inside = model ? insides[model] : undefined;
  const looseShown = loose ?? (recent[0] ? libraryPath(recent[0], roots) : '');
  const looseFull = absolutePath(looseShown, roots);
  const unknownLibrary = looseShown.trim() !== '' && roots.length > 0 && looseFull === null;
  const folder = model
    ? inside === undefined || problem
      ? null
      : folderInside(model, inside)
    : choice === LOOSE && !problem
      ? looseFull
      : null;
  const insideModel = choice !== LOOSE;

  useEffect(() => onChange({ folder, linkTo, model, insideModel }), [folder, linkTo, model, insideModel, onChange]);

  // The path of a model opens with the last one used for it, else with New.
  useEffect(() => {
    if (!model || insides[model] !== undefined) return;
    let alive = true;
    void lastModelFolder(model).then((last) => {
      if (alive) setInsides((all) => ({ ...all, [model]: (last && insidePath(model, last)) || DEFAULT_INSIDE }));
    });
    return () => {
      alive = false;
    };
  }, [model, insides]);

  const setInside = useCallback((value: string) => model && setInsides((all) => ({ ...all, [model]: value })), [model]);

  /** A folder chosen in the dialog for the model field: inside the same model, in another one, or without a model. */
  async function pickedForModel(chosen: string) {
    setPickError('');
    let chosenModel: string | null;
    try {
      chosenModel = await modelOfFolder(chosen, roots, listFolders);
    } catch (e) {
      setPickError(errorText(e));
      return;
    }
    if (!chosenModel) {
      setChoice(LOOSE);
      setLoose(libraryPath(chosen, roots));
      return;
    }
    const value = insidePath(chosenModel, chosen) || DEFAULT_INSIDE;
    setInsides((all) => ({ ...all, [chosenModel]: value }));
    if (chosenModel.toLowerCase() === model?.toLowerCase()) return;
    const known = found.models.find((item) => item.toLowerCase() === chosenModel.toLowerCase());
    if (known) return setChoice(known);
    const parent = libraryPath(chosenModel.slice(0, chosenModel.lastIndexOf('\\')), roots);
    setAdded({ folder: chosenModel, name: chosenModel.slice(chosenModel.lastIndexOf('\\') + 1), category: parent });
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
      {choice === ADD && <ModelSearchField onPick={setAdded} />}
      {model && (
        <Stack spacing={0.5}>
          <Typography variant="body2" color="text.secondary">
            {libraryPath(model, roots)} /
          </Typography>
          {inside !== undefined && (
            <PathField
              key={model}
              label="Папка в модели"
              placeholder={DEFAULT_INSIDE}
              value={inside}
              onChange={setInside}
              insideModel
              prefix={libraryPath(model, roots)}
              pickInitial={folder ?? model}
              onPicked={(chosen) => void pickedForModel(chosen)}
              onProblem={setProblem}
            />
          )}
        </Stack>
      )}
      {choice === LOOSE && (
        <PathField
          label="Папка"
          placeholder="R lang T/Dance/_Tag"
          value={looseShown}
          onChange={setLoose}
          insideModel={false}
          recent={recent.map((item) => libraryPath(item, roots))}
          pickInitial={looseFull ?? undefined}
          onPicked={(chosen) => setLoose(libraryPath(chosen, roots))}
          onProblem={setProblem}
        />
      )}
      {choice === LOOSE && unknownLibrary && (
        <Typography variant="body2" color="error">
          Неизвестная библиотека: путь начинается с имени библиотеки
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

function useRoots(): readonly LibraryRoot[] {
  const [roots, setRoots] = useState(NO_ROOTS);
  useEffect(() => {
    libraryRoots().then(setRoots, (e: unknown) => console.error(e));
  }, []);
  return roots;
}

function useRecent(): string[] {
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    recentFolders().then(setRecent, (e: unknown) => console.error(e));
  }, []);
  return recent;
}
