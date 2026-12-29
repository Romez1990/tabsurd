import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Radio from '@mui/material/Radio';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useContext, useEffect, useState } from 'react';
import { pickFolder } from '@/entities/download';
import { errorText } from '@/shared/lib';
import { OverrideField, Thumbnail } from '@/shared/ui';
import {
  asDate,
  baseName,
  type Cluster,
  type Copy,
  caption,
  type Decision,
  decide,
  duration,
  folderOf,
  loadRelated,
  openReviewFile,
  picture,
  quality,
  type RelatedChoice,
  searchFiles,
  sizeOf,
  stem,
} from '../api/files';
import { durationColor } from '../model/duration';
import { mergeSympathy } from '../model/sympathy';
import { initialSource, versionBadge } from '../model/version';
import { Pending, Recovery } from './Recovery';

const labels = {
  version: 'Версия',
  name: 'Имя файла',
  folder: 'Папка',
  modified: 'Дата изменения',
  sympathy: 'Симпатия',
};
type Field = keyof typeof labels;
const fields = Object.keys(labels) as Field[];
const storageKey = 'duplicates.sources';
function display(f: Copy, k: Field) {
  switch (k) {
    case 'version':
      return quality(f);
    case 'name':
      return stem(f.path);
    case 'folder':
      return folderOf(f.path);
    case 'modified':
      return asDate(f.modified);
    case 'sympathy':
      return f.sympathy?.toString() ?? 'Без оценки';
  }
}
function localDate(value: string) {
  const date = new Date(Number(value) / 1000000);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}
function previous(group: Cluster) {
  let prefs: Partial<Record<Field, number>> = {};
  try {
    prefs = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
  } catch {}
  return Object.fromEntries(fields.map((k) => [k, initialSource(k, group.files, group.best, prefs[k])])) as Record<
    Field,
    number
  >;
}

