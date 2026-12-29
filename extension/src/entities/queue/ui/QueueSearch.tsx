import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import { useEffect, useState } from 'react';
import { errorText, parseQuery } from '@/shared/lib';
import { SMART_SEARCH_HINT, SmartSearch, SmartSort } from '@/shared/ui';
import { KINDS, type QueueState, SORTS, type View } from '../model/address';
import { QUEUE_PRIORITIES } from './QueuePriority';

const TITLES = {
  queue: 'По очереди',
  relevance: 'По совпадению',
  date: 'По дате добавления',
  name: 'По названию',
  priority: 'По приоритету',
};
const KIND_NAMES = { video: 'Видео', channel: 'Канал', subscription: 'Подписка', redownload: 'Повторное скачивание' };

function FilterMenu<T extends string | number>({
  title,
  items,
  value,
  label,
  onChange,
}: {
  title: string;
  items: readonly T[];
  value: T[];
  label: (item: T) => string;
  onChange: (items: T[]) => void;
}) {
  const [anchor, open] = useState<HTMLElement | null>(null);
  return (
    <>
      <Button
        size="small"
        color="inherit"
        variant="outlined"
        sx={{ color: 'text.secondary', borderColor: 'divider', bgcolor: 'action.hover', textTransform: 'none' }}
        aria-haspopup="menu"
        aria-expanded={!!anchor}
        onClick={(e) => open(e.currentTarget)}
      >
        {title}
        {value.length ? ` (${value.map(label).join(', ')})` : ''} ▾
      </Button>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => open(null)}>
        {items.map((item) => (
          <MenuItem
            key={item}
            dense
            role="menuitemcheckbox"
            aria-checked={value.includes(item)}
            onClick={() => onChange(items.filter((v) => (v === item ? !value.includes(v) : value.includes(v))))}
          >
            <Checkbox size="small" checked={value.includes(item)} tabIndex={-1} sx={{ p: 0.5, mr: 1 }} />
            {label(item)}
          </MenuItem>
        ))}
        <MenuItem
          dense
          disabled={!value.length}
          onClick={() => {
            onChange([]);
            open(null);
          }}
        >
          Сбросить
        </MenuItem>
      </Menu>
    </>
  );
}

export function QueueSearch({
  address,
  change,
  downloads,
}: {
  address: QueueState;
  change: (next: QueueState) => void;
  downloads: boolean;
}) {
  const [input, setInput] = useState(address.query ?? '');
  const [error, setError] = useState('');
  useEffect(() => {
    setInput(address.query ?? '');
    setError('');
  }, [address.query]);
  function update(patch: Partial<QueueState>) {
    const { job, ...state } = address;
    change({ ...state, ...patch, page: 1 });
  }
  function run(text: string) {
    try {
      parseQuery(text, 'queue');
    } catch (e) {
      setError(errorText(e));
      return;
    }
    setError('');
    update({ query: text.trim() });
  }
  return (
    <Stack spacing={0.5}>
      <Stack direction="row" useFlexGap spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <SmartSearch
          input={input}
          setInput={setInput}
          onRun={run}
          error={error}
          hint={[
            ...SMART_SEARCH_HINT.slice(0, 5),
            ['name:', 'Название видео, как без префикса'],
            ['model:', 'Модель из папки видео'],
            ['group:', 'Название группы'],
            ['path:', downloads ? 'Адрес или папка видео' : 'Путь исходного файла'],
            ['https://example.org/a', 'Ссылка без префикса означает path:'],
            ['any:(rain | snow)', 'Любое поле'],
          ]}
        />
        <FilterMenu
          title="Приоритет"
          items={QUEUE_PRIORITIES}
          value={address.priorities ?? []}
          label={String}
          onChange={(priorities) => update({ priorities })}
        />
        {downloads && (
          <FilterMenu
            title="Тип"
            items={KINDS}
            value={address.kinds ?? []}
            label={(k) => KIND_NAMES[k]}
            onChange={(kinds) => update({ kinds })}
          />
        )}
      </Stack>
      <Stack direction="row" sx={{ alignItems: 'center' }}>
        <SmartSort<View['sort']>
          sort={address.sort ?? 'queue'}
          direction={address.direction ?? 'desc'}
          onSort={(sort) => update({ sort })}
          onDirection={(direction) => update({ direction })}
        >
          {SORTS.map((sort) => (
            <ToggleButton key={sort} value={sort}>
              {TITLES[sort]}
            </ToggleButton>
          ))}
        </SmartSort>
      </Stack>
    </Stack>
  );
}
