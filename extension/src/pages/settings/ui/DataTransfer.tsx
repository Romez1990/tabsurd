import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import FileUploadOutlinedIcon from '@mui/icons-material/FileUploadOutlined';
import SearchIcon from '@mui/icons-material/Search';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import InputAdornment from '@mui/material/InputAdornment';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useEffect, useMemo, useRef, useState } from 'react';
import { findExistingSavedIds, listSaved, liveTabs, matchesQuery, type SavedItem, savedTitle } from '@/entities/saved';
import { errorText, formatDateTime } from '@/shared/lib';
import { applyBackup, collectBackup, type ImportResult } from '../api/transfer';
import {
  BACKUP_SECTIONS,
  type BackupSection,
  backupFileName,
  parseBackupFile,
  toBackupFile,
} from '../model/backup-file';
import { chooseFromFiles, countSections, type ImportedSaved, type ReadFile, savedOfFiles } from '../model/import-plan';

const SECTION_LABELS: Record<BackupSection, string> = {
  saved: 'Сохранённые окна и группы',
  settings: 'Настройки',
  history: 'История окон и закрытые вкладки',
  searchHistory: 'История поиска',
};

/** Sections marked in an export by default (docs/extension/pages/settings.md, section 8). */
const EXPORT_DEFAULTS: ReadonlySet<BackupSection> = new Set(['saved', 'settings', 'searchHistory']);

interface Status {
  text: string;
  error: boolean;
}

/**
 * Export and import of what the extension keeps itself (docs/extension/pages/settings.md, section 8).
 */
export function DataTransfer() {
  const [status, setStatus] = useState<Status | null>(null);
  return (
    <Stack spacing={3}>
      <ExportForm onStatus={setStatus} />
      <ImportForm onStatus={setStatus} />
      {status && <Alert severity={status.error ? 'error' : 'success'}>{status.text}</Alert>}
    </Stack>
  );
}

interface FormProps {
  onStatus: (status: Status | null) => void;
}

function ExportForm({ onStatus }: FormProps) {
  const [items, setItems] = useState<SavedItem[]>([]);
  const [sections, setSections] = useState<ReadonlySet<BackupSection>>(EXPORT_DEFAULTS);
  const [savedIds, setSavedIds] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    void listSaved().then((saved) => {
      setItems(saved);
      setSavedIds(new Set(saved.map((i) => i.id)));
    });
  }, []);

  async function exportChosen() {
    try {
      const backup = await collectBackup({ sections, savedIds });
      download(JSON.stringify(toBackupFile(backup), null, 2), backupFileName());
      onStatus(null);
    } catch (e) {
      onStatus({ text: `Не экспортировано: ${errorText(e)}`, error: true });
    }
  }

  const rows = items.map((item) => ({ item, fileName: undefined, exists: false }));
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle1">Экспорт</Typography>
      <SectionChecks
        shown={new Map(BACKUP_SECTIONS.map((s) => [s, s === 'saved' ? items.length : undefined]))}
        marked={sections}
        onChange={setSections}
      />
      {sections.has('saved') && <SavedPicker rows={rows} marked={savedIds} onChange={setSavedIds} />}
      <Box>
        <Button
          startIcon={<FileDownloadOutlinedIcon />}
          onClick={() => void exportChosen()}
          disabled={sections.size === 0}
        >
          Экспорт
        </Button>
      </Box>
    </Stack>
  );
}

function download(text: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

function ImportForm({ onStatus }: FormProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<ReadFile[]>([]);
  const [existing, setExisting] = useState<ReadonlySet<string>>(new Set());
  const [sections, setSections] = useState<ReadonlySet<BackupSection>>(new Set());
  const [savedIds, setSavedIds] = useState<ReadonlySet<string>>(new Set());
  const counts = useMemo(() => countSections(files), [files]);
  const saved = useMemo(() => savedOfFiles(files), [files]);

  /** Files are read one by one; a broken file does not stop the others. */
  async function readFiles(chosen: readonly File[]) {
    const read: ReadFile[] = [];
    const failed: string[] = [];
    for (const file of chosen) {
      try {
        read.push({ name: file.name, backup: parseBackupFile(await file.text()) });
      } catch (e) {
        failed.push(`${file.name} (${errorText(e)})`);
      }
    }
    const items = savedOfFiles(read);
    const there = await findExistingSavedIds(items.map((s) => s.item.id));
    setFiles(read);
    setExisting(there);
    setSections(new Set(countSections(read).keys()));
    setSavedIds(new Set(items.flatMap((s) => (there.has(s.item.id) ? [] : [s.item.id]))));
    onStatus(failed.length > 0 ? { text: `Не импортировано: ${failed.join('; ')}`, error: true } : null);
  }

  async function importChosen() {
    try {
      const result = await applyBackup(chooseFromFiles(files, { sections, savedIds }));
      onStatus({ text: resultText(result), error: false });
      setFiles([]);
    } catch (e) {
      onStatus({ text: `Не импортировано: ${errorText(e)}`, error: true });
    }
  }

  const rows = saved.map((s: ImportedSaved) => ({ ...s, exists: existing.has(s.item.id) }));
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle1">Импорт</Typography>
      <Typography variant="body2" color="text.secondary">
        Файлы Tabsurd, BetterOneTab и SupaTabs, можно несколько сразу. Отмеченные настройки заменяют текущие целиком.
      </Typography>
      <Box>
        <Button startIcon={<FileUploadOutlinedIcon />} onClick={() => fileInput.current?.click()}>
          Выбрать файлы
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          multiple
          hidden
          onChange={(e) => {
            const chosen = [...(e.target.files ?? [])];
            e.target.value = '';
            if (chosen.length > 0) void readFiles(chosen);
          }}
        />
      </Box>
      {files.length > 0 && (
        <>
          <SectionChecks shown={counts} marked={sections} onChange={setSections} />
          {sections.has('saved') && counts.has('saved') && (
            <SavedPicker rows={rows} marked={savedIds} onChange={setSavedIds} />
          )}
          <Box>
            <Button variant="contained" onClick={() => void importChosen()} disabled={sections.size === 0}>
              Импорт
            </Button>
          </Box>
        </>
      )}
    </Stack>
  );
}