export function DuplicateReview({
  group,
  job,
  close,
  refresh,
}: {
  group: Cluster;
  job?: number;
  close: () => void;
  refresh: () => void;
}) {
  const [ids, select] = useState(group.files.map((f) => f.id));
  const [related, setRelated] = useState<RelatedChoice[]>();
  useEffect(() => {
    let active = true;
    setRelated(undefined);
    loadRelated({ sources: {}, action: 'preview', ids, token: group.token, job_id: job ?? null })
      .then((data) => {
        if (active) setRelated(data);
      })
      .catch((e) => {
        if (active) setError(errorText(e));
      });
    return () => {
      active = false;
    };
  }, [ids, group.token, job]);
  const [sources, setSources] = useState(() => previous(group));
  const [manual, override] = useState<Partial<Record<Field, string>>>({});
  const [focus, highlight] = useState(group.best ?? group.files[0]?.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const durations = group.files.map((file) => file.duration);
  const chosen = group.files.filter((f) => ids.includes(f.id));
  const file = (key: Field) =>
    chosen.find((f) => f.id === sources[key]) ??
    chosen.find((f) => f.id === group.best) ??
    chosen[0] ??
    group.files[0]!;
  const version = file('version');
  const hasVersion = chosen.some((f) => f.id === sources.version);
  const included = chosen.filter(
    (f) => f.content === version.content || chosen.filter((x) => x.content === f.content).length === f.instances,
  );
  const max = Math.max(-1, ...included.map((f) => f.sympathy ?? -1));
  const rating = sources.sympathy === 0 ? (max < 0 ? null : max) : file('sympathy').sympathy;
  const name = manual.name ?? stem(file('name').path);
  const folder = manual.folder ?? folderOf(file('folder').path);
  const modified =
    manual.modified === undefined ? file('modified').modified : String(new Date(manual.modified).getTime() * 1000000);
  const sympathyField = mergeSympathy(chosen, rating, manual.sympathy);
  const sympathy = sympathyField.value;
  const target = `${folder.replace(/[\\/]$/, '')}\\${name}${version.path.slice(version.path.lastIndexOf('.'))}`;
  const exact =
    chosen.some((f, i) => chosen.slice(i + 1).some((g) => f.content === g.content)) ||
    group.links.some((l) => l.kind === 'exact' && ids.includes(l.first) && ids.includes(l.second));
  const external = ids.some((id) => id < 0);
  const invalid =
    !hasVersion || !name.trim() || !folder.trim() || !Number.isFinite(Number(modified)) || sympathyField.invalid;
  function change(k: Field, s?: string) {
    override((prev) => ({ ...prev, [k]: s }));
  }
  async function submit(action: Decision['action']) {
    const used = Object.fromEntries(
      fields.map((k) => [k, k === 'sympathy' && sources.sympathy === 0 ? 0 : file(k).id]),
    );
    setBusy(true);
    try {
      const request: Decision = {
        action,
        token: group.token,
        ids,
        sources: used,
        job_id: job ?? null,
        ...(action === 'merge'
          ? { version: version.id, name, folder, modified, sympathy, related: related ?? [] }
          : {}),
      };
      if (action === 'merge') {
        if (invalid) return;
        const destination = await decide({ ...request, action: 'preview' });
        for (const item of related ?? []) {
          const kept = related?.find((x) => x.source === item.version);
          if (!kept) return;
          const dest =
            destination.slice(0, destination.lastIndexOf('.')) +
            '_censored' +
            kept.suffix +
            kept.source.slice(kept.source.lastIndexOf('.'));
          if (item.source !== kept.source) {
            if (
              !window.confirm(
                `Объединить связанную версию и переместить её в корзину?\n${item.source}\nОстанется ${dest}`,
              )
            )
              return;
          } else if (
            item.source !== dest &&
            !window.confirm(`Переместить связанную версию?\n${item.source}\n→ ${dest}`)
          )
            return;
        }
        if (destination !== version.path && !window.confirm(`Переместить файл?\n${version.path}\n→ ${destination}`))
          return;
        for (const f of chosen) {
          if (
            f.id !== version.id &&
            !window.confirm(
              `Переместить в корзину после объединения?\n${f.path}\n\nОстанется ${destination}\n\nИзменения применятся после всех подтверждений.`,
            )
          )
            return;
        }
      }
      await decide(request);
      if (action === 'merge')
        localStorage.setItem(
          storageKey,
          JSON.stringify(Object.fromEntries(fields.map((k) => [k, group.files.findIndex((f) => f.id === used[k])]))),
        );
      close();
      if (action !== 'leave') refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open fullWidth maxWidth="xl" onClose={() => !busy && close()}>
      <DialogTitle>Объединить · {caption(group)}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography variant="body2">
            Отметьте файлы для объединения. Выберите источник каждого поля или введите своё значение.
          </Typography>
          {group.duration_warning && (
            <Alert severity="warning">Длительность различается. Одна из версий может быть обрезана.</Alert>
          )}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ borderSpacing: 10, textAlign: 'left' }}>
              <thead>
                <tr>
                  <th>
                    Файлы · {ids.length}/{group.files.length}
                  </th>
                  {group.files.map((f, i) => {
                    const link = group.links.find(
                      (l) => (l.first === focus && l.second === f.id) || (l.second === focus && l.first === f.id),
                    );
                    return (
                      <th
                        key={f.id}
                        style={{
                          minWidth: 240,
                          verticalAlign: 'top',
                          background:
                            focus === f.id ? 'rgba(75,150,240,.18)' : link ? 'rgba(30,170,90,.12)' : undefined,
                        }}
                      >
                        <Stack spacing={0.5} sx={{ p: 1 }}>
                          <Stack direction="row" sx={{ alignItems: 'center' }}>
                            <Checkbox
                              checked={ids.includes(f.id)}
                              onChange={(_, on) => select(on ? [...ids, f.id] : ids.filter((x) => x !== f.id))}
                            />
                            <Button onClick={() => highlight(f.id)}>
                              {job && i === 0 ? 'Загружен сейчас' : `Файл ${i + 1}`}
                            </Button>
                          </Stack>
                          <Button
                            aria-label={`Воспроизвести ${baseName(f.path)}`}
                            onClick={() =>
                              void openReviewFile({ token: group.token, action: 'play', id: f.id }).catch((e) =>
                                setError(errorText(e)),
                              )
                            }
                          >
                            <Thumbnail url={f.thumbnail} />
                          </Button>
                          <Button
                            size="small"
                            startIcon={<PlayArrowIcon />}
                            onClick={() =>
                              void openReviewFile({ token: group.token, action: 'play', id: f.id }).catch((e) =>
                                setError(errorText(e)),
                              )
                            }
                          >
                            Воспроизвести
                          </Button>
                          <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                            {baseName(f.path)}
                          </Typography>
                          <Typography variant="caption">
                            {group.best === f.id ? 'Рекомендуется · ' : ''}
                            {focus === f.id
                              ? 'Выбран для сравнения'
                              : link
                                ? (link.kind === 'exact'
                                    ? 'Полное совпадение'
                                    : `${Number((link.degree * 100).toFixed(1))}% по кадрам`) +
                                  (link.mirrored ? ' · зеркально' : '')
                                : 'Нет прямого совпадения'}
                          </Typography>
                          <Button
                            size="small"
                            onClick={() =>
                              void openReviewFile({ token: group.token, action: 'show', id: f.id }).catch((e) =>
                                setError(errorText(e)),
                              )
                            }
                          >
                            Показать в папке
                          </Button>
                        </Stack>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {fields.map((k) => {
                  if (k === 'sympathy' && !sympathyField.visible) return null;
                  const initial =
                    k === 'modified'
                      ? localDate(file(k).modified)
                      : k === 'sympathy'
                        ? String(rating ?? '')
                        : display(file(k), k);
                  return (
                    <tr key={k}>
                      <th style={{ minWidth: 255 }}>
                        {labels[k]}
                        {k === 'sympathy' && (
                          <Button
                            size="small"
                            variant={!sources.sympathy && manual.sympathy === undefined ? 'outlined' : 'text'}
                            onClick={() => {
                              setSources({ ...sources, sympathy: 0 });
                              change(k);
                            }}
                          >
                            Максимальная · {max < 0 ? '—' : max}
                          </Button>
                        )}
                        {k !== 'version' && (
                          <OverrideField
                            enabled={manual[k] !== undefined}
                            label={labels[k]}
                            toggle={(on) => change(k, on ? initial : undefined)}
                          >
                            <TextField
                              size="small"
                              fullWidth
                              type={k === 'modified' ? 'datetime-local' : k === 'sympathy' ? 'number' : 'text'}
                              value={manual[k] ?? initial}
                              onChange={(e) => change(k, e.target.value)}
                              slotProps={{
                                htmlInput: {
                                  'aria-label': labels[k],
                                  ...(k === 'sympathy' ? { step: 0.1, min: 0, max: 10 } : {}),
                                },
                              }}
                            />
                            {k === 'folder' && (
                              <Button
                                onClick={() =>
                                  void pickFolder('Выберите папку', folder)
                                    .then((p) => p && change(k, p))
                                    .catch((e) => setError(errorText(e)))
                                }
                              >
                                …
                              </Button>
                            )}
                          </OverrideField>
                        )}
                      </th>
                      {group.files.map((f) => (
                        <td key={f.id} style={{ overflowWrap: 'anywhere' }}>
                          <label htmlFor={`${k}-${f.id}`}>
                            <Radio
                              id={`${k}-${f.id}`}
                              name={k}
                              checked={
                                (k !== 'version' || hasVersion) &&
                                manual[k] === undefined &&
                                !(k === 'sympathy' && !sources.sympathy) &&
                                file(k).id === f.id
                              }
                              disabled={!ids.includes(f.id)}
                              onChange={() => {
                                change(k);
                                setSources({ ...sources, [k]: f.id });
                              }}
                            />
                            {k === 'version' && <Chip size="small" sx={{ mr: 1 }} {...versionBadge(f.processing)} />}
                            {k === 'version' && f.duration !== null ? (
                              <>
                                {picture(f) && `${picture(f)} · `}Длительность{' '}
                                <Typography
                                  component="span"
                                  variant="inherit"
                                  color={durationColor(f.duration, durations)}
                                >
                                  {duration(f.duration)}
                                </Typography>
                                {' · '}
                                {sizeOf(f.size)}
                              </>
                            ) : (
                              display(f, k)
                            )}
                          </label>
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!!related?.length && (
            <Stack spacing={1}>
              <Typography variant="subtitle1">Связанные версии</Typography>
              {related.map((item) => (
                <Stack key={item.source} spacing={1}>
                  <Typography sx={{ overflowWrap: 'anywhere' }}>{item.source}</Typography>
                  <Stack direction="row">
                    <Button
                      onClick={() =>
                        void openReviewFile({ token: group.token, action: 'play', related: item }).catch((e) =>
                          setError(errorText(e)),
                        )
                      }
                    >
                      Play
                    </Button>
                    <Button
                      onClick={() =>
                        void openReviewFile({ token: group.token, action: 'show', related: item }).catch((e) =>
                          setError(errorText(e)),
                        )
                      }
                    >
                      Показать в папке
                    </Button>
                  </Stack>
                  <label>
                    Содержимое после объединения{' '}
                    <select
                      value={item.version}
                      onChange={(event) => {
                        const version = event.target.value;
                        setRelated(
                          related.map((x) =>
                            x.source === item.source || x.version === item.source ? { ...x, version } : x,
                          ),
                        );
                      }}
                    >
                      {related
                        .filter((x) => x.version === x.source || x.source === item.source)
                        .map((x) => (
                          <option key={x.source} value={x.source}>
                            {x.source === item.source ? 'Сохранить отдельно' : x.source}
                          </option>
                        ))}
                    </select>
                  </label>
                  {item.version === item.source && (
                    <TextField
                      size="small"
                      label={`${name}_censored · суффикс`}
                      value={item.suffix}
                      onChange={(event) =>
                        setRelated(related.map((x) => (x === item ? { ...x, suffix: event.target.value } : x)))
                      }
                    />
                  )}
                </Stack>
              ))}
            </Stack>
          )}
          {!hasVersion ? (
            <Alert severity="info">Выберите версию видео для объединения.</Alert>
          ) : (
            <Alert severity="info" sx={{ overflowWrap: 'anywhere' }}>
              {target} · {asDate(modified)}
              {sympathyField.visible && ` · Симпатия ${sympathy ?? '—'}`}
              <br />
              Версия из {version.path}.{' '}
              {included.length < chosen.length
                ? 'У некоторых файлов остаются копии. Их история и оценки сохранятся отдельно.'
                : 'История просмотров и источники объединятся.'}
            </Alert>
          )}
          {external && (
            <Alert severity="warning">
              Внешний результат останется вне архива. Для сохранения в архиве выберите папку библиотеки.
            </Alert>
          )}
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={() => (job ? void submit('leave') : close())}>
          Пока что оставить
        </Button>
        {!exact && (
          <Button disabled={busy || ids.length < 2} onClick={() => void submit('exclude')}>
            Не дубликаты
          </Button>
        )}
        <Button
          variant="contained"
          disabled={busy || !related || ids.length < 2 || invalid}
          onClick={() => void submit('merge')}
        >
          Объединить
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export function QueueDuplicates({ job, message, exact }: { job: number; message: number; exact: boolean }) {
  const [group, set] = useState<Cluster>();
  const [error, fail] = useState('');
  const [busy, wait] = useState(false);
  const pending = useContext(Pending).filter((item) => item.job_id === job);
  if (pending.length)
    return (
      <>
        {pending.map((item) => (
          <Recovery key={item.id} item={item} />
        ))}
      </>
    );
  async function open(action: 'merge' | 'leave' | 'exclude') {
    wait(true);
    fail('');
    try {
      if (action === 'leave') {
        await decide({ action, token: '', ids: [], sources: {}, job_id: job, message_id: message });
        return;
      }
      const [first] = (await searchFiles({ job_id: job, scope: 'archive', folders: [], section: 'files' })).groups;
      if (!first) throw new Error('Совпадений больше нет. Закройте сообщение кнопкой «Пока что оставить».');
      if (action === 'exclude' && first.files.length === 2)
        await decide({ action, token: first.token, ids: first.files.map((f) => f.id), sources: {}, job_id: job });
      else set(first);
    } catch (e) {
      fail(errorText(e));
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <Typography variant="caption">{exact ? 'Полное совпадение' : 'Совпадение по кадрам'}</Typography>
      <Button size="small" disabled={busy} onClick={() => void open('merge')}>
        Объединить…
      </Button>
      {!exact && (
        <Button size="small" disabled={busy} onClick={() => void open('exclude')}>
          Не дубликаты
        </Button>
      )}
      <Button size="small" disabled={busy} onClick={() => void open('leave')}>
        Пока что оставить
      </Button>
      {error && <Alert severity="error">{error}</Alert>}
      {group && <DuplicateReview group={group} job={job} close={() => set(undefined)} refresh={() => set(undefined)} />}
    </>
  );
}
