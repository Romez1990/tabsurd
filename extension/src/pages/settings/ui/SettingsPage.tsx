import HelpOutline from '@mui/icons-material/HelpOutlineOutlined';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Slider from '@mui/material/Slider';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { getQueueSettings, type QueueSettings, saveQueueSettings } from '@/entities/queue';
import { useWindows } from '@/entities/window';
import { BackgroundCheck } from '@/features/background-check';
import { ReindexModels, TidyReelConnection } from '@/features/connect-tidy-reel';
import { ShortcutsLink } from '@/features/global-hotkeys';
import { RecompressPresets } from '@/features/recompress-presets';
import { captureWindows } from '@/features/track-windows';
import { useServerStatus, useServiceTopic } from '@/shared/api';
import { type Settings, type SiteSetting, updateSettings, useSettings } from '@/shared/config';
import { formatBytes, getDbUsageBytes } from '@/shared/db';
import { errorText } from '@/shared/lib';
import { AsyncButton, KeepLockButton, useSavingGuard } from '@/shared/ui';
import { addDownloadSite } from '../lib/add-download-site';
import { encodingSpeedText } from '../lib/encoding-speed';
import { DataTransfer } from './DataTransfer';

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
        hint="Окна из этого списка не закрываются автоматически. Добавить окно можно замочком на странице «Окна», замочек в строке убирает окно из списка. Закреплённые вкладки не закрываются никогда."
      >
        <KeepWindows settings={settings} guard={guard} />
      </Section>

      <Section
        title="Проверка сохранённых"
        hint="Проверяет все сохранённые вкладки: открываются ли страницы, заголовки, значки. Идёт в фоне, пока не закончится или её не остановят, и продолжается после перезапуска Chrome. Проверенное меньше 30 дней назад пропускается."
      >
        <BackgroundCheck />
      </Section>

      <Section
        title="Профиль"
        hint="Название профиля Chrome на этом компьютере хранится только здесь, настройки превью и воспроизведения — на всех компьютерах."
      >
        <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
          <TextField
            key={settings.profileName}
            label="Название профиля"
            placeholder="Основной"
            defaultValue={settings.profileName}
            onBlur={(e) =>
              void guard.track('profileName', () => updateSettings({ profileName: e.target.value.trim() }))
            }
            error={!settings.profileName}
            helperText={settings.profileName ? undefined : 'Заполните название: его видно в Tidy Reel'}
            sx={{ width: 320 }}
          />
          <FormControlLabel
            control={
              <Checkbox
                checked={settings.hideThumbnails}
                onChange={(e) =>
                  void guard.track('hideThumbnails', () => updateSettings({ hideThumbnails: e.target.checked }))
                }
              />
            }
            label="Скрывать превью"
          />
          <FormControlLabel
            control={
              <Checkbox
                checked={settings.preferCensored}
                onChange={(e) =>
                  void guard.track('preferCensored', () => updateSettings({ preferCensored: e.target.checked }))
                }
              />
            }
            label="Сначала цензурированная версия"
          />
        </Stack>
      </Section>

      <Section
        title="Tidy Reel"
        hint="Локальный сервис Tidy Reel на этом компьютере: время просмотра, оценки, скачивание. Подключён может быть только один профиль Chrome."
      >
        <TidyReelConnection />
        <ReindexModels />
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
        <Section
          title="Нагрузка на компьютер"
          hint="Как сильно сжатие занимает процессор. Изменения сразу действуют и на видео, которое сжимается сейчас."
        >
          <EncodingLoadForm guard={guard} />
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

      <Section
        title="Экспорт и импорт"
        hint="Резервная копия того, что хранит само расширение, и перенос в другой профиль. Данные Tidy Reel сюда не входят."
      >
        <DataTransfer />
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

