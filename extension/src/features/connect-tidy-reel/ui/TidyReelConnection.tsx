import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useEffect, useState } from 'react';
import { type PrimeTimeStatus, usePrimeTimeStatus, useServerStatus } from '@/shared/api';
import { useSettings } from '@/shared/config';
import { AsyncButton } from '@/shared/ui';
import { type ConnectionStatus, checkConnection, connectTidyReel, disconnectTidyReel } from '../model/connection';

type Message = { severity: 'success' | 'info' | 'warning' | 'error'; text: string };

/** The state of Prime Time told by Tidy Reel (docs/extension/pages/settings.md, section 1). */
const PRIME_TIME_TEXTS: Record<PrimeTimeStatus, string> = {
  online: 'Prime Time работает',
  vlc_unreachable: 'Prime Time: VLC запущен, но не отвечает — проверьте веб-интерфейс VLC',
  offline: 'Prime Time не запущен',
  lost: 'Prime Time перестал работать',
};

const MENU_HINT = 'Отключить его можно в его настройках или командой «Отключить профиль Tabsurd» в меню Tidy Reel.';

/**
 * The "Tidy Reel" block for "First run" and settings (docs/extension/pages/settings.md, section 1).
 * The state of the service shows itself live (docs/extension/technologies.md, section 2.6.1): it
 * changes when the service falls or revives, without reopening the block.
 * `disabled`: connecting is not possible yet (on "First run" the profile name is empty).
 */
export function TidyReelConnection({ disabled = false }: { disabled?: boolean }) {
  const settings = useSettings();
  const live = useServerStatus('local');
  const primeTime = usePrimeTimeStatus();
  const [port, setPort] = useState('');
  const [status, setStatus] = useState<ConnectionStatus>();
  const [message, setMessage] = useState<Message>();
  const [busy, setBusy] = useState(false);
  const key = settings?.localServiceKey;

  useEffect(() => {
    if (settings && !port) setPort(String(settings.localServicePort));
  }, [settings, port]);

  // The connection is checked when the block opens and after every connect or disconnect.
  useEffect(() => {
    if (key === undefined) return;
    let alive = true;
    // "Disconnected in Tidy Reel" stays until connected again: after it the key is empty and the check would say "none".
    void checkConnection().then(
      (s) => alive && setStatus((prev) => (prev?.state === 'revoked' && s.state === 'none' ? prev : s)),
    );
    return () => {
      alive = false;
    };
  }, [key]);

  // The service forgot the profile or came back while the block was open: check again, the live state knows it first.
  useEffect(() => {
    if (live === undefined || status === undefined) return;
    if (live === 'revoked' || (live === 'online' && status.state === 'unreachable'))
      void checkConnection().then(setStatus);
  }, [live, status]);

  if (!settings || !status) return null;
  const portNumber = Number(port);
  const portValid = Number.isInteger(portNumber) && portNumber >= 1 && portNumber <= 65535;
  const down = live === 'offline' || live === 'lost' || (live === undefined && status.state === 'unreachable');
  const connected = status.state === 'connected' || status.state === 'unreachable';

  const connect = async () => {
    setBusy(true);
    setMessage(undefined);
    const result = await connectTidyReel(portNumber).finally(() => setBusy(false));
    if (result.ok) return;
    if (result.reason === 'taken') {
      setMessage({ severity: 'warning', text: `В Tidy Reel уже подключён профиль «${result.name}». ${MENU_HINT}` });
    } else if (result.reason === 'unreachable') {
      setMessage({
        severity: 'error',
        text: `Tidy Reel не отвечает на порту ${portNumber}: запущен ли локальный сервис?`,
      });
    } else {
      setMessage({ severity: 'error', text: `Не удалось подключиться: ${result.message}` });
    }
  };

  const disconnect = async () => {
    setBusy(true);
    setMessage(undefined);
    const forgotten = await disconnectTidyReel().finally(() => setBusy(false));
    if (!forgotten) {
      setMessage({
        severity: 'warning',
        text: 'Tidy Reel не ответил: подключение забыто только здесь. В Tidy Reel отключите профиль командой «Отключить профиль Tabsurd» в меню.',
      });
    }
  };

  return (
    <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
      {status.state === 'connected' && (
        <Stack spacing={0.5}>
          <Typography>
            Подключён как «{status.name}» с {sinceText(status.since)}
          </Typography>
          {live === 'online' && <Typography color="text.secondary">Подключён, Tidy Reel работает</Typography>}
          {live === 'online' && primeTime && (
            <Typography color={primeTime === 'online' ? 'text.secondary' : 'error'}>
              {PRIME_TIME_TEXTS[primeTime]}
            </Typography>
          )}
        </Stack>
      )}
      {down && (
        <Alert severity="warning">
          Профиль подключён, но Tidy Reel не отвечает на порту {settings.localServicePort}: запущен ли локальный сервис?
        </Alert>
      )}
      {live === 'revoked' && <Alert severity="info">Отключён в Tidy Reel. Можно подключиться снова.</Alert>}
      {status.state === 'revoked' && live === undefined && (
        <Alert severity="info">Отключён в Tidy Reel. Можно подключиться снова.</Alert>
      )}
      {message && <Alert severity={message.severity}>{message.text}</Alert>}
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <TextField
          label="Порт"
          value={port}
          onChange={(e) => setPort(e.target.value.replace(/\D/g, ''))}
          error={!portValid}
          disabled={connected}
          size="small"
          sx={{ width: 120 }}
        />
        {connected ? (
          <AsyncButton variant="outlined" color="warning" disabled={busy} onClick={() => disconnect()}>
            Отключиться от Tidy Reel
          </AsyncButton>
        ) : (
          <AsyncButton variant="contained" disabled={disabled || busy || !portValid} onClick={() => connect()}>
            Подключить
          </AsyncButton>
        )}
      </Stack>
    </Stack>
  );
}

function sinceText(since: string): string {
  return new Date(since).toLocaleDateString('ru-RU');
}
