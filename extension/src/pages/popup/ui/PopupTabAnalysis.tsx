import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useEffect, useState } from 'react';
import {
  type Check,
  isSupportedDownloadPage,
  type KnownDownload,
  knownDownload,
  pageKind,
  readPageCheck,
  requestPageCheck,
} from '@/entities/download';
import {
  downloadSiteMatches,
  PageMatchLinks,
  PageVideoStatus,
  usePageMatches,
  watchPageQueueChanges,
} from '@/features/download-banner';
import type { Browser } from '@/shared/browser';
import { getSettings } from '@/shared/config';
import { errorText } from '@/shared/lib';

export function PopupTabAnalysis({
  tabs,
  saveTabs,
  online,
}: {
  tabs: readonly Browser.tabs.Tab[];
  saveTabs: readonly Browser.tabs.Tab[];
  online: boolean;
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
              title={tab.title || tab.url}
              online={online}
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
}: {
  id: number;
  url: string;
  title: string;
  online: boolean;
  find: ReturnType<typeof usePageMatches>;
  selection: ReadonlySet<number>;
}) {
  const [check, setCheck] = useState<Check | null>(null);
  const [status, setStatus] = useState<KnownDownload | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [supported, setSupported] = useState(false);
  const isHttp = /^https?:/i.test(url) && pageKind(url) !== 'channel';

  useEffect(() => {
    if (!online || !isHttp) return;
    let active = true;
    setBusy(true);
    void (async () => {
      const previous = await readPageCheck(id, url);
      if (!previous) {
        const { downloadBannerSites } = await getSettings();
        if (!downloadSiteMatches(url, downloadBannerSites) && !(await isSupportedDownloadPage(url))) return;
      }
      if (!active) return;
      setSupported(true);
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
    };
  }, [id, url, online, isHttp, attempt]);

  useEffect(() => {
    if (!online || !supported) return;
    let active = true;
    let pending = false;
    const refresh = () => {
      if (pending) return;
      pending = true;
      void knownDownload(url)
        .then((value) => {
          if (active) setStatus(value);
        })
        .catch(console.error)
        .finally(() => {
          pending = false;
        });
    };
    refresh();
    const unwatch = watchPageQueueChanges(refresh);
    return () => {
      active = false;
      unwatch();
    };
  }, [url, online, supported]);

  const channelUrl = check?.video.channel_url;
  return (
    <Box>
      <Typography variant="subtitle2" sx={{ overflowWrap: 'anywhere' }}>
        {title}
      </Typography>
      <PageMatchLinks matches={find?.(url, id, selection) ?? []} onError={setError} />
      {online && isHttp && <PageVideoStatus url={url} status={status} check={check} onError={setError} />}
      {channelUrl && <PageMatchLinks matches={find?.(channelUrl, id, selection) ?? []} onError={setError} />}
      {error && (
        <Alert
          severity="error"
          action={
            !busy &&
            online &&
            isHttp && (
              <Button size="small" color="inherit" onClick={() => setAttempt((value) => value + 1)}>
                Повторить
              </Button>
            )
          }
        >
          {error}
        </Alert>
      )}
      {busy && <LinearProgress aria-label="Проверяем страницу" />}
    </Box>
  );
}
