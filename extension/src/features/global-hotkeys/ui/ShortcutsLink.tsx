import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { openNextTab } from '@/shared/tab-opening';
import { AsyncButton } from '@/shared/ui';
import { COMMAND_DOWNLOAD_FORM, COMMAND_SAVE_CLOSE } from '../model/commands';
import { useCommandKeys } from '../model/use-command-keys';

/** The keys of the global commands as they are now, and "Изменить горячие клавиши" (docs/extension/hotkeys.md, section 1). */
export function ShortcutsLink() {
  const keys = useCommandKeys();
  return (
    <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
      <Typography variant="body2">
        Сохранить и закрыть текущее окно: {keys[COMMAND_SAVE_CLOSE] ?? 'не назначено'}
      </Typography>
      <Typography variant="body2">
        Форма «Скачать» для текущей страницы: {keys[COMMAND_DOWNLOAD_FORM] ?? 'не назначено'}
      </Typography>
      {/* Only `tabs.create` can open this browser page. */}
      <AsyncButton onClick={() => openNextTab({ url: 'chrome://extensions/shortcuts' })}>
        Изменить горячие клавиши
      </AsyncButton>
    </Stack>
  );
}
