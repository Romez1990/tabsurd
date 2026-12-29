import ChevronRight from '@mui/icons-material/ChevronRight';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import Box from '@mui/material/Box';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Tooltip from '@mui/material/Tooltip';
import { type MouseEvent, type ReactNode, useEffect, useState } from 'react';
import { connectedClient, type LocalServiceSchemas } from '@/shared/api';
import { AsyncIconButton } from '@/shared/ui';
import { QUEUE_FILTERS } from '../model/address';
import { pauseLabel } from '../model/format';
import { jobCommands, runJobCommand } from '../model/job-commands';
import { useSelection } from './Queue';
import { QUEUE_PRIORITIES, QueuePriorityBadge } from './QueuePriority';

/** The far moves of an item or a group, for the menu on the right button. */
export interface QueueMove {
  disabled: boolean;
  id?: number;
  group?: number;
  title?: string;
  toStart: () => void;
  toEnd: () => void;
  priority?: { value: number; change: (value: number) => void };
  cancel?: { label: string; run: () => void };
  trash?: () => void;
  groupPause?: { paused: boolean; toggle: () => void };
}

/** «Вниз списка» and «Вверх списка» of the menu on the right button. */
export function MoveMenuItems({ move, onClose }: { move: QueueMove; onClose: () => void }) {
  const act = (action: () => void) => () => {
    onClose();
    action();
  };
  const selection = useSelection();
  const id = move.id ?? 0;
  const kind = move.priority ? 'groups' : 'jobs';
  const ids = selection?.batch(kind, id) ?? [id];
  const [available, setAvailable] = useState<LocalServiceSchemas['MatchingSelection']>();
  const key = ids.join(',');
  const queue = selection?.queue;
  const filters = selection?.filters;
  const view = selection?.searchView ?? null;
  const ready = selection?.revision !== null;
  const multiple = kind === 'jobs' && ids.length > 1;
  useEffect(() => {
    setAvailable(undefined);
    if (!queue || !id || !ready) return;
    let active = true;
    const batch = key.split(',').map(Number);
    void connectedClient()
      .then(async (client) => {
        if (!client || !active) return;
        const { data } = await client.POST('/api/{queue}/selection', {
          params: { path: { queue } },
          body: {
            actions: multiple,
            locate: false,
            groups: [],
            jobs: [],
            [kind]: batch,
            view,
            filters: QUEUE_FILTERS.filter((f) => filters?.split(',').includes(f)),
          },
        });
        if (active) setAvailable(data);
      })
      .catch(() => {
        if (active) setAvailable(undefined);
      });
    return () => {
      active = false;
    };
  }, [queue, id, key, kind, filters, ready, multiple, view]);
  const priority =
    move.priority && selection
      ? {
          value: move.priority.value,
          change: (value: number) => selection.send({ action: 'priority', ids, priority: value }),
        }
      : move.priority;
  const far = (after: null | 'end') => {
    if (!selection || !move.id) return after ? move.toEnd() : move.toStart();
    selection.send({ action: kind, ids, after, target: move.group ?? null });
  };

  const pause = move.groupPause;
  return [
    ...(selection && id
      ? [
          <MenuItem key="edit" onClick={act(() => selection.edit(kind, id))}>
            Изменить задания…
            {kind === 'groups' && available && ` (${available.members} видео, скрыто ${available.hidden})`}
          </MenuItem>,
        ]
      : []),
    ...(selection && id
      ? kind === 'groups'
        ? [
            <MenuItem
              key="rename"
              onClick={act(() => {
                const title = window.prompt(
                  'Название группы. Очистите поле для автоматического названия',
                  move.title ?? '',
                );
                if (title !== null) selection.send({ action: 'rename', ids: [id], title });
              })}
            >
              Переименовать…
            </MenuItem>,
            <MenuItem key="reset" onClick={act(() => selection.send({ action: 'rename', ids: [id] }))}>
              Сбросить название
            </MenuItem>,
          ]
        : [
            <MenuItem key="create" onClick={act(() => selection.send({ action: 'create', ids }))}>
              Создать новую группу
            </MenuItem>,
          ]
      : []),
    ...(multiple && selection && available && available.jobs.join(',') === key
      ? jobCommands(available).map(({ action, label }) => (
          <MenuItem
            key={action}
            onClick={act(() => selection.run(() => runJobCommand(selection.queue, ids, filters ?? '', action, view)))}
          >
            {label}
          </MenuItem>
        ))
      : []),
    ...(move.trash
      ? [
          <MenuItem key="trash" onClick={act(move.trash)}>
            В корзину
          </MenuItem>,
        ]
      : []),
    ...(selection && id
      ? [true, false].map((paused) => {
          const eligible =
            available?.[
              paused
                ? kind === 'groups'
                  ? 'pause_groups'
                  : 'pause_jobs'
                : kind === 'groups'
                  ? 'resume_groups'
                  : 'resume_jobs'
            ];
          return eligible?.length ? (
            <MenuItem key={paused ? 'pause' : 'resume'} onClick={act(() => selection.pause(kind, eligible, paused))}>
              {pauseLabel(paused, kind, ids.length, eligible.length)}
            </MenuItem>
          ) : null;
        })
      : pause
        ? [
            <MenuItem key="group-pause" onClick={act(pause.toggle)}>
              {pause.paused ? 'Продолжить' : 'Пауза'}
            </MenuItem>,
          ]
        : []),
    ...(move.cancel
      ? [
          <MenuItem key="cancel" onClick={act(move.cancel.run)}>
            {move.cancel.label}
          </MenuItem>,
        ]
      : []),
    ...(priority ? [<PriorityMenu key="priority" priority={priority} onClose={onClose} />] : []),
    <MenuItem key="start" disabled={move.disabled} onClick={act(() => far(null))}>
      Вниз списка
    </MenuItem>,
    <MenuItem key="end" disabled={move.disabled} onClick={act(() => far('end'))}>
      Вверх списка
    </MenuItem>,
  ];
}