/** «На сайтах» (docs/extension/pages/settings.md, section 6): what is injected into sites, on this computer. */
function SitesSettings({ settings, guard }: { settings: Settings; guard: ReturnType<typeof useSavingGuard> }) {
  const connected = Boolean(settings.localServiceKey);
  const toggle = (setting: SiteSetting, on: boolean) =>
    void guard.track(setting, () => updateSettings({ [setting]: on }));
  const [site, setSite] = useState('');
  const [siteError, setSiteError] = useState('');
  const [isStandardSite, setStandardSite] = useState(false);
  const [checkingSite, setCheckingSite] = useState(false);
  const changeSites = (downloadBannerSites: string[]) =>
    guard.track('downloadBannerSites', () => updateSettings({ downloadBannerSites }));
  async function addSite() {
    if (checkingSite) return;
    setStandardSite(false);
    const rule = site.trim().toLowerCase();
    if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s?#]*)?$/.test(rule)) {
      setSiteError('Укажите домен или шаблон пути, например example.com/video/*');
      return;
    }
    setSiteError('');
    setCheckingSite(true);
    try {
      const result = await addDownloadSite(rule, (write) => guard.track('downloadBannerSites', write));
      if (result === 'standard') setStandardSite(true);
      else setSite('');
    } catch (error) {
      setSiteError(errorText(error));
    } finally {
      setCheckingSite(false);
    }
  }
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
      <Stack spacing={1} sx={{ ml: 4, py: 1 }}>
        <Typography variant="subtitle2">Сайты для плашки скачивания</Typography>
        {settings.downloadBannerSites.map((rule) => (
          <Stack key={rule} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography variant="body2">{rule}</Typography>
            <AsyncButton
              size="small"
              disabled={checkingSite}
              onClick={() => changeSites(settings.downloadBannerSites.filter((value) => value !== rule))}
            >
              Удалить
            </AsyncButton>
          </Stack>
        ))}
        <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
          <TextField
            size="small"
            label="Домен или путь"
            placeholder="example.com/video/*"
            value={site}
            error={Boolean(siteError)}
            helperText={siteError}
            disabled={checkingSite}
            onChange={(event) => {
              setSite(event.target.value);
              setSiteError('');
              setStandardSite(false);
            }}
          />
          <AsyncButton size="small" disabled={checkingSite} onClick={() => addSite()}>
            Добавить сайт
          </AsyncButton>
        </Stack>
        {isStandardSite && <Alert severity="warning">Это правило уже поддерживается Tidy Reel</Alert>}
      </Stack>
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

/**
 * «Не закрывать» (docs/extension/pages/settings.md, section 3): only the kept windows, open ones first. The lock
 * removes a window from the list; windows are added by the lock on the windows page, not here.
 */
