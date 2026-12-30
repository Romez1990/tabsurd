import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import type { LocalServiceSchemas as S } from '@/shared/api';
import { browser } from '@/shared/browser';
import { shortName } from './shortName';

const kinds: Record<string, string> = {
  video: 'Скачивание',
  channel: 'Канал',
  subscription: 'Подписка',
  redownload: 'Перескачивание',
  recompress: 'Сжатие',
};
const states: Record<string, string> = {
  queued: 'В очереди',
  paused: 'На паузе',
  downloading: 'Скачивание',
  checking_music: 'Проверка музыки',
  checking_duplicates: 'Проверка дубликатов',
  compression_queued: 'В очереди сжатия',
  compressing: 'Сжатие',
  running: 'Сжатие',
  original_waiting: 'Ждёт «Готово»',
  decision_waiting: 'Ждёт решения',
  done: 'Готово',
  error: 'Ошибка',
};

export function QueueImpact({ job, effect }: { job: S['RemovalJob'] | S['Impact']; effect?: string }) {
  return (
    <Button
      size="small"
      target="_blank"
      rel="noopener"
      href={`${browser.runtime.getURL('/app.html')}#${job.queue}?job=${job.id}`}
      endIcon={<OpenInNewIcon />}
    >
      {kinds[job.kind] ?? 'Задание'} №{job.id} · {states[job.state] ?? job.state}
      {effect && ` → ${effect}`}
    </Button>
  );
}

export function FileLabel({ path, others, label }: { path: string; others: string[]; label?: string }) {
  return (
    <Tooltip title={path}>
      <Typography component="span" tabIndex={0} sx={{ overflowWrap: 'anywhere' }}>
        {label ?? shortName(path, others)}
      </Typography>
    </Tooltip>
  );
}
