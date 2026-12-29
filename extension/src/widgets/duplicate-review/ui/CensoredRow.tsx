import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import MergeIcon from '@mui/icons-material/Merge';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Collapse from '@mui/material/Collapse';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useState } from 'react';
import { errorText, playbackMenu } from '@/shared/lib';
import { baseName, type Copy, openReviewFile } from '../api/files';
import { type CensoredVersion, censoredPath, chooseCensored, isKept, keepOnly, suffixError } from '../model/censored';

type RowProps = {
  files: Pick<Copy, 'id'>[];
  token: string;
  target: string;
  versions: CensoredVersion[];
  manual: boolean;
  change: (versions?: CensoredVersion[]) => void;
};

type CardProps = Pick<RowProps, 'token' | 'target' | 'versions' | 'change'> & {
  item: CensoredVersion;
  kept: CensoredVersion[];
};

/** Extend the original comparison table so horizontal scrolling keeps each family together. */
export function CensoredRow({ files, manual, ...props }: RowProps) {
  const { versions, change } = props;
  if (!versions.length) return null;
  const kept = versions.filter(isKept);
  return (
    <tr>
      <th scope="row" style={{ verticalAlign: 'top' }}>
        <Stack spacing={0.5} sx={{ alignItems: 'flex-start', pt: 1 }}>
          <Typography variant="subtitle2">Цензурированные версии</Typography>
          <Typography variant="body2" color="text.secondary" aria-live="polite">
            Останется {kept.length} из {versions.length}
          </Typography>
          {manual && (
            <Button size="small" onClick={() => change()}>
              Автовыбор
            </Button>
          )}
        </Stack>
      </th>
      {files.map((file) => {
        const column = versions.filter((item) => item.original === file.id);
        return (
          <td key={file.id} style={{ verticalAlign: 'top' }}>
            <Stack spacing={1}>
              {column.length ? (
                column.map((item) => <CensoredCard key={item.choice.source} item={item} kept={kept} {...props} />)
              ) : (
                <Typography color="text.secondary" sx={{ p: 1 }}>
                  —
                </Typography>
              )}
            </Stack>
          </td>
        );
      })}
    </tr>
  );
}

function CensoredCard({ item, versions, kept, token, target, change }: CardProps) {
  const { choice, number } = item;
  const { source, version } = choice;
  const selected = isKept(item);
  const showSuffix = selected && kept.length > 1;
  const problem = showSuffix ? suffixError(versions, choice, target) : '';
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const filename = baseName(source);
  const playLabel = `Воспроизвести №${number} · ${filename}`;
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  async function play() {
    setPlaying(true);
    setError('');
    const timer = setTimeout(() => setLoading(true), 200);
    try {
      await openReviewFile({ token, action: 'play', related: choice });
    } catch (e) {
      setError(errorText(e));
    } finally {
      clearTimeout(timer);
      setLoading(false);
      setPlaying(false);
    }
  }

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 1.5,
        overflowWrap: 'anywhere',
        borderColor: selected ? 'primary.main' : 'divider',
        bgcolor: selected ? 'action.selected' : 'background.paper',
      }}
    >
      <Stack spacing={1}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Chip size="small" color={selected ? 'primary' : 'default'} label={`№${number}`} />
          <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }}>
            {filename}
          </Typography>
          <Tooltip title={playLabel} describeChild>
            <span>
              <IconButton
                color="primary"
                onContextMenu={(event) =>
                  playbackMenu(event, () => openReviewFile({ token, action: 'play', related: choice }, true))
                }
                aria-label={playLabel}
                disabled={playing}
                loading={loading}
                onClick={play}
              >
                <PlayArrowIcon />
              </IconButton>
            </span>
          </Tooltip>
        </Stack>
        {error && <Alert severity="error">Не удалось воспроизвести видео. {error} Повторите запуск.</Alert>}
        {showSuffix || !selected ? (
          <Select
            fullWidth
            size="small"
            sx={{ typography: 'body2' }}
            value={version}
            inputProps={{ 'aria-label': `Действие с версией №${number}` }}
            onChange={(event) => {
              const value = event.target.value;
              change(value === 'only' ? keepOnly(versions, source) : chooseCensored(versions, source, value, target));
            }}
          >
            <MenuItem value={source}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <CheckCircleOutlineIcon fontSize="small" color="primary" />
                <span>{selected ? 'Оставить' : 'Оставить отдельно'}</span>
              </Stack>
            </MenuItem>
            <MenuItem value="only">Оставить только эту</MenuItem>
            {kept
              .filter((other) => other !== item)
              .map((other) => (
                <MenuItem key={other.choice.source} value={other.choice.source}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <MergeIcon fontSize="small" color="action" />
                    <span>Объединить с №{other.number}</span>
                  </Stack>
                </MenuItem>
              ))}
          </Select>
        ) : (
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', color: 'primary.main', px: 1.5, py: 1 }}>
            <CheckCircleOutlineIcon fontSize="small" />
            <Typography variant="subtitle2">Оставить</Typography>
          </Stack>
        )}
      </Stack>
      <Collapse in={showSuffix} unmountOnExit timeout={reducedMotion ? 0 : 'auto'}>
        <TextField
          size="small"
          fullWidth
          margin="normal"
          label="Суффикс"
          value={choice.suffix}
          error={!!problem}
          helperText={problem || baseName(censoredPath(target, choice))}
          onChange={(event) =>
            change(
              versions.map((other) =>
                other === item ? { ...item, choice: { ...choice, suffix: event.target.value } } : other,
              ),
            )
          }
        />
      </Collapse>
    </Paper>
  );
}