function KeepWindows({ settings, guard }: { settings: Settings; guard: ReturnType<typeof useSavingGuard> }) {
  const { windows, uids, reload } = useWindows();
  // The background script assigns window ids with a delay, so when settings open not every window has one yet: assign the missing ones now.
  useEffect(() => {
    void captureWindows().then(reload);
  }, [reload]);
  const remove = (uid: string) =>
    guard.track('keepWindowUids', () =>
      updateSettings({ keepWindowUids: settings.keepWindowUids.filter((u) => u !== uid) }),
    );
  const kept = new Set(settings.keepWindowUids);
  const open = windows.flatMap((w) => {
    const uid = uids.get(w.id);
    return uid && kept.has(uid) ? [{ uid, window: w }] : [];
  });
  const openUids = new Set(open.map((o) => o.uid));
  const closed = settings.keepWindowUids.filter((u) => !openUids.has(u));

  return (
    <Stack sx={{ mb: 2 }}>
      {open.map(({ uid, window: w }) => {
        const first = w.tabs[0];
        return (
          <KeepRow key={uid} kept onToggle={() => remove(uid)}>
            {settings.windowNames[uid] || first?.title || first?.url || 'Окно'}
            <Typography component="span" variant="body2" color="text.secondary">
              {' '}
              · {w.tabs.length} вкладок{w.focused ? ' · текущее окно' : ''}
            </Typography>
          </KeepRow>
        );
      })}
      {closed.map((uid) => (
        <KeepRow key={uid} kept onToggle={() => remove(uid)}>
          {settings.windowNames[uid] || `Окно ${uid.slice(0, 6)}`}
          <Typography component="span" variant="body2" color="text.secondary">
            {' '}
            · сейчас закрыто
          </Typography>
        </KeepRow>
      ))}
      {open.length === 0 && closed.length === 0 && (
        <Typography variant="body2" color="text.secondary">
          Нет окон в «Не закрывать». Добавить окно можно замочком на странице «Окна».
        </Typography>
      )}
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
  // Serialize quick consecutive edits and merge just the changed field with the latest service settings.
  const pending = useRef(Promise.resolve());
  const save = (patch: Partial<QueueSettings>) => {
    setValue((previous) => previous && { ...previous, ...patch });
    const key = Object.keys(patch)[0]!;
    return guard
      .track(key, () => {
        const request = pending.current.then(async () => {
          await saveQueueSettings({ ...(await getQueueSettings()), ...patch });
          setError('');
        });
        pending.current = request.catch((e: unknown) => setError(errorText(e)));
        return request;
      })
      .catch(() => undefined);
  };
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
          save({ notify_every_minutes: Math.min(1440, Math.max(1, Math.round(Number(e.target.value) || 1))) })
        }
        slotProps={{ htmlInput: { min: 1, max: 1440 } }}
        sx={{ width: 320 }}
      />
      {(['download_margin_mb', 'compression_margin_mb'] as const).map((field) => (
        <TextField
          key={field}
          type="number"
          label={field === 'download_margin_mb' ? 'Запас места для скачивания, МБ' : 'Запас места для сжатия, МБ'}
          helperText={
            field === 'download_margin_mb'
              ? 'Сверх двойного размера видео. Если размер неизвестен, принимаем его за 400 МБ'
              : 'Сверх размера исходного файла'
          }
          defaultValue={value[field]}
          onBlur={(event) => {
            const amount = Number(event.target.value);
            const margin = Number.isSafeInteger(amount) && amount >= 0 && event.target.value ? amount : value[field];
            event.target.value = String(margin);
            if (margin !== value[field]) save({ [field]: margin });
          }}
          slotProps={{ htmlInput: { min: 0, step: 1 } }}
          sx={{ width: 320, maxWidth: '100%' }}
        />
      ))}
      <FormControlLabel
        control={<Checkbox checked={value.strict_order} onChange={(_, on) => save({ strict_order: on })} />}
        label="Строгий порядок: ошибка или нужные куки у видео ставят на паузу всю очередь"
      />
      {error && <Typography color="error">{error}</Typography>}
    </Stack>
  );
}

type Priority = QueueSettings['recompress_priority'];
type EncodingLoad = Pick<
  QueueSettings,
  'recompress_priority' | 'recompress_threads' | 'recompress_distribute_across_cores'
>;

const PRIORITIES: { value: Priority; label: string }[] = [
  { value: 'idle', label: 'Низкий' },
  { value: 'below_normal', label: 'Ниже среднего' },
  { value: 'normal', label: 'Обычный' },
  { value: 'above_normal', label: 'Выше среднего' },
  { value: 'high', label: 'Высокий' },
];

const DISTRIBUTE_HINT =
  'Каждый поток сжатия получает своё ядро процессора. Сжатие идёт быстрее, но заняты все ядра, и другие программы могут тормозить.\n\n' +
  'Без галочки сжатие занимает ядра целиком, по два потока на ядро, и остальные ядра остаются свободными для работы. Сжатие немного медленнее, зато компьютер отзывчивый.\n\n' +
  'Когда потоков столько же, сколько у процессора, разницы нет.';

/**
 * «Нагрузка на компьютер» (docs/extension/pages/settings.md, section 4.1): the priority of ffmpeg, its threads and
 * how they spread over the cores. The service applies a change to the running encoding at once.
 */
