import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import { muteAttention, useAttention } from '@/entities/queue';
import { muteServerCase, SERVER_CASE_TEXT, useServerCases } from '@/shared/api';
import { AsyncButton } from '@/shared/ui';
import { useBackupWarning } from '../model/use-backup-warning';

/** Extension page section by the queue of the case. */
export const QUEUE_SECTIONS: Record<string, string> = { download: 'downloads', recompress: 'recompress' };

/**
 * The "Needs your decision" banner (docs/extension/queues.md, section 4): cases the queue waits on
 * the user for, a link to the queue and "Mute", and the same for a fallen server — Tidy Reel or the
 * sync server stopped answering during the run (docs/extension/technologies.md, section 2.6.1). The
 * sound of the queue cases is a Windows notification from the local service; a fallen server cannot
 * tell about itself, so the extension rings and mutes those cases itself.
 */
export function AttentionBanner({ onOpen, dense = false }: { onOpen: (section: string) => void; dense?: boolean }) {
  // The cases come over the WebSocket into session storage; "Mute" changes them there too.
  const cases = useAttention()?.cases ?? [];
  const servers = useServerCases();
  const backup = useBackupWarning();
  if (!backup && !cases.length && !servers.length) return null;
  const loud = cases.some((c) => !c.muted) || servers.some((c) => !c.muted);

  return (
    <Alert
      severity="warning"
      sx={dense ? { py: 0 } : undefined}
      action={
        loud && (
          <AsyncButton
            color="inherit"
            size="small"
            onClick={muteCases(
              cases.some((c) => !c.muted),
              servers,
            )}
          >
            Заглушить
          </AsyncButton>
        )
      }
    >
      <strong>Нужно ваше решение</strong>
      <Stack spacing={0.25}>
        {backup && (
          <span>
            {backup.text}{' '}
            <AsyncButton size="small" disabled={backup.busy} onClick={backup.retry}>
              Повторить сейчас
            </AsyncButton>
          </span>
        )}
        {cases.map((c) => (
          <span key={`${c.queue}:${c.reason}:${c.since}`}>
            {c.text}{' '}
            <Button
              size="small"
              sx={{ p: 0, minWidth: 0, verticalAlign: 'baseline' }}
              onClick={() => onOpen(QUEUE_SECTIONS[c.queue] ?? 'downloads')}
            >
              Открыть очередь
            </Button>
          </span>
        ))}
        {servers.map((c) => (
          // A fallen server has no queue to open; its case is muted here, not through the service.
          <span key={c.server}>
            {SERVER_CASE_TEXT[c.server]}{' '}
            {!c.muted && (
              <AsyncButton
                size="small"
                sx={{ p: 0, minWidth: 0, verticalAlign: 'baseline' }}
                onClick={() => muteServerCase(c.server)}
              >
                Заглушить
              </AsyncButton>
            )}
          </span>
        ))}
      </Stack>
    </Alert>
  );
}

/** The common "Mute" mutes the queue cases through the service and the server cases where they are kept. */
function muteCases(queues: boolean, servers: { server: 'local' | 'sync'; muted: boolean }[]): () => void {
  return () => {
    return Promise.all([
      queues && muteAttention(),
      ...servers.filter((c) => !c.muted).map((c) => muteServerCase(c.server)),
    ]);
  };
}
