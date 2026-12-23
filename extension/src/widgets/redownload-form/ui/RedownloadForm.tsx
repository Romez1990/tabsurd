import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import FormControlLabel from '@mui/material/FormControlLabel';
import LinearProgress from '@mui/material/LinearProgress';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useEffect, useState } from 'react';
import {
  linkPreview,
  type ModelChannel,
  matchOnChannels,
  pickFolder,
  qualityText,
  redownloadFiles,
  startRedownload,
} from '@/entities/download';
import { CreateQueueGroup, DEFAULT_QUEUE_PRIORITY } from '@/entities/queue';
import { FolderTree, queueFileReason, type ReasonOf, useFolderTree } from '@/features/folder-tree';
import { GroupSettings, GroupSettingsFooter } from '@/features/recompress-presets';
import { NO_RUN_PRESET, type RunPreset } from '@/shared/api';
import { displayPath, errorText } from '@/shared/lib';
import { openNextTab } from '@/shared/tab-opening';
import { CheckRow, Thumbnail, useCheckList } from '@/shared/ui';
import {
  applyMatch,
  canGo,
  initialRows,
  needsLinkPreview,
  type RedownloadRow,
  readyItems,
  sitePreview,
  withLink,
  withoutLink,
} from '../model/rows';

/** A censored version is made from the original (tidy-reel/docs/downloader.md, 10). */
const redownloadable: ReasonOf = (file) => {
  if (file.censored) return 'Цензурная версия не перескачивается';
  return queueFileReason(file);
};

/**
 * «Перескачать папку…» (docs/extension/pages/downloads.md, section 3): the checked videos of a folder are downloaded
 * again and replace the old files. `onDone` — the group is in the queue, the form folds.
 */
