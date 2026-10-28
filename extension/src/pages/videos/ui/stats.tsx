import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import {
  type DaySeconds,
  formatInterest,
  formatWatched,
  monthStart,
  periodTitle,
  reportAboutMe,
  reportCalendar,
  reportDigest,
  reportHours,
  shiftPeriod,
  type WatchFilter,
  weekStart,
} from '@/entities/watch';
import { useReport } from './lists';
import { VideoRow } from './VideoRow';

/** «Статистика обо мне» (docs/extension/pages/videos.md, section 1, item 7). */
export function AboutMePanel({ filter }: { filter: WatchFilter }) {
  const key = JSON.stringify(filter);
  const about = useReport(() => reportAboutMe(filter), key);
  const year = new Date().getFullYear();
  const calendar = useReport(() => reportCalendar(year, filter), `${year}:${key}`);
  const hours = useReport(() => reportHours(filter), key);
  const error = about.error || calendar.error || hours.error;
  if (error) return <Alert severity="error">{error}</Alert>;
  const data = about.data;
  const total = data ? Object.values(data.sources).reduce((sum, seconds) => sum + (seconds ?? 0), 0) : 0;
  return (
    <Stack spacing={3}>
      <Section title={`Календарь ${year}`}>
        <CalendarHeatmap year={year} days={calendar.data ?? []} />
      </Section>
      <Section title="Время суток">
        <HoursHeatmap seconds={hours.data ?? []} />
      </Section>
      {data && (
        <>
          <Section title="По неделям">
            {data.weeks
              .slice(-12)
              .reverse()
              .map((week) => (
                <Typography key={week.start} variant="body2">
                  {new Date(week.start).toLocaleDateString('ru')}: открыто {week.opened}, посмотрено {week.watched},{' '}
                  {formatWatched(week.seconds)}
                </Typography>
              ))}
          </Section>
          <Section title="Источники">
            {Object.entries(data.sources).map(([source, seconds]) => (
              <Typography key={source} variant="body2">
                {source === 'vlc' ? 'VLC' : 'Браузер'}: {formatWatched(seconds ?? 0)}
                {total ? ` (${Math.round(((seconds ?? 0) / total) * 100)} %)` : ''}
              </Typography>
            ))}
          </Section>
          <Section title="Сайты">
            {data.sites.map((site) => (
              <Typography key={site.site ?? 'files'} variant="body2">
                {site.site ?? 'Файлы архива'}: {formatWatched(site.seconds)}
              </Typography>
            ))}
          </Section>
          <Section title="Модели и каналы">
            {[...data.models, ...data.channels].map((group) => (
              <Typography key={`${group.kind}:${group.key}`} variant="body2">
                {group.title} · интерес {formatInterest(group.score.interest)}
              </Typography>
            ))}
          </Section>
        </>
      )}
      {!data && <Typography color="text.secondary">Загрузка…</Typography>}
    </Stack>
  );
}

