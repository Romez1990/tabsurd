import DragIndicatorIcon from '@mui/icons-material/DragIndicator';
import Box from '@mui/material/Box';
import Tooltip from '@mui/material/Tooltip';
import type { DragHandleProps } from '@/shared/sortable';
/** The handle ⋮⋮ of an item. With `hint` the item cannot be moved now and the hint says why. */
export function DragHandle({ handle, hint }: { handle: DragHandleProps; hint?: string | undefined }) {
  const icon = <DragIndicatorIcon fontSize="small" />;
  if (hint)
    return (
      <Tooltip title={hint}>
        <Box sx={{ display: 'flex', color: 'action.disabled' }}>{icon}</Box>
      </Tooltip>
    );
  return (
    <Box
      ref={handle.ref}
      {...handle.attributes}
      {...handle.listeners}
      onClick={(event) => event.stopPropagation()}
      sx={{
        display: 'flex',
        color: 'text.disabled',
        cursor: 'grab',
        touchAction: 'none',
        '&:active': { cursor: 'grabbing' },
      }}
    >
      {icon}
    </Box>
  );
}
