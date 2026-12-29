import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  MenuItem,
  Stack,
  TextField,
} from '@mui/material';
import { useCallback, useEffect, useRef, useState } from 'react';
import { pickFolder } from '@/entities/download';
import { errorText, playbackMenu } from '@/shared/lib';
import { AsyncButton, Thumbnail, usePaging, withPageSize } from '@/shared/ui';
import {
  asDate,
  type Cluster,
  DuplicateReview,
  decide,
  openReviewFile,
  quality,
  type Results,
  type Search,
  searchFiles,
  sizeOf,
} from '@/widgets/duplicate-review';

const sorts = [
  'Освобождаемое место',
  'Количество файлов',
  'Дата изменения',
  'Совпадение',
  'Имя',
  'Модель',
  'Длительность',
  'Общий размер',
  'Разница разрешений',
];
function metric(g: Cluster, sort: number) {
  const f = g.files;
  const r = f.map((x) => x.resolution);
  return (
    [
      g.savings,
      f.length,
      Number(g.date),
      g.degree,
      f[0]?.path ?? '',
      f[0]?.model ?? '',
      Math.max(...f.map((x) => x.duration ?? 0)),
      f.reduce((n, x) => n + x.size, 0),
      Math.max(...r) - Math.min(...r),
    ][sort] ?? 0
  );
}
function groupKey(group: Cluster) {
  return group.files
    .map((file) => file.id)
    .sort((a, b) => a - b)
    .join(',');
}

function hasSearch(params: URLSearchParams) {
  return params.size > 0;
}

function searchScope(params: URLSearchParams): Search['scope'] {
  const scope = params.get('scope');
  return scope === 'inside' || scope === 'against' ? scope : 'archive';
}

