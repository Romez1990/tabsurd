import Add from '@mui/icons-material/Add';
import ErrorOutline from '@mui/icons-material/ErrorOutlineOutlined';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { type FolderHint, type FolderKind, folderHints, pickFolder } from '@/entities/download';
import { errorText } from '@/shared/lib';
import { useSharedAction } from '@/shared/ui';
import { fixTypedPath, hasNewPart, isDrivePath, newNameProblem, PathKnowledge } from '../model/model-path';
import { pathCompletion } from '../model/path-completion';

/** The pause after typing before the suggestions are asked for (docs/extension/pages/downloads.md, section 0). */
const HINT_PAUSE = 150;
const PICK_TITLE = 'Выбрать папку';

/** A suggestion as the list shows it: a hint of the service or a recent folder without a model. */
type PathOption = Omit<FolderHint, 'kind'> & { kind: FolderKind | 'recent' };

const KIND_LABEL: Record<PathOption['kind'], string> = {
  library: 'Библиотека',
  category: 'Категория',
  subcategory: 'Категория',
  tag: 'Тег',
  model: 'Модель',
  service: 'Служебная',
  recent: 'Недавняя',
};

/**
 * The path field with suggestions, one for every place a path is written: «Папка в модели», «Папка без модели» and the
 * folder of «Создать модель» (docs/extension/pages/downloads.md, section 0, «Поле пути»). `prefix` is the path from the
 * library name the value continues (the model for «Папка в модели»), `recent` are offered while the field is empty,
 * `onPicked` gets the full folder chosen in the dialog of Windows, `onProblem` what is wrong with a new part, or null.
 */
