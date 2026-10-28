import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { type ReactNode, useEffect, useState } from 'react';
import { getQueueSettings, type QueueSettings, saveQueueSettings } from '@/entities/queue';
import { useWindows } from '@/entities/window';
import { BackgroundCheck } from '@/features/background-check';
import { TidyReelConnection } from '@/features/connect-tidy-reel';
import { ShortcutsLink } from '@/features/global-hotkeys';
import { RecompressPresets } from '@/features/recompress-presets';
import { captureWindows } from '@/features/track-windows';
import { useServerStatus } from '@/shared/api';
import { type Settings, type SiteSetting, updateSettings, useSettings } from '@/shared/config';
import { formatBytes, getDbUsageBytes } from '@/shared/db';
import { errorText } from '@/shared/lib';
import { KeepLockButton, useSavingGuard } from '@/shared/ui';

/** Settings (docs/extension/specification.md, section 1.2): auto-close, "Do not close", profile, Tidy Reel, sync server. */
export function SettingsPage() {
  const settings = useSettings();
  const guard = useSavingGuard();
  if (!settings) return null;

  return (
    <Stack spacing={2} sx={{ maxWidth: 760 }}>
      {guard.indicator}
      <Section
        title="Автозакрытие"
        hint="Окно или группа закрываются, если на их вкладки не переходили столько дней работы Chrome. Перед закрытием они сохраняются в «Сохранённые». 0 — не закрывать."
      >
        <TextField
          key={settings.autoCloseDays}
          type="number"
          label="Дней работы Chrome"
          defaultValue={settings.autoCloseDays}
          onBlur={(e) => {
            const days = Math.max(0, Math.round(Number(e.target.value) || 0));
            void guard.track('autoCloseDays', () => updateSettings({ autoCloseDays: days }));
          }}
          slotProps={{ htmlInput: { min: 0 } }}
          sx={{ width: 220 }}
        />
      </Section>

      <Section
        title="Не закрывать"
        hint="Отмеченные окна не закрываются автоматически. Закреплённые вкладки не закрываются никогда."
      >
        <KeepWindows settings={settings} guard={guard} />
      </Section>

      <Section
        title="Проверка сохранённых"
        hint="Проверяет все сохранённые вкладки: открываются ли страницы, заголовки, значки. Идёт в фоне, пока не закончится или её не остановят, и продолжается после перезапуска Chrome. Проверенное меньше 30 дней назад пропускается."
      >
        <BackgroundCheck />
      </Section>

      <Section title="Профиль" hint="Название профиля Chrome на этом компьютере. Хранится только здесь.">
        <TextField
          key={settings.profileName}
          label="Название профиля"
          placeholder="Основной"
          defaultValue={settings.profileName}
          onBlur={(e) => void guard.track('profileName', () => updateSettings({ profileName: e.target.value.trim() }))}
          error={!settings.profileName}
          helperText={settings.profileName ? undefined : 'Заполните название: его видно в Tidy Reel'}
          sx={{ width: 320 }}
        />
      </Section>

      <Section
        title="Tidy Reel"
        hint="Локальный сервис Tidy Reel на этом компьютере: время просмотра, оценки, скачивание. Подключён может быть только один профиль Chrome."
      >
        <TidyReelConnection />
      </Section>

      {settings.localServiceKey && (
        <Section
          title="Сжатие видео"
          hint="Пресеты сжатия в AV1 после скачивания. «По умолчанию» действует на все сайты, пресет сайта задаёт только то, что отличается."
        >
          <RecompressPresets />
        </Section>
      )}

      {settings.localServiceKey && (
        <Section title="Очереди" hint="Скачивание и сжатие в Tidy Reel. Настройки хранятся в локальном сервисе.">
          <QueueSettingsForm guard={guard} />
        </Section>
      )}

      {settings.localServiceKey && (
        <Section
          title="Интерес"
          hint="Коэффициенты оценки интереса видео, каналов и групп. Оценки не хранятся: после сохранения следующий список уже построен по новым коэффициентам. Подбирать веса стоит через месяц учёта просмотров."
        >
          <InterestForm guard={guard} />
        </Section>
      )}

      <Section
        title="На сайтах"
        hint="Что расширение встраивает в сайты. Хранится только на этом компьютере: на слабом можно выключить всё."
      >
        <SitesSettings settings={settings} guard={guard} />
      </Section>

      <Section
        title="Горячие клавиши"
        hint="Клавиши браузера работают на любой вкладке. Клавиши страниц расширения подсказывает клавиша «?»."
      >
        <ShortcutsLink />
      </Section>

      <Section
        title="Хранилище"
        hint="Сколько места на этом компьютере занимает база расширения: сохранённые окна, снимки, недавно закрытые вкладки."
      >
        <DbUsage />
      </Section>

      <Section title="Сервер синхронизации" hint="Синхронизация появится на этапе 6.">
        <Stack spacing={1}>
          <TextField
            key={settings.syncServerUrl}
            label="Адрес сервера"
            placeholder="https://…"
            defaultValue={settings.syncServerUrl}
            onBlur={(e) =>
              void guard.track('syncServerUrl', () => updateSettings({ syncServerUrl: e.target.value.trim() }))
            }
            fullWidth
          />
          {settings.syncServerUrl && <SyncServerState />}
        </Stack>
      </Section>
    </Stack>
  );
}

