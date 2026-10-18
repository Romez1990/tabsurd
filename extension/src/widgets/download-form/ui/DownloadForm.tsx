import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Collapse from '@mui/material/Collapse';
import FormControlLabel from '@mui/material/FormControlLabel';
import LinearProgress from '@mui/material/LinearProgress';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { useCallback, useEffect, useState } from 'react';
import {
  type ChannelCheck,
  type Check,
  checkChannel,
  checkVideo,
  enqueueChannel,
  enqueueVideo,
  type Filters,
  linkModel,
  type PageKind,
  pageKind,
  requestCookieAccess,
  subscribe,
} from '@/entities/download';
import { CreateFooter } from '@/entities/queue';
import {
  DEFAULT_FIELDS,
  listPresets,
  type Preset,
  type PresetFields,
  PresetFieldsEditor,
} from '@/features/recompress-presets';
import { displayPath, errorText, hostOf } from '@/shared/lib';
import { ChannelTarget } from './ChannelTarget';
import { FiltersForm } from './FiltersForm';
import { FolderChoice } from './FolderChoice';

/**
 * The "Download" form (docs/extension/pages/downloads.md, section 0) inside the popup: video or channel, folder,
 * one-time preset. `onQueued` gets the folder when the download is queued, `onClose` is Esc.
 */
