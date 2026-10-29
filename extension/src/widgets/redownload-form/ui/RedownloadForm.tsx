import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import FormControlLabel from '@mui/material/FormControlLabel';
import LinearProgress from '@mui/material/LinearProgress';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useEffect, useState } from 'react';
import {
  type ModelChannel,
  matchOnChannels,
  pickFolder,
  qualityText,
  redownloadChannels,
  redownloadFiles,
  startRedownload,
} from '@/entities/download';
import { FolderTree, type ReasonOf, useFolderTree } from '@/features/folder-tree';
import { PresetSection } from '@/features/recompress-presets';
import { NO_RUN_PRESET, type RunPreset } from '@/shared/api';
import { displayPath, errorText } from '@/shared/lib';
import { applyMatch, canGo, initialRows, type RedownloadRow, readyItems, withoutLink } from '../model/rows';

/** A censored version is made from the original, the database must know a file (tidy-reel/docs/downloader.md, 10). */
const redownloadable: ReasonOf = (file) => {
  if (file.censored) return 'Цензурная версия не перескачивается';
  return file.in_files ? null : 'Файла нет в базе: нужна индексация';
};

/**
 * «Перескачать папку…» (docs/extension/pages/downloads.md, section 3): the checked videos of a folder are downloaded
 * again and replace the old files. `onDone` — the group is in the queue, the form folds.
 */
