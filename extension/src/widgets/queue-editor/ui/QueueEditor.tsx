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
import { useEffect, useMemo, useRef, useState } from 'react';
import { pickFolder } from '@/entities/download';
import { useSelection } from '@/entities/queue';
import { boundaryIndex, FramePicker } from '@/entities/watch';
import { PresetSection } from '@/features/recompress-presets';
import { connectedClient, type LocalServiceSchemas as S, serviceErrorText } from '@/shared/api';
import { errorText } from '@/shared/lib';
import { AsyncButton, OverrideField } from '@/shared/ui';

type Edit = S['Edit'];
type Plan = S['EditPlan'];
type Queue = 'downloads' | 'recompress';
type Target = { groups: number[]; jobs: number[] };
type Flag = 'keep_original' | 'auto_duplicates' | 'music_only' | 'keep_no_music' | 'thumbnail_only';
const labels: Record<Flag, string> = {
  keep_original: 'Временно сохранить оригинал',
  auto_duplicates: 'В корзину новые дубликаты',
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
type EditorProps = { queue: Queue; target: Target; close: () => void };
export function QueueEditor(props: EditorProps) {
  return <Editor key={JSON.stringify([props.queue, props.target.groups, props.target.jobs])} {...props} />;
}

function Editor({ queue, target, close }: EditorProps) {
  const controls = useSelection();
  const draft = controls?.draft;
  const [initial, setInitial] = useState<Plan>();
  const [plan, setPlan] = useState<Plan>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [patch, setPatch] = useState<Edit>(() => {
    const edit: Edit = {
      corrections: {},
      reset_edits: false,
      ...draft?.patch,
      groups: target.groups,
      jobs: target.jobs,
    };
    if (target.groups.length || target.jobs.length !== 1 || draft?.target.jobs[0] !== target.jobs[0]) {
      delete edit.name;
      delete edit.source;
      delete edit.url;
    }
    return edit;
  });
  const [sources, setSources] = useState<Record<number, string>>(draft?.sources ?? {});
  // Resetting one original invalidates only its own outstanding picker.
  const choosing = useRef<number | null>(null);
  function setSource(id: number, value: string) {
    if (choosing.current === id) choosing.current = null;
    setSources((current) => ({ ...current, [id]: value }));
  }
  const effective = useMemo(() => {
    const corrections = { ...patch.corrections };
    for (const [id, source] of Object.entries(sources)) {
      if (source) corrections[Number(id)] = { ...corrections[Number(id)], source };
    }
    return { ...patch, corrections };
  }, [patch, sources]);
  useEffect(() => {
    let current = true;
    request(queue, { groups: target.groups, jobs: target.jobs, corrections: {}, reset_edits: false })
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
  const canReopen = single && !target.groups.length && first?.can_reopen;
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
  const [green, highlight] = useState<Record<number, number>>({});
  const revision = controls?.revision;
  const reviewing = !!plan;
  useEffect(() => {
    if (!reviewing || busy || revision === null) return;
    let active = true;
    const timer = setTimeout(() => {
      void request(queue, effective)
        .then((next) => {
          if (!active) return;
          setError('');
          setPlan((prev) => (prev?.confirmation === next.confirmation ? prev : next));
        })
        .catch((e) => {
          if (active) setError(errorText(e));
        });
    }, 100);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [queue, effective, busy, reviewing, revision]);
  const previous = useRef<Plan | undefined>(undefined);
  useEffect(() => {
    const old = previous.current;
    previous.current = plan;
    if (!old || !plan) return;
    const before = new Map(old.items.map((i) => [i.id, JSON.stringify(i)]));
    const changed = plan.items.filter((i) => before.get(i.id) !== JSON.stringify(i));
    if (changed.length)
      highlight((prev) => ({ ...prev, ...Object.fromEntries(changed.map((i) => [i.id, Date.now() + 10000])) }));
  }, [plan]);
  useEffect(() => {
    const times = Object.values(green);
    if (!times.length) return;
    const timer = setTimeout(
      () => highlight((prev) => Object.fromEntries(Object.entries(prev).filter(([, at]) => at > Date.now()))),
      Math.max(1, Math.min(...times) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [green]);
  function correct(id: number, field: 'name' | 'url' | 'folder', value: string) {
    setPatch((prev) => ({
      ...prev,
      corrections: { ...prev.corrections, [id]: { ...prev.corrections[id], [field]: value || undefined } },
    }));
  }
  const blocked = plan?.items.filter((i) => i.problem || i.original_required) ?? [];
  const apply = async () => {
    if (!plan) {
      setPlan(await request(queue, effective));
      return;
    }
    if (
      blocked.length &&
      !window.confirm(
        `Изменения применятся к ${plan.items.length - blocked.length} из ${plan.items.length}. Продолжить?`,
      )
    )
      return;
    const latest = await request(queue, effective);
    if (latest.confirmation !== plan.confirmation) {
      setPlan(latest);
      throw Error('Последствия изменились. Проверьте обновлённый список.');
    }
    const failed: number[] = [];
    const errors: string[] = [];
    if (
      Object.keys(effective.corrections).length ||
      plan.items.some((item) => item.problem || item.original_required || item.destination || item.source)
    ) {
      for (const item of plan.items) {
        if (blocked.includes(item)) {
          failed.push(item.id);
          continue;
        }
        try {
          const body = { ...effective, jobs: [item.id], groups: [] };
          const check = await request(queue, body);
          const current = check.items[0];
          if (current?.problem) throw Error(current.problem);
          if (
            !current ||
            current.revision !== item.revision ||
            current.state !== item.state ||
            current.source_identity !== item.source_identity
          )
            throw Error('Состояние задания изменилось');
          if (current.source && !window.confirm(`Использовать исходный файл?\n${current.source}`)) {
            failed.push(item.id);
            continue;
          }
          if (current.destination && !window.confirm([current.action, current.path, current.destination].join('\n'))) {
            failed.push(item.id);
            continue;
          }
          if (
            Object.entries(current.related_moves ?? {}).some(
              ([oldPath, newPath]) => !window.confirm(`Переместить связанную версию?\n${oldPath}\n→ ${newPath}`),
            )
          ) {
            failed.push(item.id);
            continue;
          }
          await request(queue, { ...body, confirmation: check.confirmation });
        } catch (e) {
          failed.push(item.id);
          errors.push(`${item.path} · ${errorText(e)}`);
        }
      }
    } else await request(queue, { ...effective, confirmation: plan.confirmation });
    if (failed.length) {
      setPatch({ ...patch, groups: [], jobs: failed });
      setPlan(undefined);
      setInitial(undefined);
      setError(errors.join('\n') || 'Остались только задания, к которым изменения не применены.');
    }
    if (controls) controls.finish(failed);
    else close();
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
          <AsyncButton
            disabled={busy}
            onClick={() =>
              run(async () => {
                const picked = await pickFolder(label, patch.folder?.trim() || current || undefined);
                if (picked) update(picked);
              })
            }
          >
            Выбрать…
          </AsyncButton>
        )}
        {key === 'source' && (
          <AsyncButton
            disabled={busy}
            onClick={() =>
              run(async () => {
                const picked = await choose();
                if (picked) update(picked);
              })
            }
          >
            Выбрать оригинал…
          </AsyncButton>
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
                <Stack key={item.id} sx={{ bgcolor: green[item.id] ? 'rgba(40,180,80,.22)' : undefined }}>
                  {item.problem && <Alert severity="error">{item.problem}</Alert>}
                  <Typography sx={{ fontWeight: 600 }}>{item.action}</Typography>
                  <Typography variant="body2">
                    {item.path}
                    {item.destination ? ` → ${item.destination}` : ''}
                    {Object.entries(item.related_moves ?? {}).map(([src, dst]) => (
                      <span key={src}>
                        <br />
                        {src} → {dst}
                      </span>
                    ))}
                  </Typography>
                  {(!single || !!patch.corrections[item.id]) && (
                    <Stack direction="row" spacing={1} sx={{ my: 1 }}>
                      {(['name', 'folder', 'url'] as const).map((field) =>
                        field === 'url' && !item.url ? null : (
                          <TextField
                            key={field}
                            size="small"
                            fullWidth
                            disabled={busy}
                            label={{ name: 'Имя файла', folder: 'Папка', url: 'Адрес видео' }[field]}
                            placeholder={
                              field === 'url'
                                ? (item.url ?? '')
                                : field === 'name'
                                  ? item.path.split(/[\\/]/).at(-1)
                                  : (patch.folder ?? '')
                            }
                            value={patch.corrections[item.id]?.[field] ?? ''}
                            onChange={(event) => correct(item.id, field, event.target.value)}
                          />
                        ),
                      )}
                    </Stack>
                  )}
                  {(item.original_required || !!sources[item.id]) && (
                    <Stack direction="row" spacing={1}>
                      <AsyncButton
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            choosing.current = item.id;
                            const file = await choose();
                            if (file && choosing.current === item.id) setSource(item.id, file);
                          })
                        }
                      >
                        Выбрать оригинал…
                      </AsyncButton>
                      <Typography>{sources[item.id] || 'Оставить как есть'}</Typography>
                      <Button onClick={() => setSource(item.id, '')}>Оставить как есть</Button>
                    </Stack>
                  )}
                </Stack>
              ))
            : first && (
                <>
                  {single && <Typography variant="body2">{first.path}</Typography>}
                  {canReopen && (
                    <Alert
                      severity="info"
                      action={
                        <Button
                          color="inherit"
                          disabled={busy}
                          onClick={() => setPatch({ ...patch, stage: patch.stage === 'reopen' ? null : 'reopen' })}
                        >
                          {patch.stage === 'reopen' ? 'Отменить выбор' : 'Снова ждать «Готово»'}
                        </Button>
                      }
                    >
                      {patch.stage === 'reopen' ? 'Выбрано повторное ожидание «Готово». ' : 'Рано нажали «Готово»? '}
                      Сервис скачает исходник и превью заново. Готовый файл получит суффикс _compressed без повторного
                      сжатия. Рядом можно будет создать цензурированную версию.
                    </Alert>
                  )}
                  {single && field('name', 'Имя файла', first.path.split(/[\\/]/).at(-1) ?? '')}
                  {field(
                    'folder',
                    'Папка назначения',
                    single ? first.path.replace(/[^\\/]+$/, '').replace(/(?<!:)[\\/]$/, '') : '',
                  )}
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
                      videos={initial?.items.flatMap((item) =>
                        item.preview_file_id && item.preview_token
                          ? [
                              {
                                id: item.preview_file_id,
                                path: item.path,
                                token: item.preview_token,
                                FramePicker,
                                boundaryIndex,
                              },
                            ]
                          : [],
                      )}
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
                    <MenuItem value="pause">Пауза</MenuItem>
                    <MenuItem value="resume">Продолжить</MenuItem>
                    {queue === 'downloads' && <MenuItem value="download">Скачать заново</MenuItem>}
                    <MenuItem value="compress">Сжать заново</MenuItem>
                    <MenuItem value="retry">Повторить обработку</MenuItem>
                    {canReopen && <MenuItem value="reopen">Снова ждать «Готово»</MenuItem>}
                    {initial.items.some((item) => item.can_restore) && (
                      <MenuItem value="restore">Вернуть предыдущий результат</MenuItem>
                    )}
                  </TextField>
                </>
              )}
        </Stack>
      </DialogContent>
      <DialogActions>
        {controls && !plan && (
          <>
            <Button disabled={busy} onClick={() => controls.saveDraft(patch, sources, false)}>
              Сохранить черновик
            </Button>
            <Button disabled={busy} onClick={() => controls.saveDraft(patch, sources, true)}>
              Изменить выделение
            </Button>
          </>
        )}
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
        <AsyncButton
          disabled={busy || !first || (!!plan && blocked.length === plan.items.length)}
          variant="contained"
          onClick={() => run(apply)}
        >
          {plan
            ? blocked.length
              ? `Применить к ${plan.items.length - blocked.length} из ${plan.items.length}`
              : 'Применить'
            : 'Проверить изменения'}
        </AsyncButton>
      </DialogActions>
    </Dialog>
  );
}
