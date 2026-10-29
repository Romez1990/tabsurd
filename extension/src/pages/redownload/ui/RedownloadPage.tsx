import CloseIcon from '@mui/icons-material/Close';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useEffect, useState } from 'react';
import { qualityText, redownloadFiles, startRedownload } from '@/entities/download';
import { PresetSection } from '@/features/recompress-presets';
import { NO_RUN_PRESET, type RunPreset } from '@/shared/api';
import { displayPath, errorText } from '@/shared/lib';
import { initialRows, type RedownloadRow, readyItems } from '../model/rows';

/**
 * «Перекачка» (docs/extension/pages/downloads.md, section 3): the archive videos of a request of the Explorer item
 * «Redownload» are downloaded again and replace the old files. The number of the request is in the address:
 * `#redownload?request=12`.
 */
export function RedownloadPage() {
  const requestId = Number(new URLSearchParams(location.hash.split('?')[1] ?? '').get('request'));
  const [rows, setRows] = useState<RedownloadRow[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [preset, setPreset] = useState<RunPreset>(NO_RUN_PRESET);
  useEffect(() => {
    if (!requestId) return;
    void redownloadFiles(requestId)
      .then((files) => setRows(initialRows(files)))
      .catch((e: unknown) => setError(errorText(e)));
  }, [requestId]);

  if (!requestId) return <Alert severity="info">Перекачка начинается с пункта «Redownload» в Проводнике.</Alert>;
  if (error) return <Alert severity="error">{error}</Alert>;
  if (!rows) return <Typography color="text.secondary">Загрузка…</Typography>;
  const items = readyItems(rows);
  const update = (index: number, url: string) => setRows(rows.map((row, at) => (at === index ? { ...row, url } : row)));

  async function enqueue() {
    if (!items) return;
    setBusy(true);
    try {
      await startRedownload(requestId, items, preset);
      location.hash = 'downloads';
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack spacing={1.5}>
      <Typography variant="h6">Перекачка</Typography>
      {rows.map((row, index) => (
        <FileRow
          key={row.file.path}
          row={row}
          onUrl={(url) => update(index, url)}
          onRemove={() => setRows(rows.filter((_, at) => at !== index))}
        />
      ))}
      <PresetSection value={preset} onChange={setPreset} bySite />
      <Box>
        <Button variant="contained" disabled={!items || busy} onClick={() => void enqueue()}>
          В очередь
        </Button>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          Группа встанет на паузе: скачивание запускается в очереди.
        </Typography>
      </Box>
    </Stack>
  );
}

function FileRow({ row, onUrl, onRemove }: { row: RedownloadRow; onUrl: (url: string) => void; onRemove: () => void }) {
  const { file } = row;
  const name = displayPath(file.path).split('/').pop() ?? file.path;
  return (
    <Paper variant="outlined" sx={{ px: 1.5, py: 1, opacity: file.not_in_files ? 0.55 : 1 }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography noWrap title={name}>
            {name}
          </Typography>
          <Typography variant="body2" color="text.secondary" noWrap>
            {displayPath(file.path)} · {qualityText(file.short_side, file.fps)}
          </Typography>
          {file.not_in_files ? (
            <Typography variant="body2">Файла нет в базе: нужна индексация</Typography>
          ) : file.reuploads.length > 0 ? (
            <TextField
              select
              size="small"
              label="Перезалив"
              value={row.url}
              onChange={(e) => onUrl(e.target.value)}
              sx={{ mt: 1, minWidth: 360 }}
            >
              {file.reuploads.map((reupload) => (
                <MenuItem key={reupload.url} value={reupload.url}>
                  {[reupload.site, reupload.channel, reupload.published_at].filter(Boolean).join(' · ')}
                  {reupload.main ? ' · главный' : ''}
                </MenuItem>
              ))}
            </TextField>
          ) : (
            <TextField
              size="small"
              label="Ссылка"
              value={row.url}
              onChange={(e) => onUrl(e.target.value)}
              sx={{ mt: 1, minWidth: 360 }}
            />
          )}
        </Box>
        {!file.not_in_files && !row.url.trim() && <Chip size="small" color="warning" label="Нужна ссылка" />}
        <IconButton size="small" aria-label="Убрать из списка" title="Убрать из списка" onClick={onRemove}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Stack>
    </Paper>
  );
}
