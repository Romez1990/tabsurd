import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useEffect, useState } from 'react';
import { pickFolder } from '@/entities/download';
import { PresetSection } from '@/features/recompress-presets';
import { connectedClient, type LocalServiceSchemas as S, serviceErrorText } from '@/shared/api';
import { errorText } from '@/shared/lib';
import { OverrideField } from '@/shared/ui';

type Edit = S['Edit'];
type Plan = S['EditPlan'];
type Queue = 'downloads' | 'recompress';
type Target = { groups: number[]; jobs: number[] };
type Flag = 'keep_original' | 'music_only' | 'keep_no_music' | 'thumbnail_only';
const labels: Record<Flag, string> = {
  keep_original: 'Временно сохранить оригинал',
  music_only: 'Только с музыкой',
  keep_no_music: 'Сохранять видео без музыки',
  thumbnail_only: 'Только превью',
};

async function request(queue: Queue, body: Edit) {
  const client = await connectedClient();
  if (!client) throw new Error('Подключите Tidy Reel в настройках');
  const { data, response, error } = await client.POST('/api/{queue}/edit', { params: { path: { queue } }, body });
  if (!data) throw new Error(serviceErrorText(response.status, error));
  return data;
}

/** Edit only fields the user activates. A fresh preview binds each confirmation to its job state. */
export function QueueEditor({ queue, target, close }: { queue: Queue; target: Target; close: () => void }) {
  const [initial, setInitial] = useState<Plan>();
  const [plan, setPlan] = useState<Plan>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [patch, setPatch] = useState<Edit>({ groups: target.groups, jobs: target.jobs, reset_edits: false });
  const [sources, setSources] = useState<Record<number, string>>({});
  useEffect(() => {
    let current = true;
    request(queue, { groups: target.groups, jobs: target.jobs, reset_edits: false })
      .then((data) => {
        if (current) setInitial(data);
      })
      .catch((e) => {
        if (current) setError(errorText(e));
      });
    return () => {
      current = false;
    };
  }, [queue, target]);
  const first = initial?.items[0];
  const single = initial?.items.length === 1;
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const choose = async () => {
    const client = await connectedClient();
    if (!client) throw new Error('Подключите Tidy Reel в настройках');
    const { data, response, error } = await client.POST('/api/{queue}/pick-original', { params: { path: { queue } } });
    if (!response.ok) throw new Error(serviceErrorText(response.status, error));
    return data;
  };
  const apply = async () => {
    if (!plan) {
      setPlan(await request(queue, patch));
      return;
    }
    if (plan.items.some((item) => item.original_required || item.destination)) {
      for (const item of plan.items) {
        const source = sources[item.id];
        if (item.original_required && !source) continue;
        const body = { ...patch, jobs: [item.id], groups: [], ...(source ? { source } : {}) };
        const check = await request(queue, body);
        const current = check.items[0];
        if (!current || current.revision !== item.revision || current.state !== item.state)
          throw new Error('Очередь изменилась. Откройте редактор заново.');
        if (
          (source || current.destination) &&
          !window.confirm([current.action, current.path, source || current.destination].join('\n'))
        )
          continue;
        await request(queue, { ...body, confirmation: check.confirmation });
      }
    } else await request(queue, { ...patch, confirmation: plan.confirmation });
    close();
  };
  function field(key: 'name' | 'folder' | 'source' | 'url', label: string, current: string) {
    const update = (value: string | undefined) =>
      setPatch((prev) => {
        const next = { ...prev };
        if (value === undefined) delete next[key];
        else next[key] = value;
        return next;
      });
    return (
      <OverrideField enabled={patch[key] != null} label={label} toggle={(on) => update(on ? current : undefined)}>
        <TextField
          fullWidth
          size="small"
          label={label}
          value={patch[key] ?? current}
          onChange={(e) => update(e.target.value)}
        />
        {key === 'folder' && (
          <Button
            onClick={() =>
              void run(async () => {
                const picked = await pickFolder(label);
                if (picked) update(picked);
              })
            }
          >
            Выбрать…
          </Button>
        )}
        {key === 'source' && (
          <Button
            onClick={() =>
              void run(async () => {
                const picked = await choose();
                if (picked) update(picked);
              })
            }
          >
            Выбрать оригинал…
          </Button>
        )}
      </OverrideField>
    );
  }
  return (
    <Dialog
      open
      fullWidth
      maxWidth="md"
      onClose={() => {
        if (!busy) close();
      }}
    >
      <DialogTitle>
        {plan ? 'Проверьте изменения' : 'Изменить задания'} · {initial?.items.length ?? '…'} видео
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ overflowWrap: 'anywhere' }}>
          {error && <Alert severity="error">{error}</Alert>}
          {plan
            ? plan.items.map((item) => (
                <Stack key={item.id}>
                  <Typography sx={{ fontWeight: 600 }}>{item.action}</Typography>
                  <Typography variant="body2">
                    {item.path}
                    {item.destination ? ` → ${item.destination}` : ''}
                  </Typography>
                  {item.original_required && (
                    <Stack direction="row" spacing={1}>
                      <Button
                        onClick={() =>
                          void run(async () => {
                            const file = await choose();
                            if (file) setSources({ ...sources, [item.id]: file });
                          })
                        }
                      >
                        Выбрать оригинал…
                      </Button>
                      <Typography>{sources[item.id] || 'Оставить как есть'}</Typography>
                      <Button onClick={() => setSources({ ...sources, [item.id]: '' })}>Оставить как есть</Button>
                    </Stack>
                  )}
                </Stack>
              ))
            : first && (
                <>
                  {single && <Typography variant="body2">{first.path}</Typography>}
                  {single && field('name', 'Имя файла', first.path.split(/[\\/]/).at(-1) ?? '')}
                  {field('folder', 'Папка назначения', '')}
                  {single && first.url && field('url', 'Адрес видео', first.url)}
                  {single && field('source', 'Исходный файл', '')}
                  {(Object.keys(labels) as Flag[]).map((key) => {
                    const values = new Set(initial.items.map((i) => i[key]).filter((v) => v != null));
                    if (!values.size) return null;
                    const original = values.size === 1 ? [...values][0] : undefined;
                    const update = (value: boolean | null) => setPatch({ ...patch, [key]: value });
                    return (
                      <OverrideField
                        key={key}
                        enabled={patch[key] != null}
                        label={labels[key]}
                        toggle={(on) => update(on ? (original ?? true) : null)}
                      >
                        <TextField
                          select
                          size="small"
                          fullWidth
                          label={labels[key]}
                          value={String(patch[key] ?? original ?? 'mixed')}
                          onChange={(e) => update(e.target.value === 'true')}
                        >
                          <MenuItem disabled value="mixed">
                            Разные значения
                          </MenuItem>
                          <MenuItem value="true">Да</MenuItem>
                          <MenuItem value="false">Нет</MenuItem>
                        </TextField>
                      </OverrideField>
                    );
                  })}
                  <OverrideField
                    label="Пресет"
                    enabled={'preset_id' in patch || patch.preset_edits != null || patch.reset_edits}
                    toggle={(on) => {
                      const next = { ...patch };
                      if (on) next.preset_id = first.preset_id ?? null;
                      else {
                        delete next.preset_id;
                        delete next.preset_edits;
                        next.reset_edits = false;
                      }
                      setPatch(next);
                    }}
                  >
                    <PresetSection
                      bySite={queue === 'downloads'}
                      value={{
                        preset_id: 'preset_id' in patch ? (patch.preset_id ?? null) : (first.preset_id ?? null),
                        preset_edits:
                          patch.preset_edits ?? (single && !patch.reset_edits ? (first.preset_edits ?? null) : null),
                      }}
                      onChange={(value) =>
                        setPatch({
                          ...patch,
                          ...(value.preset_id !== first.preset_id || 'preset_id' in patch
                            ? { preset_id: value.preset_id }
                            : {}),
                          preset_edits: value.preset_edits,
                          reset_edits: !!single,
                        })
                      }
                    />
                  </OverrideField>
                  <TextField
                    select
                    label="Перейти к этапу"
                    size="small"
                    value={patch.stage ?? ''}
                    onChange={(e) => setPatch({ ...patch, stage: (e.target.value as Edit['stage'] & string) || null })}
                  >
                    <MenuItem value="">Автоматически</MenuItem>
                    <MenuItem value="pause">Поставить на паузу</MenuItem>
                    <MenuItem value="resume">Продолжить</MenuItem>
                    {queue === 'downloads' && <MenuItem value="download">Скачать заново</MenuItem>}
                    <MenuItem value="compress">Сжать заново</MenuItem>
                    <MenuItem value="retry">Повторить обработку</MenuItem>
                    <MenuItem value="restore">Вернуть предыдущий результат</MenuItem>
                  </TextField>
                </>
              )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={close}>
          Отмена
        </Button>
        {plan && (
          <Button
            disabled={busy}
            onClick={() => {
              setPlan(undefined);
              setError('');
            }}
          >
            Назад
          </Button>
        )}
        <Button disabled={busy || !first} variant="contained" onClick={() => void run(apply)}>
          {plan ? 'Применить' : 'Проверить изменения'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
