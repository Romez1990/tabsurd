import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import { createContext, type PointerEvent, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { connectedClient, type LocalServiceSchemas, serviceErrorText } from '@/shared/api';
import { DragHandle } from '@/shared/drag-handle';
import type { DragHandleProps } from '@/shared/sortable';
import { QUEUE_FILTERS } from '../model/address';
import { empty, type Selection, select } from '../model/selection';

import { startDrag } from './queue-drag';
import { preventRangeTextSelection, selectionRow } from './queue-selection';

type Kind = 'jobs' | 'groups';
type Request = LocalServiceSchemas['Arrangement'];
type Draft = { patch: LocalServiceSchemas['Edit']; sources: Record<number, string>; target: Selection };
interface Controls {
  run: Props['run'];
  searchView?: LocalServiceSchemas['QueueView'] | null;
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
  drag: (event: PointerEvent, kind: Kind, id: number) => void;
  queue: 'downloads' | 'recompress';
}
const Context = createContext<Controls | null>(null);
export function useSelection() {
  return useContext(Context);
}

/** Only the handle starts a drag. Retain the sortable keyboard sensor. */
export function QueueGrip({ handle, kind, id }: { handle: DragHandleProps; kind: Kind; id: number }) {
  const selection = useSelection();
  if (selection?.filters || selection?.searchView) return null;
  return (
    <Box
      data-q-grip
      onPointerDownCapture={(e) => {
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        e.stopPropagation();
        e.preventDefault();
        selection?.drag(e, kind, id);
      }}
      onClick={(event) => event.stopPropagation()}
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
  searchView?: LocalServiceSchemas['QueueView'] | null;
  filters: string;
  page: number;
  run: (action: () => Promise<void>) => void;
  hold: (on: boolean) => void;
  children: ReactNode;
  controls: ReactNode;
}

/** Selection survives paging, but a range belongs to one visible window. */
export function Queue({
  revision,
  editor,
  queue,
  filters,
  searchView = null,
  page,
  run,
  hold,
  children,
  controls,
}: Props) {
  const [draft, store] = useState<Draft | null>(null);
  const [changing, setChanging] = useState(false);
  const [resuming, resume] = useState(false);
  const [editing, setEditing] = useState<Selection | null>(null);
  const scope = JSON.stringify([filters, searchView]);
  const [saved, setSaved] = useState({ scope, page, value: empty });
  const selection =
    saved.scope === scope && saved.page === page
      ? saved.value
      : saved.scope !== scope
        ? empty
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
        body: {
          actions: false,
          locate: false,
          groups,
          jobs,
          view: searchView,
          filters: QUEUE_FILTERS.filter((f) => filters.split(',').includes(f)),
        },
      });
      if (!active || !data) return;
      if (
        groups.length !== data.groups.length ||
        jobs.length !== data.jobs.length ||
        saved.scope !== scope ||
        saved.page !== page
      )
        setSaved((prev) => (prev === saved ? { scope, page, value: data } : prev));
    }
    void reconcile().catch(() => {
      /* Keep the last confirmed selection while disconnected. */
    });
    return () => {
      active = false;
    };
  }, [revision, saved, filters, page, queue, scope, searchView]);
  const save = (value: Selection) => setSaved({ scope, page, value });
  const marker = useRef<HTMLDivElement>(null);
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => () => cancel.current?.(), []);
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
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !(event.target instanceof Element && event.target.closest('[role=menu],input'))
      )
        setSaved((prev) => ({ ...prev, value: empty }));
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
  const drag: Controls['drag'] = (event, kind, id) => {
    if (filters || searchView) return;
    if (!marker.current || !(event.currentTarget instanceof HTMLElement)) return;
    cancel.current?.();
    cancel.current = startDrag(
      event.currentTarget,
      event.nativeEvent,
      marker.current,
      kind,
      batch(kind, id),
      hold,
      send,
    );
  };
  return (
    <Context.Provider
      value={{
        filters,
        searchView,
        run,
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
        onMouseDownCapture={preventRangeTextSelection}
        onClickCapture={(e) => {
          if (!(e.ctrlKey || e.shiftKey)) return;
          const row = selectionRow(e);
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
      </Stack>
      <Box
        ref={marker}
        hidden
        sx={{
          position: 'fixed',
          pointerEvents: 'none',
          zIndex: 1600,
          borderTop: '3px solid',
          borderColor: 'primary.main',
          color: 'primary.contrastText',
          fontSize: 13,
          fontWeight: 500,
          '&::after': {
            content: 'attr(data-label)',
            display: 'inline-block',
            bgcolor: 'primary.main',
            px: 1,
            borderRadius: 3,
            whiteSpace: 'nowrap',
          },
        }}
      />
      {editing && editor(editing, () => setEditing(null))}
    </Context.Provider>
  );
}