function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="h6">{title}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {hint}
        </Typography>
        {children}
      </CardContent>
    </Card>
  );
}

/**
 * Windows that are not closed: currently open ones with checkboxes, checked ones are remembered by the permanent
 * window id (docs/extension/specification.md, section 3.1). Checked windows that are closed now are listed too.
 */
/** «На сайтах» (docs/extension/pages/settings.md, section 6): what is injected into sites, on this computer. */
function SitesSettings({ settings, guard }: { settings: Settings; guard: ReturnType<typeof useSavingGuard> }) {
  const connected = Boolean(settings.localServiceKey);
  const toggle = (setting: SiteSetting, on: boolean) =>
    void guard.track(setting, () => updateSettings({ [setting]: on }));
  const allOff = !settings.sitesSavedBanner && !settings.sitesDownloadBanner && !settings.sitesWatchTracking;
  return (
    <Stack>
      <FormControlLabel
        control={
          <Checkbox
            checked={settings.sitesSavedBanner}
            onChange={(e) => toggle('sitesSavedBanner', e.target.checked)}
          />
        }
        label="Плашка «Уже сохранено»"
      />
      <FormControlLabel
        control={
          <Checkbox
            checked={settings.sitesDownloadBanner}
            onChange={(e) => toggle('sitesDownloadBanner', e.target.checked)}
          />
        }
        label="Плашка «Скачать»"
      />
      <Typography variant="body2" color="text.secondary" sx={{ ml: 4, mt: -0.5 }}>
        Вместе с ней на сайтах пропадает и «Нужно ваше решение».
      </Typography>
      <FormControlLabel
        control={
          <Checkbox
            checked={settings.sitesWatchTracking}
            disabled={!connected}
            onChange={(e) => toggle('sitesWatchTracking', e.target.checked)}
          />
        }
        label="Учёт просмотров"
      />
      {!connected && (
        <Typography variant="body2" color="text.secondary" sx={{ ml: 4, mt: -0.5 }}>
          Доступен, когда профиль подключён к Tidy Reel.
        </Typography>
      )}
      {allOff && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Всё выключено — расширение ничего не встраивает в сайты.
        </Typography>
      )}
    </Stack>
  );
}

