import ChevronRight from '@mui/icons-material/ChevronRight';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Tooltip from '@mui/material/Tooltip';
import { type MouseEvent, type ReactNode, useState } from 'react';
import { QUEUE_PRIORITIES, QueuePriorityBadge } from './QueuePriority';

/** The far moves of an item or a group, for the menu on the right button. */
export interface QueueMove {
  disabled: boolean;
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
  const priority = move.priority;
  const pause = move.groupPause;
  return [
    ...(move.trash
      ? [
          <MenuItem key="trash" onClick={act(move.trash)}>
            В корзину
          </MenuItem>,
        ]
      : []),
    ...(pause
      ? [
          <MenuItem key="group-pause" onClick={act(pause.toggle)}>
            {pause.paused ? 'Продолжить' : 'Поставить на паузу'}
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
    <MenuItem key="start" disabled={move.disabled} onClick={act(move.toStart)}>
      Вниз списка
    </MenuItem>,
    <MenuItem key="end" disabled={move.disabled} onClick={act(move.toEnd)}>
      Вверх списка
    </MenuItem>,
  ];
}

export function QueueTrashButton({ onTrash }: { onTrash: () => void }) {
  return (
    <Tooltip title="В корзину">
      <IconButton
        size="small"
        aria-label="В корзину"
        onClick={(event) => {
          event.stopPropagation();
          onTrash();
        }}
      >
        <DeleteOutline fontSize="small" />
      </IconButton>
    </Tooltip>
  );
}

/** The header of a group with the menu on the right button: «Вниз списка», «Вверх списка». */
export function QueueGroupMenu({ move, children }: { move: QueueMove; children: ReactNode }) {
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  return (
    <Box
      onContextMenu={(event: MouseEvent) => {
        // The items of the group have their own menu
        if (event.defaultPrevented) return;
        event.preventDefault();
        setPosition({ x: event.clientX, y: event.clientY });
      }}
    >
      {children}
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
