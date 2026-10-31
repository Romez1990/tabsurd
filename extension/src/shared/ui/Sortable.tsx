import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  type DraggableAttributes,
  type DraggableSyntheticListeners,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import DragIndicatorIcon from '@mui/icons-material/DragIndicator';
import Box from '@mui/material/Box';
import Tooltip from '@mui/material/Tooltip';
import type { ElementType, ReactNode } from 'react';

/** The pointer has to move this far before a drag starts: a click on the handle stays a click. */
const DRAG_DISTANCE_PX = 4;

type SortableId = string | number;

/**
 * Where a dragged item went: its old and new place in `ids`, the item it now stands after (null — first) and the
 * item it now stands before (null — last).
 */
export interface SortableMove<Id extends SortableId> {
  id: Id;
  from: number;
  to: number;
  after: Id | null;
  before: Id | null;
}

/** What the handle of an item puts onto its element: only the handle starts a drag. */
export interface DragHandleProps {
  attributes: DraggableAttributes;
  listeners: DraggableSyntheticListeners;
  ref: (element: HTMLElement | null) => void;
}

/**
 * A list sorted by dragging items by their handle, with the mouse or the keyboard (docs/extension/queues.md,
 * section 9): the neighbours make room, the list scrolls at its edge. The items are `SortableItem`s with these ids.
 */
export function SortableList<Id extends SortableId>({
  ids,
  layout = 'list',
  disabled = false,
  onMove,
  onDragging,
  children,
}: {
  ids: readonly Id[];
  /** `grid` for cards in rows and columns. */
  layout?: 'list' | 'grid';
  disabled?: boolean;
  onMove: (move: SortableMove<Id>) => void;
  /** True while an item is held: a page can hold back updates that would move the rows under the pointer. */
  onDragging?: ((dragging: boolean) => void) | undefined;
  children: ReactNode;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: DRAG_DISTANCE_PX } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function end({ active, over }: DragEndEvent) {
    onDragging?.(false);
    if (!over || active.id === over.id) return;
    const from = ids.indexOf(active.id as Id);
    const to = ids.indexOf(over.id as Id);
    if (from < 0 || to < 0) return;
    const next = arrayMove([...ids], from, to);
    onMove({ id: active.id as Id, from, to, after: to > 0 ? next[to - 1]! : null, before: next[to + 1] ?? null });
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={() => onDragging?.(true)}
      onDragCancel={() => onDragging?.(false)}
      onDragEnd={end}
    >
      <SortableContext
        items={[...ids]}
        strategy={layout === 'grid' ? rectSortingStrategy : verticalListSortingStrategy}
        disabled={disabled}
      >
        {children}
      </SortableContext>
    </DndContext>
  );
}

/** An item of a `SortableList`; `children` gets the props of the handle to put on a `DragHandle`. */
export function SortableItem({
  id,
  component = 'div',
  children,
}: {
  id: SortableId;
  component?: ElementType;
  children: (handle: DragHandleProps) => ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id,
  });
  return (
    <Box
      ref={setNodeRef}
      component={component}
      style={{
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        transition,
        position: 'relative',
        zIndex: isDragging ? 1 : undefined,
        opacity: isDragging ? 0.6 : 1,
      }}
    >
      {children({ attributes, listeners, ref: setActivatorNodeRef })}
    </Box>
  );
}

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
