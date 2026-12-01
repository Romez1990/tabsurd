import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { errorText } from '@/shared/lib';
import type { PageMatch } from '../model/page-matches';

/** Links to every matching tab or stored occurrence. */
export function PageMatchLinks({
  matches,
  onError,
}: {
  matches: readonly PageMatch[];
  onError: (message: string) => void;
}) {
  const render = (match: PageMatch) => (
    <Link
      key={match.key}
      component="button"
      type="button"
      variant="body2"
      sx={{ textAlign: 'left' }}
      onClick={() => void match.open().catch((e: unknown) => onError(errorText(e)))}
    >
      {match.label}
    </Link>
  );
  const inside = matches.filter((match) => match.inside);
  return (
    <Stack spacing={0.25} sx={{ alignItems: 'flex-start' }}>
      {inside.length > 0 && (
        <Typography variant="caption" color="warning.main">
          Повторы среди вкладок на сохранение
        </Typography>
      )}
      {inside.map(render)}
      {matches.filter((match) => !match.inside).map(render)}
    </Stack>
  );
}
