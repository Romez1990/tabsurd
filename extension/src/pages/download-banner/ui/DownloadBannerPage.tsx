import CloseIcon from '@mui/icons-material/Close';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import Button from '@mui/material/Button';
import { purple } from '@mui/material/colors';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { useEffect, useRef, useState } from 'react';
import { type FormMode, showKnownDownload } from '@/entities/download';
import {
  formatInterest,
  type KnownWatch,
  likeChannel,
  likeVideo,
  openedText,
  openInVlc,
  profileText,
  SympathyControl,
  vlcText,
} from '@/entities/watch';
import {
  type BannerState,
  type DownloadFrameMessage,
  downloadedLabel,
  queuedLabel,
  readBannerState,
  refreshBannerState,
  requestDownloadForm,
  watchBannerState,
} from '@/features/download-banner';
import { AttentionBanner } from '@/features/queue-attention';
import { browser } from '@/shared/browser';
import { errorText } from '@/shared/lib';

/**
 * The "Download" banner in an iframe on a site (docs/extension/pages/site_page.md, section 3); the address and the
 * kind of the page come in `?url=&kind=`, its state (queued, downloaded, subscribed) from `storage.session`.
 */
export function DownloadBannerPage() {
  const params = new URLSearchParams(location.search);
  const url = params.get('url') ?? '';
  const channel = params.get('kind') === 'channel';
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<BannerState | null>(null);
  const [hint, setHint] = useState('');
  useEffect(() => {
    void readBannerState(url).then((stored) => setState((current) => current ?? stored));
    return watchBannerState(url, setState);
  }, [url]);

  /** The form opens in the popup; if the browser cannot open it from here, the banner points to the key. */
  async function openForm(mode: FormMode) {
    setHint((await requestDownloadForm(url, mode)) ? '' : 'Не открылось: нажмите Alt+Shift+D');
  }
  async function showInFolder() {
    setHint('');
    await showKnownDownload(url).catch((e: unknown) => setHint(errorText(e)));
  }
  // The iframe height follows the content.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(() =>
      post({ tabsurd: 'download-banner-height', height: Math.ceil(el.getBoundingClientRect().height) }),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <Paper ref={box} sx={{ px: 1.5, py: 1 }}>
      {/* "Needs your decision" goes where the video banner is (docs/extension/queues.md, section 4). */}
      <AttentionBanner
        dense
        onOpen={(section) => void browser.tabs.create({ url: `${browser.runtime.getURL('/app.html')}#${section}` })}
      />
      {hint && (
        <Typography variant="body2" color="text.secondary" sx={{ pb: 0.5 }}>
          {hint}
        </Typography>
      )}
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Stack direction="row" spacing={1} sx={{ flex: 1, minWidth: 0 }}>
          {channel ? (
            <ChannelButtons subscribed={state?.subscriptionId != null} onOpen={(mode) => void openForm(mode)} />
          ) : (
            <VideoButtons state={state} onOpen={() => void openForm('download')} onShow={() => void showInFolder()} />
          )}
        </Stack>
        <IconButton size="small" aria-label="Закрыть" onClick={() => post({ tabsurd: 'download-banner-close' })}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Stack>
      {!channel && state?.watch && (
        <WatchInfo
          watch={state.watch}
          downloaded={Boolean(state.downloaded)}
          onError={setHint}
          onChanged={() => void refreshBannerState(url).catch((e: unknown) => setHint(errorText(e)))}
        />
      )}
    </Paper>
  );
}

/**
 * What the viewing statistics know of the video (docs/extension/pages/site_page.md, sections 2 and 3): how often it
 * was opened and watched, the interest and the profile; for a downloaded one also VLC and «Play»; the sympathies.
 */
