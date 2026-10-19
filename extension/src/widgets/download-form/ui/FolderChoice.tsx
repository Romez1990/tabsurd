import ErrorOutline from '@mui/icons-material/ErrorOutlineOutlined';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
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
import { canSaveLink, linkTarget } from '../model/link-target';
import { absolutePath, DEFAULT_INSIDE, folderInside, insidePath, libraryPath } from '../model/model-path';
import { CreateModel } from './CreateModel';
import { FolderBrowser } from './FolderBrowser';
import { ModelFolderField } from './ModelFolderField';
import { ModelSearchField } from './ModelSearchField';

const CREATE = 'create';
const ADD = 'add';
const LOOSE = 'loose';
const NO_ROOTS: LibraryRoot[] = [];

/** What the form passes on: the folder (null while it is not valid), the model to save the link in and the model of the folder. */
export interface FolderPick {
  folder: string | null;
  linkTo: string | null;
  model: string | null;
}

/**
 * Where one video goes (docs/extension/pages/downloads.md, section 0): a model found, created or picked by name with the
 * path inside it, or a folder without a model written from the name of its library.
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
  const [browsing, setBrowsing] = useState(false);
  const [saveLink, setSaveLink] = useState(true);

  const model =
    choice === CREATE ? created : choice === ADD ? (added?.folder ?? null) : choice === LOOSE ? null : choice;
  const picked = choice === ADD;
  const linkTo = linkable ? linkTarget({ model, picked, foundBy: found.found_by, saveLink }) : null;
  const inside = model ? insides[model] : undefined;
  const looseShown = loose ?? (recent[0] ? libraryPath(recent[0], roots) : '');
  const folder = model
    ? inside === undefined || problem
      ? null
      : folderInside(model, inside)
    : choice === LOOSE
      ? absolutePath(looseShown, roots)
      : null;

  useEffect(() => onChange({ folder, linkTo, model }), [folder, linkTo, model, onChange]);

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

  /** A folder chosen in the browser: inside the same model, in another one, or without a model. */
  function browsed(chosen: string, chosenModel: string | null) {
    setBrowsing(false);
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
          setBrowsing(false);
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
            <ModelFolderField key={model} model={model} value={inside} onChange={setInside} onProblem={setProblem} />
          )}
        </Stack>
      )}
      {choice === LOOSE && <LooseFolder shown={looseShown} roots={roots} onChange={setLoose} />}
      {(model || choice === LOOSE) && (
        <Button size="small" sx={{ alignSelf: 'flex-start' }} onClick={() => setBrowsing((open) => !open)}>
          Обзор…
        </Button>
      )}
      {browsing && (
        <FolderBrowser start={folder ?? (choice === LOOSE ? null : model)} startModel={model} onChoose={browsed} />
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
        {recent.map((item) => (
          <Button
            key={item}
            size="small"
            sx={{ alignSelf: 'flex-start', textTransform: 'none' }}
            onClick={() => {
              setChoice(LOOSE);
              setLoose(libraryPath(item, roots));
            }}
          >
            {libraryPath(item, roots)}
          </Button>
        ))}
        {recent.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            Недавних папок нет
          </Typography>
        )}
      </Stack>
    </Stack>
  );
}

/** "Folder without a model": the whole path from the name of a library; a path that is not there yet is made. */
function LooseFolder({
  shown,
  roots,
  onChange,
}: {
  shown: string;
  roots: readonly LibraryRoot[];
  onChange: (shown: string) => void;
}) {
  const [willCreate, setWillCreate] = useState(false);
  const full = absolutePath(shown, roots);
  const unknown = shown.trim() !== '' && roots.length > 0 && full === null;

  // The service has no such folder in the libraries: it will be made.
  function check() {
    if (!full) return setWillCreate(false);
    listFolders(full).then(
      () => setWillCreate(false),
      () => setWillCreate(true),
    );
  }

  return (
    <Stack spacing={0.5}>
      <TextField
        size="small"
        label="Папка"
        value={shown}
        onChange={(e) => {
          onChange(e.target.value);
          setWillCreate(false);
        }}
        onBlur={check}
        error={unknown}
        helperText={unknown ? 'Неизвестная библиотека: путь начинается с имени библиотеки' : undefined}
      />
      {willCreate && (
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
          <ErrorOutline fontSize="small" color="warning" />
          <Typography variant="body2">Такая папка будет создана. Теги вне моделей начинаются с «_»</Typography>
        </Stack>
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
