import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useEffect, useState } from 'react';
import {
  type Check,
  isSupportedDownloadPage,
  type KnownDownload,
  pageKind,
  readPageCheck,
  requestPageCheck,
  watchPageCheck,
} from '@/entities/download';
import {
  downloadSiteMatches,
  PageMatchLinks,
  PageVideoStatus,
  requestVisiblePageStatus,
  usePageMatches,
  watchVisiblePageStatus,
} from '@/features/download-banner';
import type { Browser } from '@/shared/browser';
import { getSettings } from '@/shared/config';
import { errorText } from '@/shared/lib';
import { AsyncButton } from '@/shared/ui';

export function PopupTabAnalysis({
  tabs,
  saveTabs,
  online,
  onOpen,
  onActiveSupport,
}: {
  tabs: readonly Browser.tabs.Tab[];
  saveTabs: readonly Browser.tabs.Tab[];
  online: boolean;
  onOpen: (url: string, id: number) => void;
  onActiveSupport: (kind: 'video' | 'channel' | null) => void;
}) {
  const find = usePageMatches();
  const ids = new Set(saveTabs.flatMap((tab) => (tab.id === undefined ? [] : [tab.id])));
  if (!tabs.length) return null;
  return (
    <Stack divider={<Divider flexItem />} spacing={1} sx={{ px: 2, py: 1, overflowY: 'auto', minHeight: 0 }}>
      {tabs.map(
        (tab) =>
          tab.id !== undefined &&
          tab.url && (
            <TabAnalysis
              key={`${tab.id}:${tab.url}`}
              id={tab.id}
              url={tab.url}
              title={tabs.length > 1 ? tab.title || tab.url : undefined}
              online={online}
              onOpen={onOpen}
              onSupport={tab.active ? onActiveSupport : undefined}
              find={find}
              selection={ids}
            />
          ),
      )}
    </Stack>
  );
}

function TabAnalysis({
  id,
  url,
  title,
  online,
  find,
  selection,
  onOpen,
  onSupport,
}: {
  id: number;
  url: string;
  title: string | undefined;
  online: boolean;
  find: ReturnType<typeof usePageMatches>;
  selection: ReadonlySet<number>;
  onOpen: (url: string, id: number) => void;
  onSupport?: ((kind: 'video' | 'channel' | null) => void) | undefined;
}) {
  const [check, setCheck] = useState<Check | null>(null);
  const [status, setStatus] = useState<KnownDownload | null>(null);
  const [statusError, setStatusError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [queued, setQueued] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [supported, setSupported] = useState(false);
  const isHttp = /^https?:/i.test(url);

  useEffect(() => {
    if (!online || !isHttp) return;
    let active = true;
    setBusy(true);
    setQueued(false);
    const unwatch = watchPageCheck(id, url, (entry) => setQueued(entry?.queued === true));
    void (async () => {
      const { downloadBannerSites } = await getSettings();
      const kind = downloadSiteMatches(url, downloadBannerSites)
        ? (pageKind(url) ?? 'video')
        : await isSupportedDownloadPage(url);
      if (!active) return;
      onSupport?.(kind);
      if (kind !== 'video') return;
      setSupported(true);
      const previous = await readPageCheck(id, url);
      if (active) setQueued(previous?.queued === true);
      if (attempt === 0 && previous?.error) setError(previous.error);
      const data = await requestPageCheck(id, url, true);
      if (active) {
        setCheck(data);
        setError('');
      }
    })()
      .catch((e: unknown) => {
        if (active) setError(errorText(e));
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
      unwatch();
    };
  }, [id, url, online, isHttp, attempt, onSupport]);

  useEffect(() => {
    if (!online || !supported) return;
    return watchVisiblePageStatus(url, 'video', (state) => {
      setStatus(state.status ?? null);
      setStatusError(state.error ?? '');
    });
  }, [url, online, supported]);

  const channelUrl = check?.video.channel_url;
  return (
    <Box>
      {title && (
        <Typography variant="subtitle2" sx={{ overflowWrap: 'anywhere' }}>
          {title}
        </Typography>
      )}
      <PageMatchLinks matches={find?.(url, id, selection) ?? []} onError={setError} />
      {online && supported && (status || (!busy && !error && !statusError)) && (
        <PageVideoStatus url={url} status={status} check={check} onOpen={() => onOpen(url, id)} onError={setError} />
      )}
      {channelUrl && <PageMatchLinks matches={find?.(channelUrl, id, selection) ?? []} onError={setError} />}
      {(error || statusError) && (
        <Alert
          severity="error"
          action={
            !busy &&
            online &&
            isHttp && (
              <AsyncButton
                size="small"
                color="inherit"
                onClick={() => {
                  if (error) setAttempt((value) => value + 1);
                  if (statusError)
                    return requestVisiblePageStatus(url).catch((failure: unknown) =>
                      setStatusError(errorText(failure)),
                    );
                  return;
                }}
              >
                Повторить
              </AsyncButton>
            )
          }
        >
          {error || statusError}
        </Alert>
      )}
      {online && busy && (
        <>
          <Typography variant="caption">{queued ? 'В очереди' : 'Проверяем страницу'}</Typography>
          <LinearProgress aria-label={queued ? 'В очереди' : 'Проверяем страницу'} />
        </>
      )}
    </Box>
  );
}
