import Snackbar from '@mui/material/Snackbar';
import { type ReactNode, useCallback, useState } from 'react';
import { AsyncButton } from './AsyncButton';

const UNDO_SECONDS = 10;

/**
 * The notice after a removal with "Отменить" (docs/extension/pages/trash.md): `offerUndo(text, undo)` shows it, and
 * `undoNotice` goes into the page. A new removal replaces the notice of the previous one.
 */
export function useUndo(onError: (e: unknown) => void): {
  offerUndo: (text: string, undo: () => Promise<void>) => void;
  undoNotice: ReactNode;
} {
  const [offer, setOffer] = useState<{ text: string; undo: () => Promise<void> } | null>(null);
  const offerUndo = useCallback((text: string, undo: () => Promise<void>) => setOffer({ text, undo }), []);
  const undoNotice = (
    <Snackbar
      open={offer !== null}
      autoHideDuration={UNDO_SECONDS * 1000}
      onClose={(_, reason) => reason !== 'clickaway' && setOffer(null)}
      message={offer?.text}
      action={
        <AsyncButton
          color="inherit"
          size="small"
          onClick={() => {
            const undo = offer?.undo;
            setOffer(null);
            return undo?.().catch(onError);
          }}
        >
          Отменить
        </AsyncButton>
      }
    />
  );
  return { offerUndo, undoNotice };
}