export function RedownloadForm({ open, onOpen }: { open: boolean; onOpen: (open: boolean) => void }) {
  const [folder, setFolder] = useState('');
  const files = useFolderTree(folder, redownloadable);
  const [rows, setRows] = useState<RedownloadRow[] | null>(null);
  const [channels, setChannels] = useState<ModelChannel[]>([]);
  const [onChannels, setOnChannels] = useState<ReadonlySet<string>>(new Set());
  const [channelErrors, setChannelErrors] = useState<Map<string, string>>(new Map());
  const [preset, setPreset] = useState<RunPreset>(NO_RUN_PRESET);
  const [priority, setPriority] = useState(DEFAULT_QUEUE_PRIORITY);
  const [keepOriginal, setKeepOriginal] = useState(false);
  const [thumbnailOnly, setThumbnailOnly] = useState(false);
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [fetching, setFetching] = useState(false);
  useEffect(() => {
    setRows(null);
    setChannels([]);
    setChannelErrors(new Map());
    setError('');
    setFetching(!!files.available.length);
    if (!files.available.length) return;
    let current = true;
    redownloadFiles([...files.available])
      .then(({ files: found, channels: models }) => {
        if (!current) return;
        setRows(initialRows(found));
        setChannels(models);
        setOnChannels(new Set(models.map((channel) => channel.url)));
      })
      .catch((e: unknown) => {
        if (current) setError(errorText(e));
      })
      .finally(() => {
        if (current) setFetching(false);
      });
    return () => {
      current = false;
    };
  }, [files.available]);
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
  const selected = rows?.filter((row) => files.checked.has(row.file.path)) ?? [];
  const items = readyItems(selected);
  const lookFor = withoutLink(selected);
  const choose = () =>
    void run(async () => {
      const picked = await pickFolder('Папка для перескачивания', folder || undefined);
      if (picked) setFolder(picked);
    });
  return (
    <CreateQueueGroup open={open} onOpen={onOpen} empty={!folder} title="Перескачать" choose={choose}>
      <Stack spacing={1.5}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Typography noWrap sx={{ flex: 1 }} color={folder ? 'text.primary' : 'text.secondary'}>
            {folder ? displayPath(folder) : 'Папка не выбрана'}
          </Typography>
          <Button size="small" onClick={choose}>
            Выбрать папку…
          </Button>
        </Stack>
        {(files.error || error) && <Alert severity="error">{files.error || error}</Alert>}
        {(files.loading || fetching || busy) && <LinearProgress />}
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
        {rows && (
          <>
            {selected.map((row) => (
              <FileRow
                key={row.file.path}
                row={row}
                onChange={(changed) =>
                  setRows(rows.map((r) => (r.file.path === row.file.path ? { ...r, ...changed } : r)))
                }
                onPreview={() => {
                  if (!needsLinkPreview(row)) return;
                  const url = row.url.trim();
                  void linkPreview(url)
                    .then((found) =>
                      setRows(
                        (current) =>
                          current?.map((r) =>
                            r.file.path === row.file.path && r.url.trim() === url ? { ...r, linkPreview: found } : r,
                          ) ?? current,
                      ),
                    )
                    .catch((e: unknown) => setError(errorText(e)));
                }}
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
            <GroupSettings
              preset={preset}
              onPreset={setPreset}
              bySite
              keepOriginal={keepOriginal}
              onKeepOriginal={setKeepOriginal}
            />
            <Box>
              <Typography variant="body2" color="text.secondary">
                Лучший из двух оригиналов, старый или скачанный, ждёт «Готово»: из него делается цензурированная версия.
              </Typography>
              <FormControlLabel
                control={<Checkbox checked={thumbnailOnly} onChange={(_, on) => setThumbnailOnly(on)} />}
                label="Только превью"
              />
              <Typography variant="body2" color="text.secondary">
                Чтобы вшить цензурированное превью, положите рядом {'<имя>_censored.jpg'}
              </Typography>
            </Box>
            {/* Off by default: the group goes at once unless the box is checked (downloads.md, section 3). */}
            <GroupSettingsFooter priority={priority} onPriority={setPriority} paused={paused} onPaused={setPaused}>
              <Button
                variant="contained"
                disabled={!items || busy}
                onClick={() =>
                  void run(async () => {
                    if (!items) return;
                    await startRedownload(items, preset, { keepOriginal, thumbnailOnly, priority, paused });
                    setFolder('');
                    onOpen(false);
                  })
                }
              >
                Скачать
              </Button>
            </GroupSettingsFooter>
          </>
        )}
      </Stack>
    </CreateQueueGroup>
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
  checked: ReadonlySet<string>;
  errors: Map<string, string>;
  onChange: (checked: ReadonlySet<string>) => void;
  canSearch: boolean;
  onSearch: () => void;
}) {
  const list = useCheckList({ rows: channels.map((channel) => channel.url), checked, onChange });
  if (channels.length === 0)
    return <Typography color="text.secondary">У моделей этих файлов нет ссылок на каналы</Typography>;
  return (
    <Stack spacing={0.5}>
      <Typography variant="body2">Каналы моделей</Typography>
      {channels.map((channel) => (
        <Box key={channel.url}>
          <CheckRow row={channel.url} list={list}>
            <Typography variant="body2" noWrap>
              {channel.name} · {channel.url}
            </Typography>
          </CheckRow>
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

function FileRow({
  row,
  onChange,
  onPreview,
}: {
  row: RedownloadRow;
  onChange: (changed: Partial<RedownloadRow>) => void;
  onPreview: () => void;
}) {
  const { file } = row;
  const onUrl = (url: string) => onChange(withLink(row, url));
  // A link picked from the similar ones without a preview from the channel is asked of the site at once.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a picked link asks, not every typed letter.
  useEffect(() => {
    if (row.candidates.some((item) => item.url === row.url)) onPreview();
  }, [row.url]);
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
          ) : file.error ? (
            <Typography variant="body2">{file.error}</Typography>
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
              <TextField
                size="small"
                label="Ссылка"
                value={row.url}
                onChange={(e) => onUrl(e.target.value)}
                onBlur={onPreview}
              />
              {row.candidates.length > 0 && !row.url.trim() && (
                <TextField
                  select
                  size="small"
                  label="Похожие на каналах"
                  value=""
                  onChange={(e) => onUrl(e.target.value)}
                >
                  {row.candidates.map((candidate) => (
                    <MenuItem
                      component="a"
                      key={candidate.url}
                      {...{ href: candidate.url, value: candidate.url }}
                      onClick={(event) => event.preventDefault()}
                      onAuxClick={(event) => {
                        if (event.button !== 1) return;
                        event.preventDefault();
                        void openNextTab({ url: candidate.url, active: false });
                      }}
                      sx={{ color: 'inherit', textDecoration: 'none' }}
                    >
                      {[candidate.title, candidate.channel, candidate.published_at].filter(Boolean).join(' · ')}
                    </MenuItem>
                  ))}
                </TextField>
              )}
            </Stack>
          )}
          {goes && file.has_thumbnail_frame && (
            <ThumbnailChoice row={row} onChange={(thumbnail) => onChange({ thumbnail })} />
          )}
        </Box>
        {goes && !row.url.trim() && <Chip size="small" color="warning" label="Нужна ссылка" />}
      </Stack>
    </Paper>
  );
}

/**
 * A file with a chosen frame: its thumbnail and the preview of the chosen reupload side by side, and which one the
 * file takes (docs/extension/pages/downloads.md, section 3).
 */
function ThumbnailChoice({ row, onChange }: { row: RedownloadRow; onChange: (thumbnail: 'frame' | 'site') => void }) {
  const site = sitePreview(row);
  return (
    <Stack spacing={1} sx={{ mt: 1 }}>
      <Stack direction="row" spacing={1}>
        <Picture url={row.file.thumbnail_url} alt="Выбранный кадр" />
        <Picture url={site} alt="Превью с сайта" />
      </Stack>
      <RadioGroup row value={row.thumbnail} onChange={(_, value) => onChange(value as 'frame' | 'site')}>
        <FormControlLabel value="frame" control={<Radio size="small" />} label="Выбранный кадр" />
        <FormControlLabel value="site" control={<Radio size="small" />} label="Превью с сайта" />
      </RadioGroup>
    </Stack>
  );
}

function Picture({ url, alt }: { url: string | null | undefined; alt: string }) {
  return (
    <Box sx={{ width: 160 }} title={alt}>
      <Thumbnail url={url} fluid />
    </Box>
  );
}