export function QueueTrashButton({ onTrash }: { onTrash: () => void }) {
  return (
    <Tooltip title="В корзину">
      <AsyncIconButton
        size="small"
        aria-label="В корзину"
        onClick={(event) => {
          event.stopPropagation();
          return onTrash();
        }}
      >
        <DeleteOutline fontSize="small" />
      </AsyncIconButton>
    </Tooltip>
  );
}

/** The header of a group with the menu on the right button: «Вниз списка», «Вверх списка». */
export function QueueGroupMenu({ move, children }: { move: QueueMove; children: ReactNode }) {
  const selected = useSelection()?.selection.groups.includes(move.id ?? 0);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  return (
    <Box
      data-q-group={move.id}
      sx={selected ? { outline: '2px solid', outlineColor: 'primary.main' } : undefined}
      onContextMenu={(event: MouseEvent) => {
        // The items of the group have their own menu
        if (event.defaultPrevented) return;
        event.preventDefault();
        setPosition({ x: event.clientX, y: event.clientY });
      }}
    >
      <Box data-q-gap="above" sx={{ height: 7 }} />
      {children}
      <Box data-q-gap="below" sx={{ height: 7 }} />
      <Menu
        open={position !== null}
        onClose={() => setPosition(null)}
        anchorReference="anchorPosition"
        {...(position ? { anchorPosition: { top: position.y, left: position.x } } : {})}
        slotProps={{ root: { onContextMenu: (event: MouseEvent) => event.preventDefault() } }}
      >
        <MoveMenuItems move={move} onClose={() => setPosition(null)} />
      </Menu>
    </Box>
  );
}

function PriorityMenu({ priority, onClose }: { priority: NonNullable<QueueMove['priority']>; onClose: () => void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <MenuItem
        aria-haspopup="menu"
        onMouseEnter={(e) => setAnchor(e.currentTarget)}
        onClick={(e) => setAnchor(e.currentTarget)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') setAnchor(e.currentTarget);
        }}
      >
        Приоритет <ChevronRight sx={{ ml: 'auto' }} />
      </MenuItem>
      <Menu
        open={!!anchor}
        anchorEl={anchor}
        anchorOrigin={{ horizontal: 'right', vertical: 'top' }}
        transformOrigin={{ horizontal: 'left', vertical: 'top' }}
        onClose={() => setAnchor(null)}
        slotProps={{ paper: { onMouseLeave: () => setAnchor(null) } }}
      >
        {QUEUE_PRIORITIES.map((value) => (
          <MenuItem
            key={value}
            selected={priority.value === value}
            onClick={() => {
              setAnchor(null);
              onClose();
              priority.change(value);
            }}
          >
            <QueuePriorityBadge value={value} />
            {priority.value === value ? ' ✓' : ''}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