function KeepWindows({ settings, guard }: { settings: Settings; guard: ReturnType<typeof useSavingGuard> }) {
  const { windows, uids, reload } = useWindows();
  // The background script assigns window ids with a delay, so when settings open not every window has one yet: assign the missing ones now.
  useEffect(() => {
    void captureWindows().then(reload);
  }, [reload]);
  const keep = new Set(settings.keepWindowUids);
  const toggle = (uid: string, on: boolean) =>
    void guard.track('keepWindowUids', () =>
      updateSettings({
        keepWindowUids: on ? [...settings.keepWindowUids, uid] : settings.keepWindowUids.filter((u) => u !== uid),
      }),
    );
  const open = windows.flatMap((w) => {
    const uid = uids.get(w.id);
    return uid ? [{ uid, window: w }] : [];
  });
  const openUids = new Set(open.map((o) => o.uid));
  const closed = settings.keepWindowUids.filter((u) => !openUids.has(u));

  return (
    <Stack sx={{ mb: 2 }}>
      {open.map(({ uid, window: w }) => {
        const first = w.tabs[0];
        return (
          <KeepRow key={uid} kept={keep.has(uid)} onToggle={() => toggle(uid, !keep.has(uid))}>
            {settings.windowNames[uid] || first?.title || first?.url || 'Окно'}
            <Typography component="span" variant="body2" color="text.secondary">
              {' '}
              · {w.tabs.length} вкладок{w.focused ? ' · текущее окно' : ''}
            </Typography>
          </KeepRow>
        );
      })}
      {closed.map((uid) => (
        <KeepRow key={uid} kept onToggle={() => toggle(uid, false)}>
          {settings.windowNames[uid] || `Окно ${uid.slice(0, 6)}`}
          <Typography component="span" variant="body2" color="text.secondary">
            {' '}
            · сейчас закрыто
          </Typography>
        </KeepRow>
      ))}
    </Stack>
  );
}

function KeepRow({ kept, onToggle, children }: { kept: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <Stack direction="row" sx={{ alignItems: 'center', minWidth: 0 }}>
      <KeepLockButton kept={kept} onToggle={onToggle} />
      <Typography noWrap sx={{ minWidth: 0 }}>
        {children}
      </Typography>
    </Stack>
  );
}

/** "Notification repeat, minutes" and "Strict order" (docs/extension/pages/settings.md, section 5). */
function QueueSettingsForm({ guard }: { guard: ReturnType<typeof useSavingGuard> }) {
  const [value, setValue] = useState<QueueSettings | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    void getQueueSettings()
      .then(setValue)
      .catch((e: unknown) => setError(errorText(e)));
  }, []);
  // The form of interest saves the same settings: what it changed meanwhile is read again, not overwritten.
  const save = (next: QueueSettings) =>
    void guard
      .track('queueSettings', async () =>
        saveQueueSettings({
          ...(await getQueueSettings()),
          notify_every_minutes: next.notify_every_minutes,
          strict_order: next.strict_order,
        }),
      )
      .then(setValue)
      .catch((e: unknown) => setError(errorText(e)));
  if (!value) return <Typography color={error ? 'error' : 'text.secondary'}>{error || '…'}</Typography>;
  return (
    <Stack spacing={1}>
      <TextField
        key={value.notify_every_minutes}
        type="number"
        label="Повтор уведомлений, минут"
        helperText="Как часто звучит уведомление, пока очереди нужно ваше решение"
        defaultValue={value.notify_every_minutes}
        onBlur={(e) =>
          save({ ...value, notify_every_minutes: Math.min(1440, Math.max(1, Math.round(Number(e.target.value) || 1))) })
        }
        slotProps={{ htmlInput: { min: 1, max: 1440 } }}
        sx={{ width: 320 }}
      />
      <FormControlLabel
        control={<Checkbox checked={value.strict_order} onChange={(_, on) => save({ ...value, strict_order: on })} />}
        label="Строгий порядок: ошибка или нужные куки у видео ставят на паузу всю очередь"
      />
      {error && <Typography color="error">{error}</Typography>}
    </Stack>
  );
}

type Interest = QueueSettings['interest'];

