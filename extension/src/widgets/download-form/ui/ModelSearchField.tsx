import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useEffect, useState } from 'react';
import { type ModelMatch, searchModels } from '@/entities/download';
import { errorText } from '@/shared/lib';

const PAUSE = 250;

/** "Add to a model…": one field that suggests models by a part of the name as it is typed (docs/extension/pages/downloads.md, section 0). */
export function ModelSearchField({ onPick }: { onPick: (match: ModelMatch) => void }) {
  const [query, setQuery] = useState('');
  const [options, setOptions] = useState<ModelMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    if (!query.trim()) {
      setOptions([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setOptions([]);
    const timer = setTimeout(() => {
      searchModels(query)
        .then((found) => {
          if (!alive) return;
          setOptions(found);
          setError('');
        })
        .catch((e: unknown) => alive && setError(errorText(e)))
        .finally(() => {
          if (alive) setLoading(false);
        });
    }, PAUSE);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [query]);

  return (
    <Autocomplete
      loading={loading}
      loadingText={<CircularProgress size={16} aria-label="Загрузка подсказок" />}
      size="small"
      options={options}
      filterOptions={(all) => all}
      getOptionLabel={(option) => option.name}
      isOptionEqualToValue={(a, b) => a.folder === b.folder}
      inputValue={query}
      onInputChange={(_, value) => setQuery(value)}
      onChange={(_, value) => value && onPick(value)}
      noOptionsText={query.trim() ? 'Моделей не нашлось' : 'Начните вводить имя модели'}
      renderOption={(props, option) => (
        <li {...props} key={option.folder}>
          <Stack>
            <Typography>{option.name}</Typography>
            <Typography variant="caption" color="text.secondary">
              {option.category}
            </Typography>
          </Stack>
        </li>
      )}
      renderInput={(params) => (
        <TextField {...params} label="Имя модели" error={Boolean(error)} helperText={error || undefined} />
      )}
    />
  );
}
