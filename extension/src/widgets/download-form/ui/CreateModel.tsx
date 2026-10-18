import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import { useEffect, useState } from 'react';
import { createModel, categories as listCategories } from '@/entities/download';
import { errorText } from '@/shared/lib';

/** "Create a model": the category, the name; the channel link goes into the new folder (tidy-reel/docs/downloader.md, section 4). */
export function CreateModel({
  channelUrl,
  channelName,
  onCreated,
}: {
  channelUrl: string;
  channelName: string;
  onCreated: (folder: string) => void;
}) {
  const [categoryList, setCategoryList] = useState<string[]>([]);
  const [category, setCategory] = useState('');
  const [name, setName] = useState(channelName);
  const [error, setError] = useState('');

  useEffect(() => {
    void listCategories().then(setCategoryList);
  }, []);

  async function create() {
    try {
      onCreated(await createModel(category, channelUrl, name));
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={1}>
        <TextField
          select
          size="small"
          label="Категория"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          sx={{ minWidth: 240, flex: 1 }}
        >
          {categoryList.map((c) => (
            <MenuItem key={c} value={c}>
              {c}
            </MenuItem>
          ))}
        </TextField>
        <TextField size="small" label="Имя модели" value={name} onChange={(e) => setName(e.target.value)} />
        <Button disabled={!category || !name.trim()} onClick={() => void create()}>
          Создать
        </Button>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
    </Stack>
  );
}