export function PathField({
  label,
  value,
  onChange,
  insideModel,
  prefix = '',
  placeholder,
  recent = [],
  pickInitial,
  onPicked,
  onPickStart,
  onConfirm,
  onProblem,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  insideModel: boolean;
  prefix?: string;
  placeholder?: string;
  recent?: readonly string[];
  /** The full folder the dialog of Windows opens at. */
  pickInitial?: string | undefined;
  onConfirm?: (value: string) => void;
  onPickStart?: () => () => boolean;
  onPicked: (folder: string) => void | Promise<void>;
  onProblem?: (problem: string | null) => void;
}) {
  const knowledge = useMemo(() => new PathKnowledge(), []);
  const [hints, setHints] = useState<FolderHint[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const firstPath = useRef(true);
  const dirty = useRef(false);
  const [open, setOpen] = useState(false);
  const full = prefix ? `${prefix}/${value}` : value;
  // Read on every render: the hints state changes after the knowledge learns an answer.
  const drivePath = isDrivePath(full);
  const problem = drivePath ? null : newNameProblem(full, knowledge, insideModel);
  const willCreate = !drivePath && !problem && hasNewPart(full, knowledge);
  const options: PathOption[] =
    value.trim() === '' && recent.length
      ? recent.map((path) => ({ name: path, path, kind: 'recent', exists: true, count: null }))
      : hints.map((hint) => ({ ...hint, path: shownPath(hint.path, prefix) }));

  useEffect(() => onProblem?.(problem), [problem, onProblem]);

  useEffect(() => {
    if (drivePath) {
      setLoading(false);
      setHints([]);
      setError('');
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setHints([]);
    const timer = setTimeout(
      () => {
        const parts = full.split('/');
        folderHints(full, insideModel, controller.signal)
          .then((found) => {
            if (controller.signal.aborted) return;
            knowledge.learn(
              parts.slice(0, -1).map((part) => part.trim()),
              parts.at(-1) ?? '',
              found,
            );
            setHints(found);
            setError('');
          })
          .catch((e: unknown) => {
            if (!controller.signal.aborted) setError(errorText(e));
          })
          .finally(() => {
            if (!controller.signal.aborted) setLoading(false);
          });
      },
      firstPath.current ? 0 : HINT_PAUSE,
    );
    firstPath.current = false;
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [full, insideModel, knowledge, drivePath]);

  const picker = useSharedAction('download-folder');
  const destination = useMemo(
    () => ({ value, prefix, insideModel, pickInitial }),
    [value, prefix, insideModel, pickInitial],
  );
  const active = useRef<typeof destination | null>(null);
  useLayoutEffect(() => {
    active.current = destination;
    return () => {
      active.current = null;
    };
  }, [destination]);
  async function pick() {
    if (active.current !== destination) return;
    const valid = onPickStart?.();
    const current = () => active.current === destination && (valid?.() ?? true);
    setError('');
    try {
      const chosen = await pickFolder(PICK_TITLE, pickInitial);
      if (chosen && current()) await onPicked(chosen);
    } catch (e) {
      if (current()) setError(errorText(e));
    }
  }

  return (
    <Stack spacing={0.5}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
        <Autocomplete
          loading={loading}
          loadingText={<CircularProgress size={16} aria-label="Загрузка подсказок" />}
          open={open}
          onOpen={() => setOpen(true)}
          onClose={() => setOpen(false)}
          freeSolo
          autoHighlight
          size="small"
          sx={{ flex: 1 }}
          options={options}
          filterOptions={(all) => all}
          getOptionLabel={(option) => (typeof option === 'string' ? option : option.path)}
          inputValue={value}
          onInputChange={(_, typed, reason) => {
            if (reason !== 'input' && reason !== 'clear') return;
            dirty.current = reason === 'input';
            onChange(
              reason === 'clear'
                ? ''
                : shownPath(fixTypedPath(prefix ? `${prefix}/${typed}` : typed, knowledge), prefix),
            );
          }}
          onChange={(_, picked) => {
            if (!picked || typeof picked === 'string') return;
            dirty.current = false;
            onChange(picked.path);
            onConfirm?.(picked.path);
          }}
          onBlur={() => {
            if (dirty.current) onConfirm?.(value);
            dirty.current = false;
          }}
          onKeyDown={(event) => {
            if (!(event.target instanceof HTMLInputElement)) return;
            if (event.nativeEvent.isComposing || event.which === 229) {
              event.defaultMuiPrevented = true;
              event.stopPropagation();
              return;
            }
            if (event.key !== 'Enter' && event.key !== 'Tab') return;
            // MUI skips onHighlightChange for automatic highlights and freeSolo prefers typed text on Enter.
            const id = event.target.getAttribute('aria-activedescendant');
            const index = id ? event.target.ownerDocument.getElementById(id)?.dataset.optionIndex : undefined;
            const completion = open && pathCompletion(event, options, index);
            if (completion || (open && loading && event.key === 'Enter')) {
              event.defaultMuiPrevented = true;
              event.preventDefault();
              event.stopPropagation();
              if (!completion) return;
              dirty.current = false;
              onChange(completion.value);
              onConfirm?.(completion.path);
              if (completion.close) setOpen(false);
              return;
            }
            if (event.key === 'Tab') return;
            if (onConfirm && dirty.current) {
              event.stopPropagation();
              dirty.current = false;
              onConfirm(value);
            }
          }}
          renderOption={(props, option) => (
            <li {...props} key={option.path}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: '100%' }}>
                <Box sx={{ width: 16, display: 'flex' }}>{!option.exists && <Add fontSize="inherit" />}</Box>
                <Typography sx={{ flex: 1 }}>{option.name}</Typography>
                <Chip size="small" variant="outlined" label={KIND_LABEL[option.kind]} />
                {option.count !== null && (
                  <Typography variant="caption" color="text.secondary">
                    ({option.count})
                  </Typography>
                )}
              </Box>
            </li>
          )}
          renderInput={(params) => (
            <TextField
              {...params}
              label={label}
              placeholder={placeholder}
              error={Boolean(error) || Boolean(problem)}
              helperText={error || problem || undefined}
            />
          )}
        />
        <Button
          {...picker.props('pick')}
          size="small"
          sx={{ whiteSpace: 'nowrap', mt: 0.5 }}
          onClick={() => picker.run('pick', pick)}
        >
          {PICK_TITLE}
        </Button>
      </Stack>
      <Box sx={{ minHeight: 24 }}>
        {willCreate && (
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
            <ErrorOutline fontSize="small" color="warning" />
            <Typography variant="body2">
              {insideModel
                ? 'Такая папка будет создана'
                : 'Такая папка будет создана. Теги вне моделей начинаются с «_»'}
            </Typography>
          </Stack>
        )}
      </Box>
    </Stack>
  );
}

/** The path of a suggestion as the field holds it: without the prefix the field continues. */
function shownPath(path: string, prefix: string): string {
  return prefix && path.toLowerCase().startsWith(`${prefix.toLowerCase()}/`) ? path.slice(prefix.length + 1) : path;
}
