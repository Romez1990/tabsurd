import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useCallback, useEffect, useReducer, useRef } from 'react';
import { AsyncButton } from './AsyncButton';
import { InHeader } from './header-slot';
import { SAVING_GRACE_MS, SAVING_IDLE, type SavingState, savingBusy, savingReducer } from './saving-guard';

/** What a page does with the guard: wrap every save, render `indicator` anywhere in the page. */
export interface SavingGuard {
  /**
   * Runs the save of `key` (a field or a setting), marks it started and settles it when it settles; the
   * error passes through. A new save of the same key replaces its failed one.
   */
  track: <T>(key: string, save: () => Promise<T>) => Promise<T>;
  /** The spinner, or «Не сохранено» with «Повторить»; it shows in the common header, wherever it is rendered. */
  indicator: React.ReactNode;
}

/**
 * The saving guard of a page (docs/extension/technologies.md, section 2.6.3): the page wraps every save into
 * `track`, and the guard keeps the spinner, the failed mark and the `beforeunload` warning.
 */
export function useSavingGuard(): SavingGuard {
  const [state, dispatch] = useReducer(savingReducer, SAVING_IDLE as SavingState);
  // The last save of every key, so that «Повторить» repeats each failed one with its own value.
  const lastSaves = useRef(new Map<string, () => Promise<unknown>>());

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

  const track = useCallback(<T,>(key: string, run: () => Promise<T>): Promise<T> => {
    dispatch({ type: 'start' });
    lastSaves.current.set(key, run);
    return run().then(
      (value) => {
        dispatch({ type: 'settle', key, failed: false });
        return value;
      },
      (error: unknown) => {
        dispatch({ type: 'settle', key, failed: true });
        throw error;
      },
    );
  }, []);

  const retry = useCallback(() => {
    return Promise.all(
      [...state.failed].map((key) => {
        const run = lastSaves.current.get(key);
        // A failed retry brings the mark back; the page told the user its error on the first try.
        return run && track(key, run).catch(() => undefined);
      }),
    );
  }, [state.failed, track]);

  return {
    track,
    indicator: (
      <InHeader>
        <SavingIndicator state={state} onRetry={retry} />
      </InHeader>
    ),
  };
}

function SavingIndicator({ state, onRetry }: { state: SavingState; onRetry: () => void }) {
  if (state.phase === 'failed')
    return (
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Typography color="error">Не сохранено</Typography>
        <AsyncButton size="small" onClick={onRetry}>
          Повторить
        </AsyncButton>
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
