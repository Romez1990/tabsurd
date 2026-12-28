import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import LinearProgress from '@mui/material/LinearProgress';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type ChannelCheck,
  type Check,
  checkChannel,
  enqueueChannel,
  enqueueVideo,
  type Filters,
  type FormMode,
  linkModel,
  type PageKind,
  pageKind,
  rememberFolder,
  requestCookieAccess,
  type Subscription,
  subscribe,
} from '@/entities/download';
import { DEFAULT_QUEUE_PRIORITY } from '@/entities/queue';
import { GroupSettings, GroupSettingsFooter } from '@/features/recompress-presets';
import { NO_RUN_PRESET, type RunPreset } from '@/shared/api';
import { displayPath, errorText } from '@/shared/lib';
import { AsyncButton, usePendingAction } from '@/shared/ui';
import { isChannelEmpty, type PreparedForm, prepareForm } from '../model/prepare';
import type { FormResult } from '../model/result';
import { ChannelActions, type ChannelMode } from './ChannelActions';
import { ChannelTarget } from './ChannelTarget';
import { FiltersForm } from './FiltersForm';
import { FolderChoice, type FolderPick } from './FolderChoice';
import { FormError } from './FormError';
import { SubscriptionEdit } from './SubscriptionEdit';

/**
 * The form of a video, a channel or a subscription (docs/extension/pages/downloads.md, sections 0 and 0.1): one
 * component in the popup and in the dialog of the "Subscriptions" page. `mode` is "edit" for an existing subscription
 * (`subscription` is given in the dialog; the popup finds it by the address). `onDone` gets what was done, `onClose` is Esc.
 */
export function DownloadForm({
  url,
  mode = 'download',
  initialKind,
  subscription,
  tabId,
  onDone,
  onClose,
}: {
  url: string;
  mode?: FormMode;
  initialKind?: PageKind | undefined;
  subscription?: Subscription;
  tabId?: number;
  onDone: (result: FormResult) => void;
  onClose: () => void;
}) {
  if (mode === 'edit')
    return <SubscriptionEdit url={url} subscription={subscription} onDone={onDone} onClose={onClose} />;
  return (
    <NewDownload
      url={url}
      tabId={tabId}
      initialMode={mode}
      initialKind={initialKind}
      onDone={onDone}
      onClose={onClose}
    />
  );
}

/**
 * A video or a channel that is not subscribed to yet: download it, or (a channel) subscribe. The common settings
 * (the preset, «Временно сохранить оригинал», the priority and the initial pause) live here, above the switch of the
 * mode, so they survive «Скачать» / «Подписаться» (docs/extension/pages/downloads.md, section 0.1).
 */