/** «Итоги» of a week (Wednesday to Tuesday) or a month; the arrows go to the past ones. */
export function DigestPanel({
  period,
  filter,
  onMessage,
}: {
  period: 'week' | 'month';
  filter: WatchFilter;
  onMessage: (text: string) => void;
}) {
  // The last finished period: the one before the current.
  const current = period === 'week' ? weekStart(new Date()) : monthStart(new Date());
  const [start, setStart] = useState(() => shiftPeriod(current, period, -1));
  const shown = start.getTime() > current.getTime() ? current : start;
  const digest = useReport(
    () => reportDigest(period, shown.toISOString(), filter),
    `${period}:${shown.getTime()}:${JSON.stringify(filter)}`,
  );
  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <IconButton aria-label="Раньше" onClick={() => setStart(shiftPeriod(shown, period, -1))}>
          <ChevronLeftIcon />
        </IconButton>
        <Typography variant="h6">
          {period === 'week' ? 'Неделя' : 'Месяц'} {periodTitle(shown, period)}
        </Typography>
        <IconButton
          aria-label="Позже"
          disabled={shown.getTime() >= shiftPeriod(current, period, -1).getTime()}
          onClick={() => setStart(shiftPeriod(shown, period, 1))}
        >
          <ChevronRightIcon />
        </IconButton>
      </Stack>
      {digest.error && <Alert severity="error">{digest.error}</Alert>}
      {digest.data && (
        <>
          <Typography>
            Всего {formatWatched(digest.data.seconds)}
            {digest.data.busiest_day
              ? ` · самый активный день — ${new Date(digest.data.busiest_day).toLocaleDateString('ru')}`
              : ''}
          </Typography>
          <Section title="Видео">
            <Stack spacing={1}>
              {digest.data.videos.map((video) => (
                <VideoRow key={video.id} video={video} onMessage={onMessage} onChanged={digest.reload} />
              ))}
            </Stack>
          </Section>
          <Section title="Модели и каналы">
            {[...digest.data.models, ...digest.data.channels].map((group) => (
              <Typography key={`${group.kind}:${group.key}`} variant="body2">
                {group.title} · интерес {formatInterest(group.score.interest)}
              </Typography>
            ))}
          </Section>
          <Section title="Сайты">
            {digest.data.sites.map((site) => (
              <Typography key={site.site ?? 'files'} variant="body2">
                {site.site ?? 'Файлы архива'}: {formatWatched(site.seconds)}
              </Typography>
            ))}
          </Section>
        </>
      )}
    </Stack>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Box>
      <Typography variant="subtitle1" sx={{ mb: 1 }}>
        {title}
      </Typography>
      {children}
    </Box>
  );
}

const CELL = 11;

/** The days of the year as a grid of weeks, like contributions on GitHub: the darker, the more was watched. */
function CalendarHeatmap({ year, days }: { year: number; days: DaySeconds[] }) {
  const byDay = new Map(days.map((day) => [day.day, day.seconds]));
  const most = Math.max(1, ...days.map((day) => day.seconds));
  const first = new Date(year, 0, 1);
  const offset = (first.getDay() + 6) % 7; // Monday first
  const cells: { key: string; seconds: number; column: number; row: number }[] = [];
  for (const date = new Date(first); date.getFullYear() === year; date.setDate(date.getDate() + 1)) {
    const index = Math.round((date.getTime() - first.getTime()) / 86_400_000) + offset;
    const key = isoDay(date);
    cells.push({ key, seconds: byDay.get(key) ?? 0, column: Math.floor(index / 7), row: index % 7 });
  }
  return (
    <Box sx={{ overflowX: 'auto' }}>
      <svg width={54 * (CELL + 2)} height={7 * (CELL + 2)}>
        <title>Календарь просмотров</title>
        {cells.map((cell) => (
          <Tooltip key={cell.key} title={`${cell.key}: ${formatWatched(cell.seconds)}`}>
            <rect
              x={cell.column * (CELL + 2)}
              y={cell.row * (CELL + 2)}
              width={CELL}
              height={CELL}
              rx={2}
              fill={cell.seconds ? `rgba(33, 150, 243, ${0.2 + 0.8 * (cell.seconds / most)})` : 'rgba(0, 0, 0, 0.06)'}
            />
          </Tooltip>
        ))}
      </svg>
    </Box>
  );
}

/** The 24 clock hours: in which hours more is watched. */
function HoursHeatmap({ seconds }: { seconds: number[] }) {
  const most = Math.max(1, ...seconds);
  return (
    <Stack direction="row" spacing={0.5}>
      {seconds.map((played, hour) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the hours of the day are fixed
        <Tooltip key={hour} title={`${hour}:00 — ${formatWatched(played)}`}>
          <Box sx={{ textAlign: 'center' }}>
            <Box
              sx={{
                width: 22,
                height: 22,
                borderRadius: 0.5,
                bgcolor: played ? `rgba(33, 150, 243, ${0.2 + 0.8 * (played / most)})` : 'action.hover',
              }}
            />
            <Typography variant="caption" color="text.secondary">
              {hour}
            </Typography>
          </Box>
        </Tooltip>
      ))}
    </Stack>
  );
}

function isoDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
