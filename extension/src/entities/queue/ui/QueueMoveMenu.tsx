import Box from '@mui/material/Box';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import { type MouseEvent, type ReactNode, useState } from 'react';

/** Why an item cannot be moved now (docs/extension/queues.md, section 9): only the whole queue shows its order. */
export const MOVE_HINT = 'Выключите фильтр, чтобы менять порядок';

/** The far moves of an item or a group, for the menu on the right button. */
export interface QueueMove {
  /** A video or a file moves within its group, a group within the queue. */
  within: 'group' | 'queue';
  /** With a filter on, the items are there but turned off. */
  disabled: boolean;
  toStart: () => void;
  toEnd: () => void;
}

const MOVE_LABELS = {
  group: { start: 'В начало группы', end: 'В конец группы' },
  queue: { start: 'В начало очереди', end: 'В конец очереди' },
};

/** «В начало…» and «В конец…» of the menu on the right button. */
export function MoveMenuItems({ move, onClose }: { move: QueueMove; onClose: () => void }) {
  const { start, end } = MOVE_LABELS[move.within];
  const act = (action: () => void) => () => {
    onClose();
    action();
  };
  return [
    <MenuItem key="start" disabled={move.disabled} onClick={act(move.toStart)}>
      {start}
    </MenuItem>,
    <MenuItem key="end" disabled={move.disabled} onClick={act(move.toEnd)}>
      {end}
    </MenuItem>,
  ];
}

/** The header of a group or a job with the menu on the right button: «В начало очереди», «В конец очереди». */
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
