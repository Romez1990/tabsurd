import Button, { type ButtonProps } from '@mui/material/Button';
import IconButton, { type IconButtonProps } from '@mui/material/IconButton';
import { useState } from 'react';
import { type PendingState, pendingAction } from './pending-action';

export function usePendingAction() {
  const [state, update] = useState<PendingState>('idle');
  const [run] = useState(() => pendingAction(update));
  return { run, pending: state !== 'idle', slow: state === 'slow' };
}

function useClick({ disabled, onClick }: Pick<ButtonProps, 'disabled' | 'onClick'>) {
  const { run, pending, slow } = usePendingAction();
  return {
    disabled: !!disabled || pending,
    'aria-busy': pending,
    loading: slow,
    onClick: (event: React.MouseEvent<HTMLButtonElement>) => run(() => onClick?.(event)).catch(console.error),
  };
}

export function AsyncButton(props: ButtonProps) {
  return <Button {...props} {...useClick(props)} />;
}

export function AsyncIconButton(props: IconButtonProps) {
  return <IconButton {...props} {...useClick(props)} />;
}
