import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import Button from '@mui/material/Button';
import ButtonGroup from '@mui/material/ButtonGroup';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import { type FormMode, showChannelFolder } from '@/entities/download';
import { displayPath, errorText } from '@/shared/lib';

/** Keep the channel actions grouped and show linked folders beside them (site_page.md, section 3). */
export function ChannelButtons({
  url,
  subscribed,
  hasAll,
  folders,
  onOpen,
  onError,
}: {
  url: string;
  subscribed: boolean;
  hasAll: boolean;
  folders: readonly string[];
  onOpen: (mode: FormMode) => void;
  onError: (message: string) => void;
}) {
  const hasDownloaded = subscribed || hasAll;
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <ButtonGroup
        size="small"
        variant="contained"
        aria-label="Действия с каналом"
        sx={{
          '& .MuiButtonGroup-grouped': { padding: '8px', textTransform: 'uppercase' },
          '& .MuiButtonGroup-firstButton': { borderColor: 'rgba(255,255,255,0.5)' },
        }}
      >
        <Button color={hasDownloaded ? 'success' : 'primary'} onClick={() => onOpen('download')}>
          {hasDownloaded ? 'Скачать ещё' : 'Скачать'}
        </Button>
        <Button color={subscribed ? 'success' : 'primary'} onClick={() => onOpen(subscribed ? 'edit' : 'subscribe')}>
          {subscribed ? 'Подписан' : 'Подписаться'}
        </Button>
      </ButtonGroup>
      {folders.map((folder) => (
        <IconButton
          key={folder}
          aria-label="Показать в папке"
          title={displayPath(folder)}
          size="small"
          onClick={() => void showChannelFolder(url, folder).catch((error: unknown) => onError(errorText(error)))}
        >
          <FolderOpenIcon fontSize="small" />
        </IconButton>
      ))}
    </Stack>
  );
}
