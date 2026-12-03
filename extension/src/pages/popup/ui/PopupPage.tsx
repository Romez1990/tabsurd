import BookmarksOutlinedIcon from '@mui/icons-material/BookmarksOutlined';
import CompressIcon from '@mui/icons-material/Compress';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import DownloadIcon from '@mui/icons-material/Download';
import DownloadingIcon from '@mui/icons-material/Downloading';
import HistoryIcon from '@mui/icons-material/History';
import SearchIcon from '@mui/icons-material/Search';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import ViewQuiltOutlinedIcon from '@mui/icons-material/ViewQuiltOutlined';
import Badge from '@mui/material/Badge';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useEffect, useState } from 'react';
import { useAttention } from '@/entities/queue';

import { type PendingForm, takePendingForm } from '@/features/download-banner';
import { COMMAND_DOWNLOAD_FORM, useCommandKeys } from '@/features/global-hotkeys';
import { PopupSaveForm } from '@/features/save-close';

import { useServerStatus } from '@/shared/api';
import { browser } from '@/shared/browser';
import { useSettings } from '@/shared/config';
import { hotkeyTitle } from '@/shared/lib';
import { DownloadForm } from '@/widgets/download-form';
import { PopupTabAnalysis } from './PopupTabAnalysis';

export function PopupPage() {
  const [tabUrl, setTabUrl] = useState('');
  const [tabId, setTabId] = useState<number>();
  const [support, setSupport] = useState<'video' | 'channel' | null>();
  const [isTabLoaded, setTabLoaded] = useState(false);
  /** The form that is open (the address and the mode); null — the list of buttons. */
  const [form, setForm] = useState<PendingForm | null>(null);
  // "Download" works for any page, including sites outside the banner patterns (docs/extension/pages/site_page.md, section 3).
  const connected = Boolean(useSettings()?.localServiceKey);
  // While Tidy Reel does not answer, "Download" is disabled with a hint (docs/extension/technologies.md, section 2.6.1).
  const localOnline = useServerStatus('local') === 'online';
  // Hints show the key as the user set it; a command without a key shows none (docs/extension/hotkeys.md, section 3).
  const commandKeys = useCommandKeys();
  const downloadKey = commandKeys[COMMAND_DOWNLOAD_FORM];
  const downloadTitle = 'Скачать видео или канал этой страницы';
  // Each queue has its own count of videos waiting for a decision (docs/extension/pages/popup.md).
  // From the background script's connection, at once and without asking the service.
  const attention = useAttention();
  const decisions = {
    downloads: attention?.downloads.decisions ?? 0,
    recompress: attention?.recompress.decisions ?? 0,
  };
  // The form opens at once from the banner or the key (docs/extension/pages/downloads.md, section 0).
  useEffect(() => {
    void takePendingForm().then(setForm);
  }, []);
  useEffect(() => {
    void browser.tabs
      .query({ active: true, currentWindow: true })
      .then(([tab]) => {
        setTabUrl(tab?.url ?? '');
        setTabId(tab?.id);
        setTabLoaded(true);
      })
      .catch((error: unknown) => {
        console.error(error);
        setTabLoaded(true);
      });
  }, []);

  if (form !== null && !isTabLoaded) return <Box sx={{ width: 600 }} />;

  if (form !== null) {
    return (
      <Box sx={{ width: 600, height: 580, display: 'flex', flexDirection: 'column' }}>
        <DownloadForm
          url={form.url}
          mode={form.mode}
          initialKind={form.kind}
          {...(tabId !== undefined && tabUrl === form.url ? { tabId } : {})}
          onDone={() => window.close()}
          onClose={() => window.close()}
        />
      </Box>
    );
  }

  return (
    <Box sx={{ width: 600, maxHeight: 580, display: 'flex', flexDirection: 'column' }}>
      <Stack direction="row" sx={{ alignItems: 'center', px: 2, py: 1, borderBottom: 1, borderColor: 'divider' }}>
        <Typography variant="h6" sx={{ fontWeight: 700, flex: 1 }}>
          Tabsurd
        </Typography>
        {connected && /^https?:/i.test(tabUrl) && (!localOnline || support === null || support === 'channel') && (
          <Tooltip
            title={
              localOnline
                ? downloadKey
                  ? hotkeyTitle(downloadTitle, downloadKey)
                  : downloadTitle
                : 'Tidy Reel не отвечает'
            }
          >
            <span>
              <IconButton
                disabled={!localOnline}
                onClick={() => setForm({ url: tabUrl, mode: 'download', kind: support ?? undefined })}
              >
                <DownloadIcon />
              </IconButton>
            </span>
          </Tooltip>
        )}
        <Tooltip title="Поиск">
          <IconButton onClick={() => openSection('search')}>
            <SearchIcon />
          </IconButton>
        </Tooltip>
        {connected && (
          <Tooltip title={decisions.downloads ? `Очередь скачивания (${decisions.downloads})` : 'Очередь скачивания'}>
            <IconButton onClick={() => openSection('downloads')}>
              <Badge badgeContent={decisions.downloads} color="warning">
                <DownloadingIcon />
              </Badge>
            </IconButton>
          </Tooltip>
        )}
        {connected && (
          <Tooltip title={decisions.recompress ? `Очередь сжатия (${decisions.recompress})` : 'Очередь сжатия'}>
            <IconButton onClick={() => openSection('recompress')}>
              <Badge badgeContent={decisions.recompress} color="warning">
                <CompressIcon />
              </Badge>
            </IconButton>
          </Tooltip>
        )}
        <Tooltip title="Сохранённые">
          <IconButton onClick={() => openSection('saved')}>
            <BookmarksOutlinedIcon />
          </IconButton>
        </Tooltip>
        <Tooltip title="Окна">
          <IconButton onClick={() => openSection('windows')}>
            <ViewQuiltOutlinedIcon />
          </IconButton>
        </Tooltip>
        <Tooltip title="Восстановление">
          <IconButton onClick={() => openSection('recovery')}>
            <HistoryIcon />
          </IconButton>
        </Tooltip>
        <Tooltip title="Корзина">
          <IconButton onClick={() => openSection('trash')}>
            <DeleteOutlineIcon />
          </IconButton>
        </Tooltip>
        <Tooltip title="Настройки">
          <IconButton onClick={() => openSection('settings')}>
            <SettingsOutlinedIcon />
          </IconButton>
        </Tooltip>
      </Stack>
      <PopupSaveForm
        onDone={() => window.close()}
        renderAnalysis={(tabs, saveTabs) => (
          <PopupTabAnalysis
            tabs={tabs}
            saveTabs={saveTabs}
            online={connected && localOnline}
            onActiveSupport={setSupport}
            onOpen={(url) => setForm({ url, mode: 'download', kind: 'video' })}
          />
        )}
      />
    </Box>
  );
}

function openSection(section: string) {
  void browser.tabs.create({ url: `${browser.runtime.getURL('/app.html')}#${section}` });
}
