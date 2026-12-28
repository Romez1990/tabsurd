import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import { useEffect, useState } from 'react';
import { createModel, type LibraryRoot, libraryRoots } from '@/entities/download';
import { errorText } from '@/shared/lib';
import { AsyncButton } from '@/shared/ui';
import { absolutePath, libraryPath } from '../model/model-path';
import { PathField } from './PathField';

/**
 * "Create a model": the folder outside models with suggestions, the name; the service checks the place, makes the
 * missing tags and puts the channel link into the new folder (docs/extension/pages/downloads.md, section 0).
 */
export function CreateModel({
  channelUrl,
  channelName,
  onCreated,
}: {
  channelUrl: string;
  channelName: string;
  onCreated: (folder: string) => void;
}) {
  const [roots, setRoots] = useState<readonly LibraryRoot[]>([]);
  const [place, setPlace] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [name, setName] = useState(channelName);
  const [error, setError] = useState('');

  useEffect(() => {
    libraryRoots().then(setRoots, (e: unknown) => setError(errorText(e)));
  }, []);

  async function create() {
    try {
      onCreated(await createModel(place.trim().replace(/\/+$/, ''), channelUrl, name));
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <Stack spacing={1}>
      <PathField
        label="Папка"
        placeholder="R lang T/Dance"
        value={place}
        onChange={(value) => {
          setPlace(value);
          setError('');
        }}
        insideModel={false}
        pickInitial={absolutePath(place, roots) ?? undefined}
        onPicked={(folder) => setPlace(libraryPath(folder, roots))}
        onProblem={setProblem}
      />
      <Stack direction="row" spacing={1}>
        <TextField
          size="small"
          label="Имя модели"
          value={name}
          onChange={(e) => setName(e.target.value)}
          sx={{ flex: 1 }}
        />
        <AsyncButton disabled={!place.trim() || !name.trim() || Boolean(problem)} onClick={() => create()}>
          Создать
        </AsyncButton>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
    </Stack>
  );
}