/** The coefficients of interest with their meaning (tidy-reel/docs/Prime Time/watch_stats.md, sections 5.1–5.3). */
const INTEREST_FIELDS: { name: keyof Interest; label: string; hint: string }[] = [
  { name: 'replay', label: 'Пересмотр', hint: 'Баллов за минуту, просмотренную снова после короткой перемотки назад' },
  { name: 'short_seek', label: 'Короткая перемотка назад', hint: 'Баллов за каждую' },
  { name: 'loop', label: 'Зацикливание', hint: 'Баллов за каждый повтор видео по кругу' },
  { name: 'played', label: 'Проигранное время', hint: 'Баллов за минуту, пока рост не замедлился' },
  {
    name: 'slowdown_minutes',
    label: 'Замедление, минут',
    hint: 'Примерно после стольких минут баллы растут медленнее',
  },
  { name: 'share', label: 'Доля просмотра', hint: 'Умножается на долю видео, до которой дошёл просмотр' },
  { name: 'days', label: 'Разные дни', hint: 'Умножается на логарифм числа дней, в которые видео открывали' },
  { name: 'opens', label: 'Открытия', hint: 'Умножается на логарифм числа открытий' },
  { name: 'k', label: 'k', hint: 'Сколько меньшая составляющая добавляет к большей' },
  { name: 'a', label: 'a', hint: 'Вес симпатии к видео' },
  { name: 'b', label: 'b', hint: 'Вес симпатии к каналу' },
];

/**
 * «Интерес» (docs/extension/pages/settings.md, section 7): the coefficients of the interest score. Scores are not
 * stored, so the next list is built by the new ones; nothing is recounted.
 */
function InterestForm({ guard }: { guard: ReturnType<typeof useSavingGuard> }) {
  const [value, setValue] = useState<QueueSettings | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    void getQueueSettings()
      .then(setValue)
      .catch((e: unknown) => setError(errorText(e)));
  }, []);
  const save = (interest: Interest) =>
    void guard
      .track('interest', async () => saveQueueSettings({ ...(await getQueueSettings()), interest }))
      .then(setValue)
      .catch((e: unknown) => setError(errorText(e)));
  if (!value) return <Typography color={error ? 'error' : 'text.secondary'}>{error || '…'}</Typography>;
  const defaults = value.defaults.interest;
  return (
    <Stack spacing={1.5}>
      {INTEREST_FIELDS.map(({ name, label, hint }) => (
        <Stack key={name} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
          <TextField
            key={value.interest[name]}
            type="number"
            size="small"
            label={label}
            helperText={`${hint}. По умолчанию ${defaults[name]}`}
            defaultValue={value.interest[name]}
            onBlur={(e) => {
              const number = Number(e.target.value);
              if (Number.isFinite(number) && number >= 0 && number !== value.interest[name])
                save({ ...value.interest, [name]: number });
            }}
            slotProps={{ htmlInput: { min: 0, step: 0.1 } }}
            sx={{ width: 460 }}
          />
          <Button
            size="small"
            disabled={value.interest[name] === defaults[name]}
            onClick={() => save({ ...value.interest, [name]: defaults[name] })}
            sx={{ mt: 0.5 }}
          >
            Вернуть по умолчанию
          </Button>
        </Stack>
      ))}
      <Box>
        <Button variant="outlined" size="small" onClick={() => save(defaults)}>
          Вернуть всё
        </Button>
      </Box>
      {error && <Typography color="error">{error}</Typography>}
    </Stack>
  );
}

function DbUsage() {
  const [bytes, setBytes] = useState<number | undefined>();
  useEffect(() => {
    void getDbUsageBytes().then(setBytes);
  }, []);
  return <Typography>{bytes === undefined ? '…' : `≈ ${formatBytes(bytes)}`}</Typography>;
}

const SYNC_STATE_TEXT: Record<string, string> = {
  online: 'Сервер отвечает',
  offline: 'Сервер синхронизации не отвечает',
  lost: 'Сервер синхронизации перестал отвечать',
  revoked: 'Вход на сервер истёк',
  not_connected: 'Вход не выполнен: синхронизация появится позже',
};

/** The live state of the sync server (docs/extension/pages/settings.md, section 1). */
function SyncServerState() {
  const status = useServerStatus('sync');
  if (!status || status === 'not_connected')
    return <Typography color="text.secondary">{SYNC_STATE_TEXT.not_connected}</Typography>;
  return <Typography color={status === 'online' ? 'text.secondary' : 'error'}>{SYNC_STATE_TEXT[status]}</Typography>;
}
