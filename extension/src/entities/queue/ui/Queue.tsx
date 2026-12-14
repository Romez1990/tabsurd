import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import { createContext, type DragEvent, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { connectedClient, type LocalServiceSchemas, serviceErrorText } from '@/shared/api';
import { DragHandle } from '@/shared/drag-handle';
import type { DragHandleProps } from '@/shared/sortable';
import { QUEUE_FILTERS } from '../model/address';
import { empty, type Selection, select } from '../model/selection';

type Kind = 'jobs' | 'groups';
type Request = LocalServiceSchemas['Arrangement'];
type Draft = { patch: LocalServiceSchemas['Edit']; sources: Record<number, string>; target: Selection };
interface Controls {
  filters: string;
  revision: unknown;
  draft: Draft | null;
  saveDraft: (patch: Draft['patch'], sources: Draft['sources'], change: boolean) => void;
  finish: (failed: number[]) => void;

  pause: (kind: Kind, ids: number[], paused: boolean) => void;

  edit: (kind: Kind, id: number) => void;
  selection: Selection;
  batch: (kind: Kind, id: number) => number[];
  send: (body: Request) => void;
  drag: (event: DragEvent, kind: Kind, id: number) => void;
  queue: 'downloads' | 'recompress';
}
const Context = createContext<Controls | null>(null);
export function useSelection() {
  return useContext(Context);
}

/** Only the handle starts a drag. Retain the sortable keyboard sensor. */
export function QueueGrip({ handle, kind, id }: { handle: DragHandleProps; kind: Kind; id: number }) {
  const selection = useSelection();
  return (
    <Box
      draggable
      onPointerDownCapture={(e) => {
        if (e.pointerType === 'mouse') e.stopPropagation();
      }}
      onDragStart={(event) => selection?.drag(event, kind, id)}
      sx={{ cursor: 'grab' }}
    >
      <DragHandle handle={handle} />
    </Box>
  );
}

interface Props {
  revision: unknown;
  editor: (target: Selection, close: () => void) => ReactNode;
  queue: Controls['queue'];
  filters: string;
  page: number;
  run: (action: () => Promise<void>) => void;
  hold: (on: boolean) => void;
  children: ReactNode;
  controls: ReactNode;
}

/** Selection survives paging, but a range belongs to one visible window. */
export function Queue({ revision, editor, queue, filters, page, run, hold, children, controls }: Props) {
  const [draft, store] = useState<Draft | null>(null);
  const [changing, setChanging] = useState(false);
  const [resuming, resume] = useState(false);
  const [editing, setEditing] = useState<Selection | null>(null);
  const [saved, setSaved] = useState({ filters, page, value: empty });
  const selection =
    saved.filters === filters && saved.page === page
      ? saved.value
      : { groups: saved.value.groups, jobs: saved.value.jobs };
  useEffect(() => {
    if (revision === null) return;
    const { groups, jobs } = saved.value;
    if (!groups.length && !jobs.length) return;
    let active = true;
    async function reconcile() {
      const client = await connectedClient();
      if (!client || !active) return;
      const { data } = await client.POST('/api/{queue}/selection', {
        params: { path: { queue } },
        body: { locate: false, groups, jobs, filters: QUEUE_FILTERS.filter((f) => filters.split(',').includes(f)) },
      });
      if (!active || !data) return;
      if (
        groups.length !== data.groups.length ||
        jobs.length !== data.jobs.length ||
        saved.filters !== filters ||
        saved.page !== page
      )
        setSaved((prev) => (prev === saved ? { filters, page, value: data } : prev));
    }
    void reconcile().catch(() => {
      /* Keep the last confirmed selection while disconnected. */
    });
    return () => {
      active = false;
    };
  }, [revision, saved, filters, page, queue]);
  const save = (value: Selection) => setSaved({ filters, page, value });
  const active = useRef<{ kind: Kind; ids: number[] } | null>(null);
  const [indicator, mark] = useState<{ x: number; y: number; width: number; text: string } | null>(null);
  const edit = (kind: Kind, id: number) => {
    resume(false);
    setEditing({ ...empty, [kind]: batch(kind, id) });
  };
  function saveDraft(patch: Draft['patch'], sources: Draft['sources'], change: boolean) {
    if (!editing || (draft && !resuming && !window.confirm('Заменить сохранённый черновик?'))) return;
    store({ patch, sources, target: editing });
    setChanging(change);
    setEditing(null);
    if (change) save(editing);
  }
  function reopen(revert: boolean) {
    if (!draft) return;
    const kind = draft.target.groups.length ? 'groups' : 'jobs';
    const target = revert ? draft.target : { ...empty, [kind]: selection[kind] };
    if (!target[kind].length) return;
    if (!revert) store({ ...draft, target });
    save(target);
    setChanging(false);
    resume(true);
    setEditing(target);
  }
  function finish(failed: number[]) {
    if (resuming) store(null);
    if (failed.length && editing) {
      const target = { groups: [], jobs: failed };
      save(target);
      setEditing(target);
    } else {
      setEditing(null);
      clear();
    }
  }
  const pause = (kind: Kind, ids: number[], paused: boolean) =>
    run(async () => {
      const client = await connectedClient();
      if (!client) throw Error('Профиль не подключён к Tidy Reel');
      const failures: string[] = [];
      for (const id of ids) {
        try {
          const { response, error } =
            kind === 'groups'
              ? await client.POST('/api/{queue}/groups/{group_id}/pause', {
                  params: { path: { queue, group_id: id } },
                  body: { paused },
                })
              : await client.POST('/api/{queue}/jobs/{job_id}/pause', {
                  params: { path: { queue, job_id: id } },
                  body: { paused },
                });
          if (!response.ok) failures.push(`${id} · ${serviceErrorText(response.status, error)}`);
        } catch (e) {
          failures.push(`${id} · ${String(e)}`);
        }
      }
      if (failures.length) throw Error(failures.join('\n'));
    });
  const batch = (kind: Kind, id: number) => (selection[kind].includes(id) ? selection[kind] : [id]);
  const clear = () => save(empty);
  useEffect(() => {
    const dismissSelection = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSaved((prev) => ({ ...prev, value: empty }));
    };
    document.addEventListener('keydown', dismissSelection);
    return () => document.removeEventListener('keydown', dismissSelection);
  }, []);
  const send = (body: Request) =>
    run(async () => {
      const client = await connectedClient();
      if (!client) throw new Error('Профиль не подключён к Tidy Reel');
      const { response, error } = await client.POST('/api/{queue}/arrange', { params: { path: { queue } }, body });
      if (!response.ok) throw new Error(serviceErrorText(response.status, error));
      if (body.action === 'create' || body.action === 'jobs' || body.action === 'groups') clear();
    });
  const drag = (event: DragEvent, kind: Kind, id: number) => {
    const ids = batch(kind, id);
    active.current = { kind, ids };
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(id));
    hold(true);
  };
  const end = () => {
    active.current = null;
    hold(false);
    mark(null);
  };
  const drop = (e: DragEvent, commit: boolean) => {
    const data = active.current;
    if (!data || !(e.target instanceof Element)) return;
    const { kind, ids } = data;
    const group = e.target.closest<HTMLElement>('[data-q-group]');
    if (!group) return;
    const gid = Number(group.dataset.qGroup);
    const job = e.target.closest<HTMLElement>('[data-q-job]');
    const gap = e.target.closest<HTMLElement>('[data-q-gap]');
    const box = (gap ?? (kind === 'jobs' ? job : null) ?? group).getBoundingClientRect();
    const above = e.clientY < box.top + box.height / 2;
    const id = kind === 'groups' ? gid : Number(job?.dataset.qJob);
    let body: Request;
    if (kind === 'jobs' && gap)
      body = { action: 'create', ids, ...(gap.dataset.qGap === 'above' ? { after: gid } : { before: gid }) };
    else if (kind === 'jobs' && !job) body = { action: 'jobs', ids, target: gid, after: 'end' };
    else body = { action: kind, ids, target: gid, ...(above ? { after: id } : { before: id }) };
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (commit) {
      end();
      send(body);
      return;
    }
    const text = body.action === 'create' ? 'Создать новую группу' : kind === 'groups' ? 'Группы' : 'Видео';
    mark({ x: box.left, y: above ? box.top : box.bottom, width: box.width, text: `${text} · ${ids.length}` });
  };
  return (
    <Context.Provider
      value={{
        filters,
        revision,
        draft: resuming ? draft : null,
        saveDraft,
        finish,
        queue,
        selection,
        batch,
        send,
        drag,
        edit,
        pause,
      }}
    >
      <Stack
        spacing={1}
        onDragOver={(e) => drop(e, false)}
        onDrop={(e) => drop(e, true)}
        onDragEnd={end}
        onClickCapture={(e) => {
          if (
            !(e.ctrlKey || e.shiftKey) ||
            !(e.target instanceof Element) ||
            !e.currentTarget.contains(e.target) ||
            e.target.closest('button,input,a,[draggable=true]')
          )
            return;
          const row = e.target.closest<HTMLElement>('[data-q-job],[data-q-group]');
          if (!row) return;
          e.stopPropagation();
          e.preventDefault();
          const kind = row.dataset.qJob ? 'jobs' : 'groups';
          const key = kind === 'jobs' ? 'data-q-job' : 'data-q-group';
          const order = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(`[${key}]`))
            .filter((el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden')
            .map((el) => Number(el.getAttribute(key)));
          save(select(selection, kind, Number(row.getAttribute(key)), order, e.shiftKey));
        }}
      >
        <Stack spacing={0.75} sx={{ position: 'sticky', top: 68, zIndex: 3, bgcolor: 'background.default', py: 0.75 }}>
          {controls}
          {draft && (
            <Stack direction="row">
              {changing ? (
                <>
                  <Button
                    disabled={!(draft.target.groups.length ? selection.groups : selection.jobs).length}
                    onClick={() => reopen(false)}
                  >
                    Применить выделение
                  </Button>
                  <Button onClick={() => reopen(true)}>Вернуть исходное выделение</Button>
                </>
              ) : (
                <Button onClick={() => reopen(true)}>Продолжить редактирование</Button>
              )}
              <Button
                onClick={() => {
                  store(null);
                  setChanging(false);
                }}
              >
                Удалить черновик
              </Button>
            </Stack>
          )}
          {(selection.jobs.length > 0 || selection.groups.length > 0) && (
            <Chip
              sx={{ alignSelf: 'flex-start' }}
              size="small"
              color="primary"
              label={`Групп ${selection.groups.length} · Видео ${selection.jobs.length}`}
              onDelete={clear}
            />
          )}
        </Stack>
        {children}
        {indicator && (
          <Box
            sx={{
              position: 'fixed',
              pointerEvents: 'none',
              zIndex: 1600,
              left: indicator.x,
              top: indicator.y,
              width: indicator.width,
              borderTop: '3px solid',
              borderColor: 'primary.main',
            }}
          >
            <Chip color="primary" label={indicator.text} size="small" />
          </Box>
        )}
      </Stack>
      {editing && editor(editing, () => setEditing(null))}
    </Context.Provider>
  );
}