export function RedownloadForm({ onDone }: { onDone: () => void }) {
  const [folder, setFolder] = useState('');
  const files = useFolderTree(folder, redownloadable);
  const [rows, setRows] = useState<RedownloadRow[] | null>(null);
  const [channels, setChannels] = useState<ModelChannel[]>([]);
  const [onChannels, setOnChannels] = useState<Set<string>>(new Set());
  const [channelErrors, setChannelErrors] = useState<Map<string, string>>(new Map());
  const [preset, setPreset] = useState<RunPreset>(NO_RUN_PRESET);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Another folder or other checks: the list is made again by «Дальше».
  // biome-ignore lint/correctness/useExhaustiveDependencies: the values are triggers, the effect does not read them.
  useEffect(() => {
    setRows(null);
    setChannels([]);
    setChannelErrors(new Map());
  }, [folder, files.checked]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const items = rows ? readyItems(rows) : null;
  const lookFor = rows ? withoutLink(rows) : [];

  return (
    <Paper variant="outlined" sx={{ p: 1.5 }}>
      <Stack spacing={1.5}>
        <Typography variant="subtitle1">Перескачивание</Typography>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Typography noWrap sx={{ flex: 1 }} color={folder ? 'text.primary' : 'text.secondary'}>
            {folder ? displayPath(folder) : 'Папка не выбрана'}
          </Typography>
          <Button
            size="small"
            onClick={() =>
              void run(async () => {
                const picked = await pickFolder('Папка для перескачивания', folder || undefined);
                if (picked) setFolder(picked);
              })
            }
          >
            Выбрать папку…
          </Button>
        </Stack>
        {(files.error || error) && <Alert severity="error">{files.error || error}</Alert>}
        {(files.loading || busy) && <LinearProgress />}
        {files.tree &&
          (files.tree.files.length + files.tree.folders.length === 0 ? (
            <Typography color="text.secondary">В папке нет видео</Typography>
          ) : (
            <FolderTree
              tree={files.tree}
              checked={files.checked}
              onChange={files.setChecked}
              reasonOf={redownloadable}
            />
          ))}
        {files.tree && !rows && (
          <Box>
            <Button
              variant="outlined"
              disabled={files.checked.size === 0 || busy}
              onClick={() =>
                void run(async () => {
                  const paths = [...files.checked];
                  const [found, models] = await Promise.all([redownloadFiles(paths), redownloadChannels(paths)]);
                  setRows(initialRows(found));
                  setChannels(models);
                  setOnChannels(new Set(models.map((channel) => channel.url)));
                })
              }
            >
              Дальше
            </Button>
          </Box>
        )}
        {rows && (
          <>
            {rows.map((row, index) => (
              <FileRow
                key={row.file.path}
                row={row}
                onUrl={(url) => setRows(rows.map((r, at) => (at === index ? { ...r, url } : r)))}
              />
            ))}
            <Channels
              channels={channels}
              checked={onChannels}
              errors={channelErrors}
              onChange={setOnChannels}
              canSearch={lookFor.length > 0 && onChannels.size > 0 && !busy}
              onSearch={() =>
                void run(async () => {
                  const match = await matchOnChannels([...onChannels], lookFor);
                  setRows((current) => (current ? applyMatch(current, match) : current));
                  setChannelErrors(new Map(match.errors.map((item) => [item.url, item.error])));
                })
              }
            />
            <PresetSection value={preset} onChange={setPreset} bySite />
            <Box>
              <Button
                variant="contained"
                disabled={!items || busy}
                onClick={() =>
                  void run(async () => {
                    if (!items) return;
                    await startRedownload(items, preset);
                    setFolder('');
                    onDone();
                  })
                }
              >
                В очередь
              </Button>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                Группа встанет на паузе: скачивание запускается в очереди.
              </Typography>
            </Box>
          </>
        )}
      </Stack>
    </Paper>
  );
}

/** The channels of the models of the files, checked at first, and «Найти на каналах». */
function Channels({
  channels,
  checked,
  errors,
  onChange,
  canSearch,
  onSearch,
}: {
  channels: ModelChannel[];
  checked: Set<string>;
  errors: Map<string, string>;
  onChange: (checked: Set<string>) => void;
  canSearch: boolean;
  onSearch: () => void;
}) {
  if (channels.length === 0)
    return <Typography color="text.secondary">У моделей этих файлов нет ссылок на каналы</Typography>;
  return (
    <Stack spacing={0.5}>
      <Typography variant="body2">Каналы моделей</Typography>
      {channels.map((channel) => (
        <Box key={channel.url}>
          <FormControlLabel
            control={
              <Checkbox
                size="small"
                checked={checked.has(channel.url)}
                onChange={(_, on) => {
                  const next = new Set(checked);
                  if (on) next.add(channel.url);
                  else next.delete(channel.url);
                  onChange(next);
                }}
              />
            }
            label={`${channel.name} · ${channel.url}`}
          />
          {errors.has(channel.url) && (
            <Typography variant="body2" color="error" sx={{ pl: 4 }}>
              Канал не открылся: {errors.get(channel.url)}
            </Typography>
          )}
        </Box>
      ))}
      <Box>
        <Button size="small" variant="outlined" disabled={!canSearch} onClick={onSearch}>
          Найти на каналах
        </Button>
      </Box>
    </Stack>
  );
}

function FileRow({ row, onUrl }: { row: RedownloadRow; onUrl: (url: string) => void }) {
  const { file } = row;
  const name = displayPath(file.path).split('/').pop() ?? file.path;
  const goes = canGo(file);
  return (
    <Paper variant="outlined" sx={{ px: 1.5, py: 1, opacity: goes ? 1 : 0.55 }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography noWrap title={name}>
            {name}
          </Typography>
          <Typography variant="body2" color="text.secondary" noWrap>
            {displayPath(file.path)} · {qualityText(file.short_side, file.fps)}
          </Typography>
          {file.censored ? (
            <Typography variant="body2">Цензурная версия не перескачивается</Typography>
          ) : file.not_in_files ? (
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
            <Stack spacing={1} sx={{ mt: 1 }}>
              <TextField size="small" label="Ссылка" value={row.url} onChange={(e) => onUrl(e.target.value)} />
              {row.candidates.length > 0 && !row.url.trim() && (
                <TextField
                  select
                  size="small"
                  label="Похожие на каналах"
                  value=""
                  onChange={(e) => onUrl(e.target.value)}
                >
                  {row.candidates.map((candidate) => (
                    <MenuItem key={candidate.url} value={candidate.url}>
                      {[candidate.title, candidate.channel, candidate.published_at].filter(Boolean).join(' · ')}
                    </MenuItem>
                  ))}
                </TextField>
              )}
            </Stack>
          )}
        </Box>
        {goes && !row.url.trim() && <Chip size="small" color="warning" label="Нужна ссылка" />}
      </Stack>
    </Paper>
  );
}
