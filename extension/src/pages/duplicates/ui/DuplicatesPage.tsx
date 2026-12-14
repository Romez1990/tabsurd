import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import { useEffect, useState } from 'react';
import { useServiceTopic } from '@/shared/api';
import { errorText } from '@/shared/lib';
import { usePaging } from '@/shared/ui';
import { asDate, Recovery, searchFiles } from '@/widgets/duplicate-review';
import { FileCopies } from './FileCopies';
import { TabCopies } from './TabCopies';

function route() {
  return location.hash.split('?')[0]?.split('/')[1] || 'tabs';
}
export function DuplicatesPage() {
  const [page, setPage] = useState(route);
  const { snapshot, online, error } = useServiceTopic('unfinished', true);
  useEffect(() => {
    const update = () => setPage(route());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  useEffect(() => {
    if (page === 'unfinished' && online && !error && snapshot?.length === 0) location.replace('#duplicates/history');
  }, [page, online, error, snapshot]);
  return (
    <Stack spacing={2}>
      <Tabs variant="scrollable" value={page === 'unfinished' && !snapshot?.length ? false : page}>
        <Tab component="a" href="#duplicates/tabs" value="tabs" label="Вкладки" />
        <Tab component="a" href="#duplicates/files" value="files" label="Файлы" />
        <Tab component="a" href="#duplicates/fragments" value="fragments" label="Фрагменты" />
        <Tab component="a" href="#duplicates/not-duplicates" value="not-duplicates" label="Не дубликаты" />
        <Tab component="a" href="#duplicates/history" value="history" label="История объединений" />
        {!!snapshot?.length && (
          <Tab
            component="a"
            href="#duplicates/unfinished"
            value="unfinished"
            label={`Незавершённые (${snapshot.length})`}
          />
        )}
      </Tabs>
      {page === 'unfinished' ? (
        <>
          {(!online || error) && <Alert severity="error">{error || 'Нет подключения к Tidy Reel'}</Alert>}
          {snapshot?.map((item) => (
            <Recovery key={item.id} item={item} />
          ))}
        </>
      ) : page === 'history' ? (
        <History />
      ) : page === 'files' || page === 'fragments' || page === 'not-duplicates' ? (
        <FileCopies key={page} section={page} />
      ) : (
        <TabCopies />
      )}
    </Stack>
  );
}
type Snapshot = {
  at: string;
  version: string;
  removed: string[];
  result: string;
  modified?: string;
  sympathy?: number;
  inputs?: { id: number; path: string }[];
  choices?: { sources?: Record<string, number> };
  related?: { result: string; version: string; removed: string[] }[];
};
const historyFields: Record<string, string> = {
  version: 'Версия',
  name: 'Имя',
  folder: 'Папка',
  modified: 'Дата изменения',
  sympathy: 'Симпатия',
};

function History() {
  const [rows, setRows] = useState<Snapshot[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    void searchFiles({ section: 'history', scope: 'archive', folders: [] })
      .then((data) => setRows(data.history.map((s) => JSON.parse(s))))
      .catch((e) => setError(errorText(e)));
  }, []);
  const { visible, footer } = usePaging(rows, {});
  return (
    <>
      {error && <Alert severity="error">{error}</Alert>}
      {visible.map((row) => (
        <Stack key={JSON.stringify(row)} sx={{ overflowWrap: 'anywhere' }}>
          <strong>
            {row.at} · {row.result}
          </strong>
          <span>Версия · {row.version}</span>
          {row.modified && <span>Дата изменения · {asDate(row.modified)}</span>}
          {row.sympathy != null && <span>Симпатия · {row.sympathy}</span>}
          {Object.entries(row.choices?.sources ?? {}).map(([field, id]) => (
            <span key={field}>
              {historyFields[field] ?? field} · {row.inputs?.find((input) => input.id === id)?.path ?? id}
            </span>
          ))}
          {row.related?.map((version) => (
            <Stack key={version.result} sx={{ pl: 2 }}>
              <span>Связанная версия · {version.result}</span>
              <span>Источник · {version.version}</span>
              {version.removed.map((path) => (
                <span key={path}>Удалён · {path}</span>
              ))}
            </Stack>
          ))}
          {row.removed.map((path) => (
            <span key={path}>Удалён · {path}</span>
          ))}
        </Stack>
      ))}
      {footer}
    </>
  );
}
