import CloseIcon from '@mui/icons-material/Close';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import Button from '@mui/material/Button';

import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { useEffect, useRef, useState } from 'react';
import { type Check, type FormMode, readPageCheck } from '@/entities/download';
import {
  formatInterest,
  type KnownWatch,
  likeChannel,
  likeVideo,
  openedText,
  playFile,
  profileText,
  SympathyControl,
  vlcText,
} from '@/entities/watch';
import {
  type BannerState,
  type DownloadFrameMessage,
  PageMatchLinks,
  PageVideoStatus,
  readBannerState,
  refreshBannerState,
  requestDownloadForm,
  usePageMatches,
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
  const [check, setCheck] = useState<Check | null>(null);
  const tabId = Number(params.get('tabId'));
  const findMatches = usePageMatches();
  const channelUrl = check?.video.channel_url;
  useEffect(() => {
    if (!tabId || channel) return;
    const update = () =>
      void readPageCheck(tabId, url)
        .then((entry) => {
          if (entry?.data && 'video' in entry.data) setCheck(entry.data);
        })
        .catch(console.error);
    browser.storage.onChanged.addListener(update);
    update();
    return () => browser.storage.onChanged.removeListener(update);
  }, [tabId, url, channel]);
  useEffect(() => {
    void readBannerState(url).then((stored) => setState((current) => current ?? stored));
    return watchBannerState(url, setState);
  }, [url]);

  /** The form opens in the popup; if the browser cannot open it from here, the banner points to the key. */
  async function openForm(mode: FormMode) {
    setHint((await requestDownloadForm(url, mode)) ? '' : 'Не открылось: нажмите Alt+Shift+D');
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
            <PageVideoStatus
              url={url}
              status={state?.status ?? null}
              check={check}
              onOpen={() => void openForm('download')}
              onError={setHint}
            />
          )}
        </Stack>
        <IconButton size="small" aria-label="Закрыть" onClick={() => post({ tabsurd: 'download-banner-close' })}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Stack>
      <PageMatchLinks matches={findMatches?.(url, tabId) ?? []} onError={setHint} />
      {channelUrl && <PageMatchLinks matches={findMatches?.(channelUrl, tabId) ?? []} onError={setHint} />}
      {!channel && state?.watch && (
        <WatchInfo
          watch={state.watch}
          fileId={state.fileId}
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
  fileId,
  onError,
  onChanged,
}: {
  watch: KnownWatch;
  fileId: number | null;
  onError: (text: string) => void;
  onChanged: () => void;
}) {
  const profile = profileText(watch.profile);
  const facts = [
    openedText(watch.opens, watch.played_seconds),
    watch.interest === null ? null : `интерес ${formatInterest(watch.interest)}`,
    profile,
    fileId !== null ? vlcText(watch.vlc_opens, watch.vlc_played_seconds) : null,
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
        {fileId !== null && (
          <Button size="small" startIcon={<PlayArrowIcon />} onClick={() => run(() => playFile(fileId))}>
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

function post(message: DownloadFrameMessage) {
  parent.postMessage(message, '*');
}
