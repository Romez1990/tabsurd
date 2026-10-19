import Add from '@mui/icons-material/Add';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useEffect, useMemo, useState } from 'react';
import { type FolderHint, modelFolders } from '@/entities/download';
import { errorText } from '@/shared/lib';
import { fixTypedPath, newNameProblem, PathKnowledge } from '../model/model-path';

/** The pause after typing before the suggestions are asked for (docs/extension/pages/downloads.md, section 0). */
const HINT_PAUSE = 150;

/**
 * "Folder in the model": the path inside the model with suggestions (docs/extension/pages/downloads.md, section 0).
 * The field fixes what is typed so that the name to be created is visible; `onProblem` gets what is wrong with the
 * path (a forbidden character in a part that is surely new), or null.
 */
export function ModelFolderField({
  model,
  value,
  onChange,
  onProblem,
}: {
  model: string;
  value: string;
  onChange: (value: string) => void;
  onProblem: (problem: string | null) => void;
}) {
  const knowledge = useMemo(() => new PathKnowledge(), []);
  const [hints, setHints] = useState<FolderHint[]>([]);
  const [error, setError] = useState('');
  // Read on every render: the hints state changes after the knowledge learns an answer.
  const problem = newNameProblem(value, knowledge);

  useEffect(() => onProblem(problem), [problem, onProblem]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const parents = value
        .split('/')
        .slice(0, -1)
        .map((part) => part.trim());
      const typed = value.split('/').at(-1) ?? '';
      modelFolders(model, value, controller.signal)
        .then((found) => {
          knowledge.learn(parents, typed, found);
          setHints(found);
          setError('');
        })
        .catch((e: unknown) => {
          if (!controller.signal.aborted) setError(errorText(e));
        });
    }, HINT_PAUSE);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [model, value, knowledge]);

  return (
    <Autocomplete
      freeSolo
      size="small"
      options={hints}
      filterOptions={(all) => all}
      getOptionLabel={(option) => (typeof option === 'string' ? option : option.path)}
      inputValue={value}
      onInputChange={(_, typed, reason) => reason === 'input' && onChange(fixTypedPath(typed, knowledge))}
      onChange={(_, picked) => typeof picked !== 'string' && picked && onChange(picked.path)}
      renderOption={(props, option) => (
        <li {...props} key={option.path}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: '100%' }}>
            <Box sx={{ width: 16, display: 'flex' }}>{!option.exists && <Add fontSize="inherit" />}</Box>
            <Typography sx={{ flex: 1 }}>{option.name}</Typography>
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
          label="Папка в модели"
          placeholder="New"
          error={Boolean(error) || Boolean(problem)}
          helperText={error || problem || undefined}
        />
      )}
    />
  );
}
