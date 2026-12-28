import ErrorOutline from '@mui/icons-material/ErrorOutlineOutlined';
import PriorityHigh from '@mui/icons-material/PriorityHigh';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { type ReactNode, useState } from 'react';
import type { LocalServiceSchemas } from '@/shared/api';
import { AsyncButton } from '@/shared/ui';

export type QueueMessage = LocalServiceSchemas['QueueMessageModel'];

/**
 * Message on a video: text, buttons of its case (`children`) and "Read" on info and errors,
 * per message only. Read and resolved messages stay in the history, dimmed.
 */
export function MessageLine({
  message,
  onRead,
  children,
  wrap = false,
}: {
  message: QueueMessage;
  onRead: () => void;
  children?: ReactNode;
  /** The text goes on several lines (a message in the window of a card) instead of being cut. */
  wrap?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const expandedText = { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } as const;

  return (
    <Stack
      direction="row"
      spacing={1}
      sx={{ alignItems: 'center', opacity: message.done ? 0.55 : 1, pl: wrap ? 0 : 4 }}
    >
      <MessageKindIcon kind={message.kind} />
      {wrap ? (
        <Typography variant="body2" sx={{ flex: 1, minWidth: 0, ...expandedText }}>
          {message.text}
        </Typography>
      ) : (
        <Typography
          component="button"
          type="button"
          variant="body2"
          aria-expanded={expanded}
          noWrap={!expanded}
          title={expanded ? undefined : message.text}
          onClick={(event) => {
            event.stopPropagation();
            if (!window.getSelection()?.toString()) setExpanded((value) => !value);
          }}
          sx={{
            flex: 1,
            minWidth: 0,
            border: 0,
            p: 0,
            bgcolor: 'transparent',
            color: 'inherit',
            textAlign: 'start',
            cursor: 'pointer',
            userSelect: 'text',
            ...(expanded && expandedText),
          }}
        >
          {message.text}
        </Typography>
      )}
      {!message.done && children}
      {!message.done && message.kind !== 'decision' && (
        <AsyncButton size="small" onClick={onRead}>
          Прочитано
        </AsyncButton>
      )}
    </Stack>
  );
}

/** Kind icon (tidy-reel/docs/recompress.md, section 6.5): yellow is a decision, blue is info, red is an error. */
export function MessageKindIcon({ kind }: { kind: string }) {
  if (kind === 'error') return <ErrorOutline fontSize="small" color="error" />;
  return <PriorityHigh fontSize="small" color={kind === 'decision' ? 'warning' : 'info'} />;
}
