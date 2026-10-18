import CloseIcon from '@mui/icons-material/Close';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useEffect, useRef, useState } from 'react';
import { type DownloadFrameMessage, requestDownloadForm, watchQueuedNote } from '@/features/download-banner';
import { AttentionBanner } from '@/features/queue-attention';
import { browser } from '@/shared/browser';
import { displayPath } from '@/shared/lib';

/** The "Download" banner in an iframe on a site (docs/extension/pages/site_page.md, section 3); address and kind come in `?url=&kind=&downloaded=`. */
export function DownloadBannerPage() {
  const params = new URLSearchParams(location.search);
  const url = params.get('url') ?? '';
  const channel = params.get('kind') === 'channel';
  const downloaded = params.get('downloaded') ?? '';
  const box = useRef<HTMLDivElement>(null);
  const [queued, setQueued] = useState('');
  const [hint, setHint] = useState('');
  useEffect(() => watchQueuedNote(url, setQueued), [url]);

  /** The form opens in the popup; if the browser cannot open it from here, the banner points to the key. */
  async function openForm() {
    setQueued('');
    setHint((await requestDownloadForm(url)) ? '' : 'Не открылось: нажмите Alt+Shift+D');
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
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Typography variant="body2" noWrap title={displayPath(downloaded)} sx={{ flex: 1, minWidth: 0 }}>
          {hint || queued || (downloaded ? `Скачано: ${displayPath(downloaded)}` : channel ? 'Канал' : 'Видео')}
        </Typography>
        <Button size="small" variant={downloaded ? 'text' : 'contained'} onClick={() => void openForm()}>
          {channel ? 'Скачать канал' : downloaded ? 'Скачать ещё раз' : 'Скачать'}
        </Button>
        <IconButton size="small" aria-label="Закрыть" onClick={() => post({ tabsurd: 'download-banner-close' })}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Stack>
    </Paper>
  );
}

function post(message: DownloadFrameMessage) {
  parent.postMessage(message, '*');
}
