import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import CloseIcon from '@mui/icons-material/Close';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import type { ComponentProps, ReactNode } from 'react';
import { SEARCH_FIELD_ATTRIBUTE } from '@/shared/lib';
import { AsyncIconButton } from './AsyncButton';
import { SmartHint } from './SmartHint';

interface SearchProps {
  input: string;
  setInput: (input: string) => void;
  onRun: (text: string) => void;
  options?: readonly string[];
  onForget?: (text: string) => Promise<void>;
  hint: ComponentProps<typeof SmartHint>['rows'];
  autoFocus?: boolean;
  error?: string;
}

export function SmartSearch({
  input,
  setInput,
  onRun,
  options = [],
  onForget,
  hint,
  autoFocus = false,
  error,
}: SearchProps) {
  return (
    <Stack direction="row" spacing={1} sx={{ flex: 1, minWidth: 250, alignItems: 'center' }}>
      <Autocomplete
        freeSolo
        fullWidth
        options={options}
        filterOptions={(o) => o}
        inputValue={input}
        onInputChange={(_, value) => setInput(value)}
        onChange={(_, value, reason) => {
          if (reason === 'clear') void onRun('');
          if (typeof value === 'string' && value) {
            setInput(value);
            void onRun(value);
          }
        }}
        renderOption={({ key, ...props }, option) => (
          <Box component="li" key={key} {...props} sx={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>{option}</span>
            <AsyncIconButton
              size="small"
              aria-label="Забыть запрос"
              onClick={(e) => {
                e.stopPropagation();
                return onForget?.(option);
              }}
            >
              <CloseIcon fontSize="small" />
            </AsyncIconButton>
          </Box>
        )}
        renderInput={(params) => (
          <TextField
            {...params}
            {...{ [SEARCH_FIELD_ATTRIBUTE]: true }}
            autoFocus={autoFocus}
            size="small"
            error={!!error}
            helperText={error}
            placeholder="Поиск: Enter — найти"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !(e.nativeEvent as KeyboardEvent).isComposing) {
                e.preventDefault();
                void onRun(input);
              }
            }}
          />
        )}
      />
      <SmartHint rows={hint} />
    </Stack>
  );
}

export function SmartSort<T extends string>({
  sort,
  direction,
  onSort,
  onDirection,
  children,
}: {
  sort: T;
  direction: 'asc' | 'desc';
  onSort: (sort: T) => void;
  onDirection: (direction: 'asc' | 'desc') => void;
  children: ReactNode;
}) {
  return (
    <>
      <ToggleButtonGroup
        size="small"
        sx={{ flexWrap: 'wrap' }}
        exclusive
        value={sort}
        onChange={(_, value: T | null) => {
          if (!value) return;
          onSort(value);
        }}
      >
        {children}
      </ToggleButtonGroup>
      <AsyncIconButton
        size="small"
        aria-label={direction === 'desc' ? 'По убыванию' : 'По возрастанию'}
        title={direction === 'desc' ? 'По убыванию' : 'По возрастанию'}
        onClick={() => {
          const next = direction === 'desc' ? 'asc' : 'desc';
          return onDirection(next);
        }}
      >
        {direction === 'desc' ? <ArrowDownwardIcon /> : <ArrowUpwardIcon />}
      </AsyncIconButton>
    </>
  );
}