function NewDownload({
  url,
  initialMode,
  initialKind,
  tabId,
  onDone,
  onClose,
}: {
  url: string;
  initialMode: ChannelMode;
  initialKind: PageKind | undefined;
  tabId: number | undefined;
  onDone: (result: FormResult) => void;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<PageKind>(() => initialKind ?? pageKind(url) ?? 'video');
  const [mode, setMode] = useState<ChannelMode>(initialMode);
  const [prepared, setPrepared] = useState<PreparedForm | null>(null);
  const check = prepared?.check;
  const generation = useRef(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  /** The folder of the video, or the model of a channel; and the model to save the channel link in (null: nowhere). */
  const [folder, setFolder] = useState<string | null>(null);
  const [linkTo, setLinkTo] = useState<string | null>(null);
  /** The model the folder of the video lies in, to remember the folder for it. */
  const [folderModel, setFolderModel] = useState<string | null>(null);
  /** False for «Папка без модели»: the service then refuses a model folder (docs/extension/pages/downloads.md, section 0). */
  const [insideModel, setInsideModel] = useState(true);
  const [preset, setPreset] = useState<RunPreset>(NO_RUN_PRESET);
  const [filters, setFilters] = useState<Filters>({
    retry_missing: false,
    from_end: false,
    music_only: false,
    keep_no_music: false,
  });
  const [onlyNew, setOnlyNew] = useState(false);
  const [keepOriginal, setKeepOriginal] = useState(false);
  const [paused, setPaused] = useState(false);
  const [priority, setPriority] = useState(DEFAULT_QUEUE_PRIORITY);
  /** How many pass the filters; `null` means still counting (tidy-reel/docs/downloader.md, section 6.0). */
  const [counts, setCounts] = useState<ChannelCheck | null>(null);
  const matching = counts?.matching ?? null;
  const toTrash = counts?.to_trash ?? 0;
  const empty = isChannelEmpty(counts);

  async function load(nextKind = kind) {
    setBusy(true);
    const current = ++generation.current;
    setPrepared(null);
    setFolder(null);
    setCounts(null);
    setError('');
    try {
      const result = await prepareForm(url, nextKind, tabId);
      if (current !== generation.current) return;
      if ('videos' in result.check) setCounts(result.check);
      const previous = result.defaults;
      if (previous) {
        setKeepOriginal(previous.keep_original);
        setPaused(previous.paused);
        setPriority(previous.priority);
        setPreset({ preset_id: previous.preset_id, preset_edits: previous.preset_edits });
        setFilters((current) => ({
          ...current,
          music_only: previous.music_only,
          keep_no_music: previous.keep_no_music,
        }));
      }
      setPrepared(result);
    } catch (e) {
      if (current === generation.current) setError(errorText(e));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }
  // Recount on a filter change: the service keeps the channel list in memory and does not contact the site.
  useEffect(() => {
    if (kind !== 'channel' || !check || !('videos' in check)) return;
    if (check.videos === null) {
      setCounts(null);
      return;
    }
    if (
      !filters.retry_missing &&
      !filters.from_end &&
      !filters.music_only &&
      !filters.keep_no_music &&
      !filters.date_from &&
      !filters.date_to &&
      !filters.number_from &&
      !filters.number_to &&
      !filters.min_duration &&
      !filters.max_duration
    ) {
      setCounts(check);
      return;
    }
    let alive = true;
    setCounts(null);
    const timer = setTimeout(() => {
      void checkChannel(url, filters)
        .then((c) => alive && setCounts(c))
        .catch((e: unknown) => {
          console.error(e);
          if (alive) setCounts(null);
        });
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [url, filters, check, kind]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the check runs once when the window opens; later only on demand.
  useEffect(() => {
    if (!generation.current) void load();
  }, []);

  const onTarget = useCallback((target: string | null, link: string | null) => {
    setFolder(target);
    setLinkTo(link);
  }, []);

  const onFolder = useCallback((pick: FolderPick) => {
    setFolder(pick.folder);
    setLinkTo(pick.linkTo);
    setFolderModel(pick.model);
    setInsideModel(pick.insideModel);
  }, []);

  const submission = usePendingAction();
  const submit = () =>
    submission.run(async () => {
      if (!folder) return;
      setError('');
      setBusy(true);
      try {
        const options = {
          keepOriginal,
          paused,
          priority,
          musicOnly: filters.music_only,
          keepNoMusic: filters.music_only && filters.keep_no_music,
          insideModel,
        };
        if (kind === 'video') {
          if (linkTo) await linkModel(linkTo, (check as Check).video.channel_url ?? url);
          await enqueueVideo(url, folder, (check as Check).video.title, preset, {
            ...options,
            lookup: check as Check,
            ...(prepared?.defaults ? { appendTo: prepared.defaults.job_id } : {}),
          });
          // The folder is queued: failing to remember it must not look like a failed download.
          await rememberFolder(folder, folderModel).catch((e: unknown) => console.error(e));
          onDone({ action: 'video', folder });
          return;
        }
        // Use the canonical link for the model. The service checks both addresses when subscribing.
        const channelUrl = (check as ChannelCheck).channel_url ?? url;
        if (linkTo) await linkModel(linkTo, channelUrl);
        // Both modes send the common settings; a subscription keeps them for every new group (section 0.1).
        if (mode === 'download') await enqueueChannel(url, folder, filters, preset, options);
        else await subscribe(url, folder, filters, preset, onlyNew, { ...options, groupPaused: paused });
        onDone({ action: mode === 'download' ? 'channel' : 'subscribed' });
      } catch (e) {
        setError(errorText(e));
      } finally {
        setBusy(false);
      }
    });

  const video = check && 'video' in check ? check : null;
  const channel = check && 'videos' in check ? (counts ?? check) : null;
  // No need to wait for the count of a download: the group is queued showing "counting…".
  const canSubmit = Boolean(check && folder) && !busy && !submission.pending && !(mode === 'download' && empty);
  // Enter queues what is in the form (in a text field only: a focused button handles Enter itself); Esc closes the popup.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key !== 'Enter' || e.isComposing || !(e.target instanceof HTMLInputElement) || !canSubmit) return;
      if (e.target.type === 'checkbox' || e.target.type === 'radio') return;
      // Enter picks a suggestion of the model field while its list is open.
      if (e.target.getAttribute('aria-expanded') === 'true') return;
      void submit();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  if (!prepared && !error) return <LinearProgress />;

  return (
    <Stack sx={{ height: '100%', minHeight: 0, position: 'relative' }}>
      {busy && !submission.pending && (
        <LinearProgress
          sx={{
            position: 'absolute',
            inset: '0 0 auto',
            opacity: 0,
            animation: 'reveal 0s 200ms forwards',
            '@keyframes reveal': { to: { opacity: 1 } },
          }}
        />
      )}
      <Stack spacing={2} useFlexGap sx={{ flex: 1, overflowY: 'auto', p: 2 }}>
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
          <AsyncButton size="small" onClick={() => requestCookieAccess(url).then(() => load())}>
            Разрешить куки сайта
          </AsyncButton>
        </Stack>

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
            {channel.videos !== null && (
              <>
                <Typography variant="body2" color="text.secondary">
                  Всего видео — {channel.videos}
                  <br />
                  Есть в архиве — {channel.present}
                  <br />
                  Ранее скачано, но файлов нет — {channel.missing}
                  <br />
                  Новых видео — {channel.new_videos}
                  <br />
                  Без музыки — {channel.no_music}
                </Typography>
                <Typography variant="body2" color={empty ? 'error' : 'text.primary'}>
                  {matching === null
                    ? 'Подсчитывается…'
                    : empty
                      ? 'По фильтрам видео нет'
                      : `Будет скачано — ${matching}`}
                  {toTrash > 0 && (
                    <>
                      <br />
                      Сразу в корзину — {toTrash}
                    </>
                  )}
                </Typography>
              </>
            )}
          </Paper>
        )}
        {video && prepared?.folders && (
          <FolderChoice
            folders={prepared.folders}
            previous={prepared.defaults?.folder}
            previousModel={prepared.previousModel}
            key={url}
            found={video}
            channelUrl={video.video.channel_url ?? url}
            channelName={video.video.channel ?? ''}
            linkable={Boolean(video.video.channel_url)}
            onChange={onFolder}
          />
        )}
        {channel && (
          <ChannelTarget
            key={url}
            found={channel}
            channelUrl={channel.channel_url ?? url}
            channelName={channel.title ?? ''}
            onChange={onTarget}
          />
        )}
        {channel && mode === 'download' && (
          <FormControlLabel
            control={
              <Checkbox
                checked={filters.retry_missing}
                onChange={(_, on) => setFilters({ ...filters, retry_missing: on })}
              />
            }
            label="Скачать повторно отсутствующие видео"
          />
        )}
        {channel && <FiltersForm filters={filters} onChange={setFilters} />}
        {check && (
          <Stack spacing={0.5}>
            {/* Music filter (tidy-reel/docs/downloader.md, section 8): without music a video is not downloaded
                again; "keep separately" downloads it into `New/No music` of the model. */}
            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  checked={filters.music_only}
                  onChange={(_, on) =>
                    setFilters({ ...filters, music_only: on, keep_no_music: on ? filters.keep_no_music : false })
                  }
                />
              }
              label="Только с музыкой"
            />
            <FormControlLabel
              sx={{ pl: 3 }}
              disabled={!filters.music_only}
              control={
                <Checkbox
                  size="small"
                  checked={filters.music_only && filters.keep_no_music}
                  onChange={(_, on) => setFilters({ ...filters, keep_no_music: on })}
                />
              }
              label="Сохранять видео без музыки отдельно"
            />
          </Stack>
        )}
        {check && (
          <GroupSettings
            presets={prepared?.presets}
            preset={preset}
            onPreset={setPreset}
            bySite
            url={url}
            keepOriginal={keepOriginal}
            onKeepOriginal={setKeepOriginal}
          />
        )}
        <FormError message={error} onRetry={!busy && !check ? () => load() : undefined} />
      </Stack>
      {check && (
        <Box sx={{ borderTop: 1, borderColor: 'divider', bgcolor: 'background.paper', px: 2, py: 1 }}>
          {video && (
            <GroupSettingsFooter priority={priority} onPriority={setPriority} paused={paused} onPaused={setPaused}>
              <Button
                loading={submission.slow}
                aria-busy={submission.pending}
                variant="contained"
                disabled={!folder || busy || submission.pending}
                onClick={() => submit()}
              >
                {video.downloaded ? 'Скачать ещё раз' : 'Скачать'}
              </Button>
              {!folder && <NeedFolder text="Выберите папку" />}
            </GroupSettingsFooter>
          )}
          {channel && (
            <GroupSettingsFooter priority={priority} onPriority={setPriority} paused={paused} onPaused={setPaused}>
              <ChannelActions
                mode={mode}
                onMode={(next) => {
                  setMode(next);
                  if (next !== 'download') setFilters((current) => ({ ...current, retry_missing: false }));
                }}
                onlyNew={onlyNew}
                onOnlyNew={setOnlyNew}
                disabled={!canSubmit}
                submission={submission}
                onSubmit={submit}
              />
              {!folder && <NeedFolder text="Выберите или создайте модель" />}
            </GroupSettingsFooter>
          )}
        </Box>
      )}
    </Stack>
  );
}

function NeedFolder({ text }: { text: string }) {
  return (
    <Typography variant="body2" color="text.secondary">
      {text}
    </Typography>
  );
}
