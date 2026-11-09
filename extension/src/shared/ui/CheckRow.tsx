import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import type { SxProps, Theme } from '@mui/material/styles';
import type { KeyboardEvent, ReactNode } from 'react';
import type { CheckList } from './use-check-list';

/**
 * A row of a list with checkboxes (docs/extension/specification.md, section 2, «Список с галочками»): pressed whole,
 * Shift+click and Shift+Space take the range. A disabled row is grey and not pressed.
 */
export function CheckRow<R>({
  row,
  list,
  disabled = false,
  children,
  sx,
}: {
  row: R;
  list: CheckList<R>;
  disabled?: boolean;
  children: ReactNode;
  sx?: SxProps<Theme> | undefined;
}) {
  const checked = !disabled && list.isChecked(row);
  return (
    <CheckLine
      checked={checked}
      indeterminate={!disabled && list.isPartly(row)}
      disabled={disabled}
      onToggle={(shift) => list.toggle(row, shift)}
      sx={sx}
    >
      {children}
    </CheckLine>
  );
}

/** «Выбрать все» above a list with checkboxes, partly checked when only some rows are. */
export function CheckAllRow<R>({ list, label = 'Выбрать все' }: { list: CheckList<R>; label?: ReactNode }) {
  return (
    <CheckLine checked={list.allChecked} indeterminate={list.someChecked} onToggle={() => list.toggleAll()}>
      {label}
    </CheckLine>
  );
}

function CheckLine({
  checked,
  indeterminate,
  disabled = false,
  onToggle,
  children,
  sx,
}: {
  checked: boolean;
  indeterminate: boolean;
  disabled?: boolean;
  onToggle: (shift: boolean) => void;
  children: ReactNode;
  sx?: SxProps<Theme> | undefined;
}) {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    onToggle(event.shiftKey);
  };
  return (
    <Box
      role="checkbox"
      aria-checked={indeterminate ? 'mixed' : checked}
      aria-disabled={disabled}
      tabIndex={disabled ? -1 : 0}
      onClick={disabled ? undefined : (event) => onToggle(event.shiftKey)}
      onKeyDown={disabled ? undefined : onKeyDown}
      sx={[
        {
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          minWidth: 0,
          pr: 1,
          borderRadius: 1,
          cursor: disabled ? 'default' : 'pointer',
          userSelect: 'none',
          color: disabled ? 'text.disabled' : undefined,
          '&:hover': disabled ? undefined : { bgcolor: 'action.hover' },
          '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 },
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <Checkbox
        size="small"
        checked={checked}
        indeterminate={indeterminate}
        disabled={disabled}
        tabIndex={-1}
        disableRipple
        sx={{ pointerEvents: 'none' }}
        slotProps={{ input: { 'aria-hidden': true } }}
      />
      <Box sx={{ minWidth: 0, flex: 1 }}>{children}</Box>
    </Box>
  );
}
