import ExpandMore from '@mui/icons-material/ExpandMore';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import type { ReactNode } from 'react';

/** One shell for both folder workflows (queues.md). */
export function CreateQueueGroup({
  open,
  onOpen,
  title,
  empty,
  choose,
  children,
}: {
  open: boolean;
  onOpen: (open: boolean) => void;
  title: string;
  empty: boolean;
  choose: () => void;
  children: ReactNode;
}) {
  return (
    <Accordion
      expanded={open}
      disableGutters
      variant="outlined"
      onChange={(_, expanded) => {
        onOpen(expanded);
        if (expanded && empty) choose();
      }}
    >
      <AccordionSummary expandIcon={<ExpandMore />}>{title}</AccordionSummary>
      <AccordionDetails>{children}</AccordionDetails>
    </Accordion>
  );
}
