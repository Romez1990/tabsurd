import Chip from '@mui/material/Chip';
import Tooltip from '@mui/material/Tooltip';
import { usePendingAction } from '@/shared/ui';
import { type PageCheck, statusBadge } from '../model/page-status';

/**
 * Page status badge on a tab; nothing when the page is fine. A click checks the page again.
 * The badge sits inside the link row, so the click does not reach the link.
 */
export function PageStatus({ check, onRecheck }: { check: PageCheck | undefined; onRecheck: () => void }) {
  const { run, pending, slow } = usePendingAction();
  const badge = statusBadge(check);
  if (!badge) return null;

  return (
    <Tooltip title={slow ? 'Проверяю…' : `${badge.hint} Нажмите, чтобы проверить снова.`}>
      <Chip
        size="small"
        disabled={pending}
        aria-busy={pending}
        label={badge.label}
        color={badge.color}
        variant={slow ? 'outlined' : 'filled'}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          return run(onRecheck);
        }}
        sx={{ height: 18, fontSize: '0.7rem', mr: 1, flexShrink: 0, '& .MuiChip-label': { px: 0.75 } }}
      />
    </Tooltip>
  );
}
