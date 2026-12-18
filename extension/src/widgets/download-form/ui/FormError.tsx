import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';

/** Keeps form failures above the footer (docs/extension/pages/downloads.md, section 0). */
export function FormError({ message, onRetry }: { message: string; onRetry?: (() => void) | undefined }) {
  if (!message) return null;
  return (
    <Alert
      severity="error"
      sx={{
        position: 'sticky',
        bottom: 0,
        zIndex: 1,
        flexShrink: 0,
        mt: 'auto',
        overflowWrap: 'anywhere',
        maxHeight: '40vh',
        overflowY: 'auto',
      }}
      action={
        onRetry && (
          <Button size="small" color="inherit" onClick={onRetry}>
            Повторить
          </Button>
        )
      }
    >
      {message}
    </Alert>
  );
}
