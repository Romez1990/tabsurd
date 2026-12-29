import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import MoreHorizIcon from '@mui/icons-material/MoreHoriz';
import QueueMusicIcon from '@mui/icons-material/QueueMusic';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { pickFolder } from '@/entities/download';
import {
  editPlaybackQueue,
  type PlaybackQueue,
  type QueueCommand,
  type QueueSource,
  queueEvents,
  queuePositions,
  readPlaybackQueue,
} from '@/entities/watch';
import { appendPlayback, errorText, type PlaybackAction } from '@/shared/lib';
import { DragHandle, SortableItem, SortableList } from '@/shared/sortable';
import { SidePanel } from './PlayerPanel';
import { ModeButtons, QueueModes } from './QueueModes';

type Rows = NonNullable<PlaybackQueue['entries']>;
type Position = NonNullable<QueueSource['anchor']>;
const name = (path: string) => path.split(/[\\/]/).pop() || path;
const label = (source: QueueSource) =>
  source.kind === 'folder' ? name(source.request) : source.kind === 'watch' ? 'Статистика' : 'Поиск';
const batch = 100;

export function QueueHost({
  width,
  onResize,
  children,
  controls,
  hidden,
}: {
  width: number;
  onResize: (width: number) => void;
  children: ReactNode;
  controls: ReactNode;
  hidden: boolean;
}) {
  const [snapshot, setSnapshot] = useState<PlaybackQueue>();
  const [open, setOpen] = useState(false);
  const [extra, setExtra] = useState<{ top: number; left: number; run: PlaybackAction }>();
  const [context, setContext] = useState<typeof queueEvents.context>();
  const [page, setPage] = useState(queueEvents.page);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const sequence = useRef(0);
  const accept = useCallback((next: PlaybackQueue) => {
    setSnapshot((old) => (old && old.revision >= next.revision ? old : next));
  }, []);
  const act = useCallback(
    async (command: QueueCommand) => {
      setContext(undefined);
      sequence.current++;
      try {
        accept(await editPlaybackQueue(command));
        if (command.action === 'source') setMessage('Источник продолжения изменён');
        if (command.action === 'append') setMessage('Видео добавлено в очередь воспроизведения');
      } catch (e) {
        setError(errorText(e));
        void readPlaybackQueue()
          .then(accept)
          .catch(() => {});
      }
    },
    [accept],
  );
  useEffect(() => {
    let alive = true;
    let timer: number;
    const poll = async () => {
      const token = sequence.current;
      try {
        const next = await readPlaybackQueue();
        if (alive && token === sequence.current) accept(next);
      } catch (e) {
        if (alive && open) setError(errorText(e));
      } finally {
        if (alive) timer = window.setTimeout(poll, open || !hidden ? 1000 : 5000);
      }
    };
    void poll();
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [open, accept, hidden]);
  useEffect(() => {
    const show = () => setOpen(true);
    const append = (event: Event) => {
      const run = (event as CustomEvent<PlaybackAction>).detail;
      void run()
        .then(() => {
          setMessage('Видео добавлено в очередь воспроизведения');
          return readPlaybackQueue();
        })
        .then(accept)
        .catch((e) => setError(errorText(e)));
    };
    const extraMenu = (event: Event) => setExtra((event as CustomEvent).detail);
    window.addEventListener('tabsurd:append-playback', append);
    window.addEventListener('tabsurd:playback-menu', extraMenu);
    const menu = () => setContext(queueEvents.context);
    const change = () => setPage(queueEvents.page);
    const source = () => {
      if (queueEvents.page) void act({ action: 'source', source: queueEvents.page, entry_id: '' });
    };
    queueEvents.addEventListener('show', show);
    queueEvents.addEventListener('context', menu);
    queueEvents.addEventListener('page', change);
    queueEvents.addEventListener('source', source);
    change();
    return () => {
      window.removeEventListener('tabsurd:append-playback', append);
      window.removeEventListener('tabsurd:playback-menu', extraMenu);
      queueEvents.removeEventListener('show', show);
      queueEvents.removeEventListener('context', menu);
      queueEvents.removeEventListener('page', change);
      queueEvents.removeEventListener('source', source);
    };
  }, [act, accept]);
  const close = () => setOpen(false);
  return (
    <QueueModes.Provider value={{ snapshot, act }}>
      {open ? (
        <SidePanel width={width} onResize={onResize} onCollapse={close}>
          <QueueView snapshot={snapshot} page={page} act={act} close={close} report={setError}>
            {controls}
          </QueueView>
        </SidePanel>
      ) : (
        children
      )}
      {hidden && !open && (snapshot?.entries?.length || snapshot?.source) ? (
        <Button
          variant="contained"
          startIcon={<QueueMusicIcon />}
          sx={{ position: 'fixed', right: 16, bottom: 72, zIndex: 1100 }}
          onClick={() => setOpen(true)}
        >
          Очередь воспроизведения
        </Button>
      ) : null}
      {extra && (
        <Menu
          open
          anchorReference="anchorPosition"
          anchorPosition={{ top: extra.top, left: extra.left }}
          onClose={() => setExtra(undefined)}
        >
          <MenuItem
            onClick={() => {
              setExtra(undefined);
              appendPlayback(extra.run);
            }}
          >
            Добавить в очередь воспроизведения
          </MenuItem>
        </Menu>
      )}
      {context && (
        <Menu
          open
          anchorReference="anchorPosition"
          anchorPosition={{ top: context.top, left: context.left }}
          onClose={() => setContext(undefined)}
        >
          <MenuItem onClick={() => void act({ action: 'append', file_id: context.fileId, entry_id: '' })}>
            Добавить в очередь воспроизведения
          </MenuItem>
          {context.source && (
            <MenuItem
              onClick={() =>
                void act({ action: 'source', source: context.source, file_id: context.fileId, entry_id: '' })
              }
            >
              Продолжать после этого видео
            </MenuItem>
          )}
        </Menu>
      )}
      <Snackbar
        open={!!message}
        autoHideDuration={3500}
        message={message}
        onClose={() => setMessage('')}
        action={
          <Button
            color="inherit"
            onClick={() => {
              setOpen(true);
              setMessage('');
            }}
          >
            Открыть очередь
          </Button>
        }
      />
      <Snackbar open={!!error} autoHideDuration={5000} onClose={() => setError('')}>
        <Alert severity="error" onClose={() => setError('')}>
          {error}
        </Alert>
      </Snackbar>
    </QueueModes.Provider>
  );
}

function QueueView({
  snapshot,
  page,
  act,
  close,
  report,
  children,
}: {
  snapshot: PlaybackQueue | undefined;
  page: QueueSource | null | undefined;
  act: (command: QueueCommand) => Promise<void>;
  close: () => void;
  report: (text: string) => void;
  children: ReactNode;
}) {
  const [held, setHeld] = useState<Rows | null>(null);
  const [menu, setMenu] = useState<{ element: HTMLElement; id: string } | null>(null);
  const [sourceMenu, setSourceMenu] = useState<HTMLElement | null>(null);
  const [positions, setPositions] = useState<Position[] | null>(null);
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(batch);
  const [first, setFirst] = useState(0);
  const picking = useRef(false);
  const currentRef = useRef<HTMLButtonElement>(null);
  const [jump, setJump] = useState(true);
  const rows = held ?? snapshot?.entries ?? [];
  const real = rows.filter((row) => !row.virtual);
  const index = real.findIndex((row) => row.entry_id === snapshot?.current);
  const current = real[index];
  const source = snapshot?.source;
  useEffect(() => {
    if (!jump || !snapshot || positions) return;
    if (index >= limit || (index >= 0 && index < first)) {
      setFirst(Math.max(0, index - batch));
      setLimit(index + batch);
      return;
    }
    currentRef.current?.scrollIntoView({ block: 'center' });
    setJump(false);
  }, [jump, index, first, limit, snapshot, positions]);
  const start = Math.min(first, Math.max(0, rows.length - batch));
  const visible = rows.slice(start, limit);
  function move(id: string, to: number) {
    const rest = real.filter((row) => row.entry_id !== id);
    const at = Math.max(0, Math.min(to, rest.length));
    void act({ action: 'move', entry_id: id, left: rest[at - 1]?.entry_id ?? null, right: rest[at]?.entry_id ?? null });
    setMenu(null);
  }
  function choose(next: QueueSource) {
    setSourceMenu(null);
    setPositions(null);
    setSearch('');
    void act({ action: 'source', source: next, entry_id: '' });
  }
  async function pick() {
    if (picking.current) return;
    picking.current = true;
    setSourceMenu(null);
    try {
      const folder = await pickFolder('Выберите папку для продолжения');
      if (folder) choose({ kind: 'folder', request: folder, skipped: [] });
    } catch (e) {
      report(errorText(e));
    } finally {
      picking.current = false;
    }
  }
  const anchor = source?.anchor;
  const filtered = positions?.filter((item) => name(item.path).toLowerCase().includes(search.toLowerCase()));
  return (
    <Stack
      spacing={1}
      sx={{ height: '100%', minHeight: 0 }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && (held || menu || sourceMenu || positions)) {
          if (held) return;
          event.stopPropagation();
          setMenu(null);
          setSourceMenu(null);
          if (positions && !menu && !sourceMenu) setPositions(null);
        }
      }}
      data-queue-drag={held ? 'true' : 'false'}
    >
      <Stack direction="row" sx={{ alignItems: 'center' }}>
        <IconButton aria-label="Назад" onClick={() => (positions ? setPositions(null) : close())}>
          <ArrowBackIcon />
        </IconButton>
        <Typography variant="subtitle1" sx={{ flex: 1 }}>
          Очередь воспроизведения
        </Typography>
        <Typography variant="body2">
          {index + 1} / {real.length}
        </Typography>
      </Stack>
      {children}
      <Stack direction="row" spacing={1}>
        <ModeButtons />
        <Button disabled={index <= 0} onClick={() => void act({ action: 'previous', entry_id: '' })}>
          Назад
        </Button>
        <Button disabled={index + 1 >= rows.length} onClick={() => void act({ action: 'next', entry_id: '' })}>
          Дальше
        </Button>
      </Stack>
      {snapshot?.notice && (
        <Alert
          severity="info"
          action={
            snapshot.can_undo ? (
              <Button onClick={() => void act({ action: 'undo', entry_id: '', revision: snapshot.revision })}>
                Отменить
              </Button>
            ) : null
          }
        >
          {snapshot.notice}
        </Alert>
      )}
      <Button sx={{ justifyContent: 'start' }} onClick={(event) => setSourceMenu(event.currentTarget)}>
        Продолжать из · {source ? label(source) : 'Выбрать источник'} ▾
      </Button>
      <Menu open={!!sourceMenu} anchorEl={sourceMenu} onClose={() => setSourceMenu(null)}>
        {current && (
          <MenuItem
            onClick={() => choose({ kind: 'folder', request: current.path.replace(/[\\/][^\\/]+$/, ''), skipped: [] })}
          >
            Папка текущего видео
          </MenuItem>
        )}
        <MenuItem onClick={() => void pick()}>Выбрать папку…</MenuItem>
        {page && <MenuItem onClick={() => choose(page)}>Текущая страница · {label(page)}</MenuItem>}
        {snapshot?.recent?.map((item) => (
          <MenuItem
            key={item.kind + item.request}
            title={item.request}
            onClick={() => choose({ ...item, anchor: null })}
          >
            {label(item)} · {item.anchor ? name(item.anchor.path) : item.request.slice(0, 35)}
          </MenuItem>
        ))}
        {source && (
          <MenuItem
            onClick={() => {
              setSourceMenu(null);
              void queuePositions()
                .then(setPositions)
                .catch((e) => report(errorText(e)));
            }}
          >
            Выбрать позицию продолжения…
          </MenuItem>
        )}
      </Menu>
      {source && (
        <Typography variant="body2" noWrap title={anchor?.path}>
          {anchor
            ? `После ${name(anchor.path)}`
            : rows.some((row) => row.virtual)
              ? 'С начала списка'
              : 'Нет доступных видео'}
        </Typography>
      )}
      {filtered ? (
        <TextField size="small" label="Поиск по источнику" value={search} onChange={(e) => setSearch(e.target.value)} />
      ) : (
        <Button size="small" disabled={!current} onClick={() => setJump(true)}>
          К текущему
        </Button>
      )}
      <Box
        sx={{ overflowY: 'auto', minHeight: 0, flex: 1 }}
        onScroll={(event) => {
          const box = event.currentTarget;
          if (box.scrollHeight - box.scrollTop - box.clientHeight < 120 && limit < (filtered ?? rows).length)
            setLimit((n) => n + batch);
        }}
      >
        {filtered ? (
          filtered.slice(0, limit).map((item) => (
            <Button key={item.key} fullWidth onClick={() => source && choose({ ...source, anchor: item })}>
              {name(item.path)}
            </Button>
          ))
        ) : (
          <>
            {start > 0 && (
              <Button onClick={() => setFirst(Math.max(0, start - batch))}>Показать предыдущие записи</Button>
            )}
            <SortableList
              ids={visible.map((row) => row.entry_id!)}
              onDragging={(dragging) => setHeld(dragging ? rows : null)}
              onMove={({ id, to }) => move(id, start + to)}
            >
              {visible.map((row, i) => {
                const id = row.entry_id!;
                const selected = id === snapshot?.current;
                return (
                  <Box key={id}>
                    {start + i === real.length && <Typography variant="overline">Автоматически дальше</Typography>}
                    <SortableItem id={id}>
                      {(handle) => (
                        <Stack
                          direction="row"
                          sx={{
                            alignItems: 'center',
                            opacity: row.virtual ? 0.58 : 1,
                            bgcolor: selected ? 'action.selected' : 'background.paper',
                          }}
                        >
                          <DragHandle handle={handle} />
                          <Button
                            ref={selected ? currentRef : null}
                            aria-current={selected}
                            title={row.path}
                            sx={{ minWidth: 0, flex: 1, justifyContent: 'start' }}
                            onClick={() => void act({ action: 'play', entry_id: id })}
                          >
                            <Typography noWrap variant="body2">
                              {name(row.path)}
                            </Typography>
                          </Button>
                          <IconButton aria-label="Действия" onClick={(e) => setMenu({ element: e.currentTarget, id })}>
                            <MoreHorizIcon />
                          </IconButton>
                        </Stack>
                      )}
                    </SortableItem>
                  </Box>
                );
              })}
            </SortableList>
          </>
        )}
      </Box>
      {menu && (
        <Menu open anchorEl={menu.element} onClose={() => setMenu(null)}>
          <MenuItem
            disabled={!current || menu.id === current.entry_id}
            onClick={() =>
              move(
                menu.id,
                real.filter((row) => row.entry_id !== menu.id).findIndex((row) => row.entry_id === current?.entry_id) +
                  1,
              )
            }
          >
            Поставить следующим
          </MenuItem>
          <MenuItem onClick={() => move(menu.id, 0)}>Переместить в начало</MenuItem>
          <MenuItem onClick={() => move(menu.id, real.length)}>Переместить в конец</MenuItem>
          <MenuItem
            onClick={() => {
              void act({ action: 'remove', entry_id: menu.id });
              setMenu(null);
            }}
          >
            Удалить из очереди
          </MenuItem>
        </Menu>
      )}
    </Stack>
  );
}
