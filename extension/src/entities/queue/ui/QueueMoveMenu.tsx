import Box from '@mui/material/Box';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import { type MouseEvent, type ReactNode, useState } from 'react';
import { QUEUE_PRIORITIES } from './QueuePriority';

/** Why an item cannot be moved now (docs/extension/queues.md, section 9): only the whole queue shows its order. */
export const MOVE_HINT = 'Выключите фильтр, чтобы менять порядок';

/** The far moves of an item or a group, for the menu on the right button. */
export interface QueueMove {
  /** With a filter on, the items are there but turned off. */
  disabled: boolean;
  toStart: () => void;
  toEnd: () => void;
  priority?: { value: number; change: (value: number) => void };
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
    ...(pause
      ? [
          <MenuItem key="group-pause" onClick={act(pause.toggle)}>
            {pause.paused ? 'Продолжить группу' : 'Поставить группу на паузу'}
          </MenuItem>,
        ]
      : []),
    ...(priority
      ? QUEUE_PRIORITIES.map((value) => (
          <MenuItem key={value} selected={priority.value === value} onClick={act(() => priority.change(value))}>
            Приоритет {value}
          </MenuItem>
        ))
      : []),
    <MenuItem key="start" disabled={move.disabled} onClick={act(move.toStart)}>
      Вниз списка
    </MenuItem>,
    <MenuItem key="end" disabled={move.disabled} onClick={act(move.toEnd)}>
      Вверх списка
    </MenuItem>,
  ];
}

/** The header of a group or a job with the menu on the right button: «Вниз списка», «Вверх списка». */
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
