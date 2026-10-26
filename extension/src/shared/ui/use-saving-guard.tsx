import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useCallback, useEffect, useReducer, useRef } from 'react';
import { SAVING_GRACE_MS, type SavingState, savingBusy, savingReducer } from './saving-guard';

/** What a page does with the guard: wrap every save, draw `indicator` at the top of the page. */
export interface SavingGuard {
  /** Runs the save, marks it started and settles it when it settles; the error passes through. */
  track: <T>(save: () => Promise<T>) => Promise<T>;
  /** The spinner, or «Не сохранено» with «Повторить»; null when idle. Render it at the top of the page. */
  indicator: React.ReactNode;
}

/**
 * The saving guard of a page (docs/extension/technologies.md, section 2.6.3): the page wraps every save into
 * `track`, and the guard keeps the spinner, the failed mark and the `beforeunload` warning.
 */
export function useSavingGuard(): SavingGuard {
  const [state, dispatch] = useReducer(savingReducer, { phase: 'idle', pending: 0 } as SavingState);
  // The producer of the last failed save, kept for «Повторить».
  const failedSave = useRef<(() => Promise<unknown>) | null>(null);

  useEffect(() => {
    if (state.phase !== 'saved') return;
    const timer = window.setTimeout(() => dispatch({ type: 'grace' }), SAVING_GRACE_MS);
    return () => window.clearTimeout(timer);
  }, [state]);

  useEffect(() => {
    if (!savingBusy(state)) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [state]);

  const track = useCallback(<T,>(run: () => Promise<T>): Promise<T> => {
    dispatch({ type: 'start' });
    const save = run();
    failedSave.current = () => run();
    return save.then(
      (value) => {
        dispatch({ type: 'settle', failed: false });
        return value;
      },
      (error: unknown) => {
        dispatch({ type: 'settle', failed: true });
        throw error;
      },
    );
  }, []);

  const retry = useCallback(() => {
    const run = failedSave.current;
    if (run) void track(run).catch(() => {});
  }, [track]);

  return { track, indicator: <SavingIndicator state={state} onRetry={retry} /> };
}

function SavingIndicator({ state, onRetry }: { state: SavingState; onRetry: () => void }) {
  if (state.phase === 'failed')
    return (
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Typography color="error">Не сохранено</Typography>
        <Button size="small" onClick={onRetry}>
          Повторить
        </Button>
      </Stack>
    );
  if (state.phase === 'saving' || state.phase === 'saved')
    return (
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <CircularProgress size={16} />
        <Typography variant="body2" color="text.secondary">
          Сохраняется…
        </Typography>
      </Stack>
    );
  return null;
}