function resultText(result: ImportResult): string {
  return BACKUP_SECTIONS.flatMap((section) => {
    const counts = result[section];
    if (!counts) return [];
    if (section === 'settings') return [`${SECTION_LABELS[section]}: заменены.`];
    return [`${SECTION_LABELS[section]}: добавлено ${counts.added}, уже были ${counts.skipped}.`];
  }).join(' ');
}

/** Section checkboxes; only the sections in `shown`, with the number of records next to them if known. */
function SectionChecks({
  shown,
  marked,
  onChange,
}: {
  shown: ReadonlyMap<BackupSection, number | undefined>;
  marked: ReadonlySet<BackupSection>;
  onChange: (marked: ReadonlySet<BackupSection>) => void;
}) {
  const toggle = (section: BackupSection, on: boolean) => {
    const next = new Set(marked);
    if (on) next.add(section);
    else next.delete(section);
    onChange(next);
  };
  return (
    <Stack>
      {BACKUP_SECTIONS.filter((s) => shown.has(s)).map((section) => {
        const count = shown.get(section);
        const label =
          section !== 'settings' && count !== undefined
            ? `${SECTION_LABELS[section]} (${count})`
            : SECTION_LABELS[section];
        return (
          <FormControlLabel
            key={section}
            control={<Checkbox checked={marked.has(section)} onChange={(e) => toggle(section, e.target.checked)} />}
            label={label}
          />
        );
      })}
    </Stack>
  );
}

interface PickerRow {
  item: SavedItem;
  fileName: string | undefined;
  /** Already in "Saved": shown grey and cannot be marked. */
  exists: boolean;
}

/** Saved records with checkboxes, "Select all" and search by name; only whole windows and groups are chosen. */
function SavedPicker({
  rows,
  marked,
  onChange,
}: {
  rows: readonly PickerRow[];
  marked: ReadonlySet<string>;
  onChange: (marked: ReadonlySet<string>) => void;
}) {
  const [query, setQuery] = useState('');
  const shown = rows.filter((r) => matchesQuery(r.item, query));
  const markable = shown.filter((r) => !r.exists);
  const allMarked = markable.length > 0 && markable.every((r) => marked.has(r.item.id));
  const setMarked = (ids: readonly string[], on: boolean) => {
    const next = new Set(marked);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    onChange(next);
  };

  return (
    <Stack spacing={1} sx={{ pl: 4 }}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <FormControlLabel
          control={
            <Checkbox
              checked={allMarked}
              indeterminate={!allMarked && markable.some((r) => marked.has(r.item.id))}
              onChange={(e) =>
                setMarked(
                  markable.map((r) => r.item.id),
                  e.target.checked,
                )
              }
            />
          }
          label="Выбрать все"
        />
        <TextField
          size="small"
          placeholder="Поиск по названию"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
        />
      </Stack>
      <Box sx={{ maxHeight: 360, overflowY: 'auto' }}>
        {shown.map(({ item, fileName, exists }) => (
          <FormControlLabel
            key={item.id}
            sx={{ display: 'flex', color: exists ? 'text.disabled' : undefined }}
            control={
              <Checkbox
                size="small"
                disabled={exists}
                checked={!exists && marked.has(item.id)}
                onChange={(e) => setMarked([item.id], e.target.checked)}
              />
            }
            label={<SavedRowText item={item} fileName={fileName} exists={exists} />}
          />
        ))}
      </Box>
    </Stack>
  );
}

function SavedRowText({ item, fileName, exists }: PickerRow) {
  const details = [
    item.kind === 'window' ? 'Окно' : 'Группа',
    `${liveTabs(item).length} вкладок`,
    formatDateTime(item.savedAt),
    ...(fileName ? [fileName] : []),
    ...(exists ? ['уже есть'] : []),
  ];
  return (
    <Box>
      <Typography variant="body2">{savedTitle(item)}</Typography>
      <Typography variant="caption" color="text.secondary">
        {details.join(' · ')}
      </Typography>
    </Box>
  );
}