export function DownloadForm({
  url,
  onQueued,
  onClose,
}: {
  url: string;
  onQueued: (folder: string) => void;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<PageKind>(() => pageKind(url) ?? 'video');
  const [check, setCheck] = useState<Check | ChannelCheck | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  /** The folder of the video, or the model of a channel; and the model to save the channel link in. */
  const [folder, setFolder] = useState<string | null>(null);
  const [linkTo, setLinkTo] = useState<string | null>(null);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [edits, setEdits] = useState<Partial<PresetFields>>({});
  const [filters, setFilters] = useState<Filters>({ from_end: false, music_only: false });
  const [onlyNew, setOnlyNew] = useState(true);
  const [keepOriginal, setKeepOriginal] = useState(false);
  const [start, setStart] = useState(true);
  const [presetOpen, setPresetOpen] = useState(false);
  /** How many pass the filters; `null` means still counting (tidy-reel/docs/downloader.md, section 6.0). */
  const [matching, setMatching] = useState<number | null>(null);

  async function load(nextKind = kind) {
    setBusy(true);
    setError('');
    setCheck(null);
    try {
      setCheck(nextKind === 'video' ? await checkVideo(url) : await checkChannel(url));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  // Recount on a filter change: the service keeps the channel list in memory and does not contact the site.
  useEffect(() => {
    if (kind !== 'channel' || !check || !('videos' in check)) return;
    let alive = true;
    setMatching(null);
    const timer = setTimeout(() => {
      void checkChannel(url, filters)
        .then((c) => alive && setMatching(c.matching))
        .catch((e: unknown) => {
          console.error(e);
          if (alive) setMatching(null);
        });
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [url, filters, check, kind]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the check runs once when the window opens; later only on demand.
  useEffect(() => {
    void load();
    void listPresets()
      .then((r) => setPresets(r.presets))
      .catch((e: unknown) => {
        console.error(e);
        setPresets([]);
      });
  }, []);

  const defaults = presets.find((p) => p.is_default);
  const site = sitePreset(presets, url);
  const base: PresetFields = {
    ...DEFAULT_FIELDS,
    ...(defaults?.fields ?? {}),
    ...(site?.fields ?? {}),
  } as PresetFields;
  const presetEdits = Object.keys(edits).length ? (edits as Record<string, unknown>) : null;

  const onTarget = useCallback((model: string | null, link: string | null) => {
    setFolder(model);
    setLinkTo(link);
  }, []);

  async function submit(action: 'video' | 'channel' | 'subscribe') {
    if (!folder) return;
    setBusy(true);
    try {
      const options = { keepOriginal, start };
      if (action === 'video') await enqueueVideo(url, folder, (check as Check).video.title, presetEdits, options);
      else {
        if (linkTo) await linkModel(linkTo, url);
        if (action === 'channel') await enqueueChannel(url, folder, filters, presetEdits, options);
        else await subscribe(url, folder, filters, presetEdits, onlyNew);
      }
      onQueued(action === 'video' ? folder : `${folder}/All`);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const video = check && 'video' in check ? check : null;
  const channel = check && 'videos' in check ? check : null;
  const canSubmit = Boolean(folder) && !busy && matching !== 0;
  // Enter queues what is in the form (in a text field only: a focused button handles Enter itself); Esc closes the popup.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key !== 'Enter' || e.isComposing || !(e.target instanceof HTMLInputElement) || !canSubmit) return;
      if (e.target.type === 'checkbox' || e.target.type === 'radio') return;
      void submit(video ? 'video' : 'channel');
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  return (
    <Stack sx={{ height: '100%', minHeight: 0 }}>
      <Stack spacing={2} sx={{ flex: 1, overflowY: 'auto', p: 2 }}>
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
          <Typography variant="subtitle1" sx={{ flex: 1 }} noWrap title={url}>
            {url}
          </Typography>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={kind}
            onChange={(_, v: PageKind | null) => {
              if (!v) return;
              setKind(v);
              void load(v);
            }}
          >
            <ToggleButton value="video">Видео</ToggleButton>
            <ToggleButton value="channel">Канал</ToggleButton>
          </ToggleButtonGroup>
          <Button size="small" onClick={() => void requestCookieAccess(url).then(() => load())}>
            Разрешить куки сайта
          </Button>
        </Stack>
        {busy && <LinearProgress />}
        {error && <Alert severity="error">{error}</Alert>}
        {video && (
          <Paper variant="outlined" sx={{ p: 1.5 }}>
            <Typography>{video.video.title}</Typography>
            <Typography variant="body2" color="text.secondary">
              {[
                video.video.channel,
                video.video.published_at,
                video.video.duration ? `${Math.round(video.video.duration / 60)} мин` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </Typography>
            {video.downloaded && <Alert severity="info">Уже скачано: {displayPath(video.downloaded)}</Alert>}
          </Paper>
        )}
        {channel && (
          <Paper variant="outlined" sx={{ p: 1.5 }}>
            <Typography>{channel.title}</Typography>
            <Typography variant="body2" color="text.secondary">
              Видео на канале: {channel.videos}, уже скачано: {channel.downloaded}
            </Typography>
            <Typography variant="body2" color={matching === 0 ? 'error' : 'text.primary'}>
              {matching === null
                ? 'Считается, сколько скачается…'
                : matching === 0
                  ? 'По фильтрам видео нет'
                  : `Скачается видео: ${matching}`}
            </Typography>
          </Paper>
        )}
        {video && (
          <FolderChoice
            key={url}
            found={video}
            channelUrl={video.video.channel_url ?? url}
            channelName={video.video.channel ?? ''}
            onFolder={setFolder}
          />
        )}
        {channel && (
          <ChannelTarget
            key={url}
            found={channel}
            channelUrl={url}
            channelName={channel.title ?? ''}
            onChange={onTarget}
          />
        )}
        {channel && <FiltersForm filters={filters} onChange={setFilters} />}
        {check && presets.length > 0 && (
          <Stack spacing={1}>
            <Button
              size="small"
              sx={{ alignSelf: 'flex-start', textTransform: 'none' }}
              onClick={() => setPresetOpen((open) => !open)}
            >
              Сжатие: {site ? `пресет «${site.name}»` : '«По умолчанию»'} {presetOpen ? '▴' : '▾'}
            </Button>
            <Collapse in={presetOpen} unmountOnExit>
              <Typography variant="body2" color="text.secondary">
                Галочка — своё значение на этот раз
              </Typography>
              <PresetFieldsEditor fields={edits} base={base} onChange={setEdits} />
            </Collapse>
          </Stack>
        )}
        {check && (
          <FormControlLabel
            control={<Checkbox size="small" checked={keepOriginal} onChange={(_, v) => setKeepOriginal(v)} />}
            label="Временно сохранить оригинал — рядом со сжатым до галочки «Готово» в очереди"
          />
        )}
      </Stack>
      {check && (
        <Box sx={{ borderTop: 1, borderColor: 'divider', bgcolor: 'background.paper', px: 2, py: 1 }}>
          <CreateFooter start={start} onStart={setStart}>
            {video && (
              <Button variant="contained" disabled={!folder || busy} onClick={() => void submit('video')}>
                {video.downloaded ? 'Скачать ещё раз' : 'Скачать'}
              </Button>
            )}
            {channel && (
              <>
                {/* No need to wait for the count: the group is queued showing "counting…". */}
                <Button
                  variant="contained"
                  disabled={!folder || busy || matching === 0}
                  onClick={() => void submit('channel')}
                >
                  Скачать канал
                </Button>
                <Button variant="outlined" disabled={!folder || busy} onClick={() => void submit('subscribe')}>
                  Подписаться
                </Button>
                <FormControlLabel
                  control={<Checkbox size="small" checked={onlyNew} onChange={(_, v) => setOnlyNew(v)} />}
                  label="Подписка: только новое"
                />
              </>
            )}
            {!folder && (
              <Typography variant="body2" color="text.secondary">
                {channel ? 'Выберите или создайте модель' : 'Выберите папку'}
              </Typography>
            )}
          </CreateFooter>
        </Box>
      )}
    </Stack>
  );
}

/** Site preset by address: the site label appears in the domain (YouTube for youtube.com). */
function sitePreset(presets: readonly Preset[], url: string): Preset | undefined {
  const host = hostOf(url).toLowerCase();
  return presets.find((p) => !p.is_default && p.sites.some((label) => host.includes(label.toLowerCase())));
}