function EncodingLoadForm({ guard }: { guard: ReturnType<typeof useSavingGuard> }) {
  const { snapshot: speed } = useServiceTopic('encoding_speed', true);
  const [value, setValue] = useState<QueueSettings | null>(null);
  const [threads, setThreads] = useState(1);
  const [error, setError] = useState('');
  const show = useCallback((settings: QueueSettings) => {
    setValue(settings);
    setThreads(settings.recompress_threads);
  }, []);
  useEffect(() => {
    void getQueueSettings()
      .then(show)
      .catch((e: unknown) => setError(errorText(e)));
  }, [show]);
  // Other forms save the same settings: what they changed meanwhile is read again, not overwritten.
  const save = (change: Partial<EncodingLoad>) =>
    guard
      .track('encodingLoad', async () => saveQueueSettings({ ...(await getQueueSettings()), ...change }))
      .then(show)
      .catch((e: unknown) => setError(errorText(e)));
  if (!value) return <Typography color={error ? 'error' : 'text.secondary'}>{error || '…'}</Typography>;
  const { defaults, cpu } = value;
  const isDefault =
    value.recompress_priority === defaults.recompress_priority &&
    value.recompress_threads === defaults.recompress_threads &&
    value.recompress_distribute_across_cores === defaults.recompress_distribute_across_cores;
  return (
    <Stack spacing={2}>
      <Box>
        <Typography variant="body2" sx={{ mb: 0.5 }}>
          Приоритет
        </Typography>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={value.recompress_priority}
          onChange={(_, priority: Priority | null) => priority && save({ recompress_priority: priority })}
        >
          {PRIORITIES.map(({ value: priority, label }) => (
            <ToggleButton key={priority} value={priority}>
              {label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Box>
      <Box sx={{ maxWidth: 460 }}>
        <Typography variant="body2">
          Потоки: {threads} из {cpu.threads}
        </Typography>
        <Slider
          min={1}
          max={cpu.threads}
          step={1}
          marks
          value={threads}
          onChange={(_, next) => setThreads(next as number)}
          onChangeCommitted={(_, next) => save({ recompress_threads: next as number })}
          valueLabelDisplay="auto"
        />
        <Typography variant="body2" color="text.secondary">
          Скорость: {speed ? encodingSpeedText(speed) : '…'}
        </Typography>
      </Box>
      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
        <FormControlLabel
          sx={{ mr: 0 }}
          control={
            <Checkbox
              checked={value.recompress_distribute_across_cores}
              onChange={(_, on) => save({ recompress_distribute_across_cores: on })}
            />
          }
          label="Распределять по ядрам"
        />
        <Tooltip
          title={<Box sx={{ whiteSpace: 'pre-line' }}>{DISTRIBUTE_HINT}</Box>}
          placement="bottom-start"
          slotProps={{ tooltip: { sx: { maxWidth: 460, fontSize: '0.8125rem' } } }}
        >
          <HelpOutline fontSize="small" sx={{ color: 'text.secondary', cursor: 'help' }} aria-label="Подсказка" />
        </Tooltip>
      </Stack>
      <Box>
        <AsyncButton
          variant="outlined"
          size="small"
          disabled={isDefault}
          onClick={() =>
            save({
              recompress_priority: defaults.recompress_priority,
              recompress_threads: defaults.recompress_threads,
              recompress_distribute_across_cores: defaults.recompress_distribute_across_cores,
            })
          }
        >
          Вернуть по умолчанию
        </AsyncButton>
      </Box>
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
  {
    name: 'hot',
    label: 'Множитель Hot',
    hint: 'От 1. Для моделей в _Hot и видео в Hot внутри модели. При 1 интерес не меняется',
  },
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
    guard
      .track('interest', async () => saveQueueSettings({ ...(await getQueueSettings()), interest }))
      .then(setValue)
      .catch((e: unknown) => setError(errorText(e)));
  if (!value) return <Typography color={error ? 'error' : 'text.secondary'}>{error || '…'}</Typography>;
  const defaults = value.defaults.interest;
  const fields = INTEREST_FIELDS.filter(({ name }) => defaults[name] !== undefined);
  return (
    <Stack spacing={1.5}>
      {fields.map(({ name, label, hint }) => (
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
              if (name === 'hot' && (!Number.isFinite(number) || number < 1)) {
                e.target.value = String(value.interest.hot);
                setError('Множитель Hot не сохранён. Введите число от 1.');
                return;
              }
              setError('');
              if (Number.isFinite(number) && number >= 0 && number !== value.interest[name])
                save({ ...value.interest, [name]: number });
            }}
            slotProps={{ htmlInput: { min: name === 'hot' ? 1 : 0, step: 0.1 } }}
            sx={{ width: 460 }}
          />
          <AsyncButton
            size="small"
            disabled={value.interest[name] === defaults[name]}
            onClick={() => save({ ...value.interest, [name]: defaults[name] })}
            sx={{ mt: 0.5 }}
          >
            Вернуть по умолчанию
          </AsyncButton>
        </Stack>
      ))}
      <Box>
        <AsyncButton variant="outlined" size="small" onClick={() => save(defaults)}>
          Вернуть всё
        </AsyncButton>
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