function WatchInfo({
  watch,
  downloaded,
  onError,
  onChanged,
}: {
  watch: KnownWatch;
  downloaded: boolean;
  onError: (text: string) => void;
  onChanged: () => void;
}) {
  const profile = profileText(watch.profile);
  const facts = [
    openedText(watch.opens, watch.played_seconds),
    watch.interest === null ? null : `интерес ${formatInterest(watch.interest)}`,
    profile,
    downloaded ? vlcText(watch.vlc_opens, watch.vlc_played_seconds) : null,
  ].filter(Boolean);
  const run = (action: () => Promise<void>) =>
    void action()
      .then(onChanged)
      .catch((e: unknown) => onError(errorText(e)));
  return (
    <Stack spacing={0.5} sx={{ pt: 1 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
          {facts.join(' · ')}
        </Typography>
        {downloaded && watch.video_id !== null && (
          <Button
            size="small"
            startIcon={<PlayArrowIcon />}
            onClick={() => run(() => openInVlc(watch.video_id as number, null))}
          >
            Play
          </Button>
        )}
      </Stack>
      {watch.video_id !== null && (
        <SympathyControl
          label="Симпатия к видео"
          value={watch.sympathy}
          onChange={(sympathy) => run(() => likeVideo(watch.video_id as number, sympathy))}
        />
      )}
      {watch.channel_id !== null && (
        <SympathyControl
          label="Симпатия к каналу"
          value={watch.channel_sympathy}
          onChange={(sympathy) => run(() => likeChannel(watch.channel_id as number, sympathy))}
        />
      )}
    </Stack>
  );
}

/** The channel: the switch "Download" / "Subscribe", or "Download" and the green "Subscribed" for a subscribed one. */
function ChannelButtons({ subscribed, onOpen }: { subscribed: boolean; onOpen: (mode: FormMode) => void }) {
  if (subscribed)
    return (
      <>
        <Button size="small" variant="contained" onClick={() => onOpen('download')}>
          Скачать
        </Button>
        <Button size="small" variant="contained" color="success" onClick={() => onOpen('edit')}>
          Подписан
        </Button>
      </>
    );
  return (
    // No button stays selected: each one opens the form and the banner keeps its look.
    <ToggleButtonGroup
      size="small"
      exclusive
      value={null}
      onChange={(_, mode: FormMode | null) => mode && onOpen(mode)}
      sx={{ '& .MuiToggleButton-root': { color: 'primary.contrastText', bgcolor: 'primary.main' } }}
    >
      <ToggleButton value="download">Скачать</ToggleButton>
      <ToggleButton value="subscribe">Подписаться</ToggleButton>
    </ToggleButtonGroup>
  );
}

/** The video: "Download", then the purple "In the queue", then the green "Downloaded" with "Download again". */
function VideoButtons({
  state,
  onOpen,
  onShow,
}: {
  state: BannerState | null;
  onOpen: () => void;
  onShow: () => void;
}) {
  if (state?.downloaded)
    return (
      <>
        <Button
          size="small"
          variant="contained"
          color="success"
          title={state.downloaded}
          onClick={onShow}
          sx={{ minWidth: 0, justifyContent: 'flex-start', textTransform: 'none' }}
        >
          <Typography variant="button" noWrap sx={{ textTransform: 'none' }}>
            Скачано: {downloadedLabel(state.downloaded)}
          </Typography>
        </Button>
        <Button size="small" variant="contained" onClick={onOpen} sx={{ flexShrink: 0 }}>
          Скачать ещё раз
        </Button>
      </>
    );
  if (state?.queued)
    return (
      // Not a button: nothing to press while the video waits.
      <Typography
        variant="button"
        noWrap
        title={state.queued}
        sx={{ px: 1.5, py: 0.5, borderRadius: 1, color: 'common.white', bgcolor: purple[600], textTransform: 'none' }}
      >
        В очереди: {queuedLabel(state.queued)}
      </Typography>
    );
  return (
    <Button size="small" variant="contained" onClick={onOpen}>
      Скачать
    </Button>
  );
}

function post(message: DownloadFrameMessage) {
  parent.postMessage(message, '*');
}