export function FileCopies({ section }: { section: Search['section'] }) {
  const [params, set] = useState(() => new URLSearchParams(location.hash.split('?')[1]));
  const pathname = useRef(location.hash.split('?')[0]);
  const request = useRef(0);
  const [submitted, markSubmitted] = useState(() => hasSearch(params));
  const [data, show] = useState<Results>();
  const [group, open] = useState<Cluster>();
  const [error, fail] = useState('');
  const [busy, wait] = useState(false);
  const get = (k: string) => params.get(k) ?? '';
  function update(k: string, v: string, submit = false) {
    const p = new URLSearchParams(params);
    p.set(k, v);
    if (k !== 'page') p.set('page', '1');
    if (submitted || submit) {
      for (const [key, value] of Object.entries({ scope: 'archive', sort: '0', asc: '0' })) {
        if (!p.has(key)) p.set(key, value);
      }
      markSubmitted(true);
      history.replaceState(history.state, '', withPageSize(`${location.hash.split('?')[0]}?${p}`, location.hash));
    }
    set(p);
    return p;
  }
  const scope = searchScope(params);
  const paths = get('folders');
  async function addFolder() {
    try {
      const folder = await pickFolder('Выберите папку для поиска дубликатов');
      if (!folder) return;
      const folders = paths
        .split('\n')
        .map((path) => path.trim())
        .filter(Boolean);
      update('folders', [...new Set([...folders, folder])].join('\n'));
    } catch (e) {
      fail(errorText(e));
    }
  }

  async function openFile(token: string, id: number, action: 'play' | 'show', seconds?: number) {
    try {
      await openReviewFile({ token, id, action, seconds: seconds ?? null });
    } catch (e) {
      fail(errorText(e));
    }
  }
  const load = useCallback(
    async (address: URLSearchParams) => {
      const current = ++request.current;
      const scope = searchScope(address);
      wait(true);
      fail('');
      open(undefined);
      try {
        const folders =
          scope === 'archive'
            ? []
            : (address.get('folders') ?? '')
                .split('\n')
                .map((path) => path.trim())
                .filter(Boolean);
        if (scope !== 'archive' && !folders.length) throw Error('Укажите папку для поиска');
        const result = await searchFiles({ section, scope, folders });
        if (request.current === current) show(result);
      } catch (e) {
        if (request.current === current) fail(errorText(e));
      } finally {
        if (request.current === current) wait(false);
      }
    },
    [section],
  );
  useEffect(() => {
    function restore() {
      const [path, search] = location.hash.split('?');
      if (path !== pathname.current) return;
      const address = new URLSearchParams(search);
      set(address);
      const active = hasSearch(address);
      markSubmitted(active);
      if (active) {
        void load(address);
      } else {
        request.current += 1;
        show(undefined);
        open(undefined);
        fail('');
        wait(false);
      }
    }
    restore();
    window.addEventListener('hashchange', restore);
    return () => {
      request.current += 1;
      window.removeEventListener('hashchange', restore);
    };
  }, [load]);
  const sort = Number(get('sort'));
  const query = get('q').toLowerCase();
  const kind = get('kind');
  const mirrored = get('mirrored');
  const diskOf = (path: string) => path.match(/^[a-z]:/i)?.[0].toUpperCase() ?? '';
  const disks = [...new Set(data?.groups.flatMap((g) => g.files.map((f) => diskOf(f.path)).filter(Boolean)))].sort();
  const matchFile = (f: Cluster['files'][number]) =>
    `${f.path} ${f.model ?? ''}`.toLowerCase().includes(query) &&
    (!get('disk') || diskOf(f.path) === get('disk')) &&
    (!get('library') || f.library === get('library')) &&
    (!get('flat') || f.flat === (get('flat') === 'yes')) &&
    (f.duration ?? 0) >= Number(get('duration')) &&
    f.fps >= Number(get('fps')) &&
    f.resolution >= Number(get('resolution')) &&
    f.instances >= Number(get('instances'));
  const model = get('model');
  function matchModel(g: Cluster) {
    const models = g.files.map((f) => (f.model ?? '').toLowerCase());
    if (model === 'same') return models.every((m) => m && m === models[0]);
    if (model === 'different') return new Set(models.filter(Boolean)).size > 1;
    if (model === 'missing') return models.includes('');
    return true;
  }
  const rows = (data?.groups ?? [])
    .filter(
      (g) =>
        g.files.some(matchFile) &&
        matchModel(g) &&
        (!mirrored || g.links.some((link) => link.mirrored === (mirrored === 'yes'))) &&
        (!kind ||
          (kind === 'many'
            ? g.files.length >= 3
            : g.links.some((l) => (kind === 'mirror' ? l.mirrored : l.kind === kind)))),
    )
    .sort((a, b) => {
      const x = metric(a, sort),
        y = metric(b, sort);
      return (get('asc') === '1' ? 1 : -1) * (typeof x === 'number' ? x - Number(y) : x.localeCompare(String(y), 'ru'));
    });
  const { visible, footer, view, cardSize } = usePaging(rows, {
    enabled: submitted && hasSearch(new URLSearchParams(location.hash.split('?')[1])),
    views: true,
    position: {
      attribute: 'data-duplicate-group',
      key: groupKey,
      filters: [...params]
        .filter(([key]) => key !== 'page')
        .map(([key, value]) => `${key}=${value}`)
        .join('&'),
    },
    page: Math.max(1, Number(get('page')) || 1),
    onPageChange: (p) => update('page', String(p)),
  });
  async function undo(g: Cluster) {
    if (!confirm('Снова учитывать эту пару при поиске?')) return;
    try {
      await decide({ action: 'undo', token: g.token, ids: g.files.map((f) => f.id), sources: {} });
      await load(params);
    } catch (e) {
      fail(errorText(e));
    }
  }
  return (
    <Stack spacing={1}>
      <TextField
        select
        label="Область поиска"
        disabled={busy}
        value={scope}
        onChange={(e) => update('scope', e.target.value)}
      >
        <MenuItem value="archive">Весь архив</MenuItem>
        <MenuItem value="inside">Внутри выбранных папок</MenuItem>
        <MenuItem value="against">Выбранные папки и остальной архив</MenuItem>
      </TextField>
      {scope !== 'archive' && (
        <>
          <TextField
            multiline
            disabled={busy}
            label="Пути к папкам, каждый с новой строки"
            value={paths}
            onChange={(e) => update('folders', e.target.value)}
          />
          <AsyncButton disabled={busy} onClick={() => addFolder()}>
            Добавить папку…
          </AsyncButton>
        </>
      )}
      <TextField label="Имя, путь или модель" value={get('q')} onChange={(e) => update('q', e.target.value)} />
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
        <TextField select label="Диск" value={get('disk')} onChange={(e) => update('disk', e.target.value)}>
          <MenuItem value="">Все</MenuItem>
          {[...new Set([...disks, get('disk')].filter(Boolean))].map((disk) => (
            <MenuItem key={disk} value={disk}>
              {disk}
            </MenuItem>
          ))}
        </TextField>
        <TextField select label="Тип библиотеки" value={get('flat')} onChange={(e) => update('flat', e.target.value)}>
          <MenuItem value="">Все</MenuItem>
          <MenuItem value="yes">Плоская</MenuItem>
          <MenuItem value="no">Обычная</MenuItem>
        </TextField>
        <TextField select label="Модели" value={model} onChange={(e) => update('model', e.target.value)}>
          <MenuItem value="">Все</MenuItem>
          <MenuItem value="same">Одна и та же</MenuItem>
          <MenuItem value="different">Разные</MenuItem>
          <MenuItem value="missing">Указаны не у всех</MenuItem>
        </TextField>
        <TextField
          select
          sx={{ minWidth: 180 }}
          label="Библиотека"
          value={get('library')}
          onChange={(e) => update('library', e.target.value)}
        >
          <MenuItem value="">Все</MenuItem>
          {data?.libraries.map((l) => (
            <MenuItem key={l} value={l}>
              {l}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          sx={{ minWidth: 180 }}
          label="Совпадения"
          value={kind}
          onChange={(e) => update('kind', e.target.value)}
        >
          {Object.entries({
            '': 'Все',
            ...(section === 'fragments'
              ? { part: 'Часть видео', piece: 'Общий фрагмент' }
              : { exact: 'Полные', copy: 'По кадрам', many: 'От трёх файлов' }),
            ...(kind === 'mirror' ? { mirror: 'Зеркальные' } : {}),
          }).map(([v, l]) => (
            <MenuItem key={v} value={v}>
              {l}
            </MenuItem>
          ))}
        </TextField>
        {section !== 'not-duplicates' && (
          <TextField select label="Зеркальность" value={mirrored} onChange={(e) => update('mirrored', e.target.value)}>
            <MenuItem value="">Любая</MenuItem>
            <MenuItem value="yes">Зеркальные</MenuItem>
            <MenuItem value="no">Прямые</MenuItem>
          </TextField>
        )}
        {Object.entries({
          duration: 'Длительность от, с',
          fps: 'FPS от',
          resolution: 'Разрешение от',
          instances: 'Экземпляров от',
        }).map(([k, l]) => (
          <TextField key={k} type="number" label={l} value={get(k)} onChange={(e) => update(k, e.target.value)} />
        ))}
        <TextField select label="Сортировка" value={sort} onChange={(e) => update('sort', e.target.value)}>
          {sorts.map((s, i) => (
            <MenuItem key={s} value={i}>
              {s}
            </MenuItem>
          ))}
        </TextField>
        <Button onClick={() => update('asc', get('asc') === '1' ? '0' : '1')}>
          {get('asc') === '1' ? 'По возрастанию' : 'По убыванию'}
        </Button>
        <AsyncButton disabled={busy} variant="contained" onClick={() => load(update('page', '1', true))}>
          Найти дубликаты
        </AsyncButton>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
      {data?.warnings.map((w) => (
        <Alert severity="warning" key={w}>
          {w}
        </Alert>
      ))}
      {data && !rows.length && 'Совпадений нет'}
      {visible.map((g) => (
        <Accordion defaultExpanded key={groupKey(g)} data-duplicate-group={groupKey(g)}>
          <AccordionSummary>
            {g.files.length} · {sizeOf(g.savings)} · {Math.round(g.degree * 100)}% · {asDate(g.date)}
          </AccordionSummary>
          <AccordionDetails>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: view === 'grid' ? `repeat(auto-fill,minmax(${cardSize}px,1fr))` : '1fr',
                gap: 1,
              }}
            >
              {g.files.map((f) => (
                <Stack
                  key={f.id}
                  direction={view === 'grid' ? 'column' : 'row'}
                  spacing={1}
                  sx={{
                    overflowWrap: 'anywhere',
                    bgcolor:
                      (query ||
                        get('disk') ||
                        get('library') ||
                        get('flat') ||
                        get('duration') ||
                        get('fps') ||
                        get('resolution') ||
                        get('instances')) &&
                      matchFile(f)
                        ? 'action.selected'
                        : undefined,
                  }}
                >
                  <Box sx={{ width: view === 'grid' ? '100%' : 120 }}>
                    <AsyncButton
                      aria-label="Воспроизвести видео"
                      onContextMenu={(event) =>
                        playbackMenu(event, () =>
                          openReviewFile({ token: g.token, id: f.id, action: 'play', seconds: null }, true),
                        )
                      }
                      onClick={() => openFile(g.token, f.id, 'play')}
                      sx={{ width: '100%', p: 0 }}
                    >
                      <Thumbnail url={f.thumbnail} fluid={view === 'grid'} />
                    </AsyncButton>
                  </Box>
                  <div>
                    {f.path}
                    <br />
                    {quality(f)}
                    <Stack direction="row">
                      <AsyncButton
                        onContextMenu={(event) =>
                          playbackMenu(event, () =>
                            openReviewFile({ token: g.token, id: f.id, action: 'play', seconds: null }, true),
                          )
                        }
                        onClick={() => openFile(g.token, f.id, 'play')}
                      >
                        Play
                      </AsyncButton>
                      <AsyncButton onClick={() => openFile(g.token, f.id, 'show')}>Показать в папке</AsyncButton>
                    </Stack>
                  </div>
                </Stack>
              ))}
            </Box>
            {section === 'fragments' &&
              g.links.map((link) => (
                <Stack direction="row" sx={{ alignItems: 'center' }} spacing={1} key={`${link.first}:${link.second}`}>
                  <span>
                    {Math.round(link.degree * 100)}%{link.mirrored ? ' · зеркально' : ''}
                  </span>
                  {(
                    [
                      [link.first, link.start],
                      [link.second, link.other],
                    ] as const
                  ).map(([id, start]) => (
                    <AsyncButton key={id} onClick={() => openFile(g.token, id, 'play', Math.max(0, start))}>
                      {Math.max(0, start)}–{Math.max(0, start + link.length - 1)} с
                    </AsyncButton>
                  ))}
                </Stack>
              ))}
            {section === 'not-duplicates' ? (
              <AsyncButton onClick={() => undo(g)}>Отменить решение</AsyncButton>
            ) : (
              <Button onClick={() => open(g)}>Разобрать</Button>
            )}
          </AccordionDetails>
        </Accordion>
      ))}
      {footer}
      {group && <DuplicateReview group={group} close={() => open(undefined)} refresh={() => void load(params)} />}
    </Stack>
  );
}
