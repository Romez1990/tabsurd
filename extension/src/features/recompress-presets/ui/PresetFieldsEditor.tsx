import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Slider from '@mui/material/Slider';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { FramePicker } from '@/entities/watch';
import { SMART_TIME_HINT, SmartHint } from '@/shared/ui';
import {
  describeStep,
  type FullPresetFields,
  type PresetFields,
  SLIDERS,
  type SliderDef,
  type SliderField,
  trimError,
} from '../model/fields';

/** Form order, the same for "Download", "Compression queue" and settings (docs/extension/queues.md, section 1). */
const ORDER: SliderField[] = ['resolution', 'crf', 'fps', 'speed', 'opus_kbps', 'grain'];
const ORDERED = ORDER.map((field) => SLIDERS.find((s) => s.field === field)!);

/** Width of the column with "Reset" or the caption of an unset field, so the fields line up. */
const OWN_COLUMN_WIDTH = 190;

/**
 * Preset fields (tidy-reel/docs/recompress.md, section 2; docs/extension/pages/settings.md). `base` is what an unset
 * field takes: such a field is faded with the caption `baseCaption`; any change sets it, "Reset" unsets it again.
 * The same editor is used in the "Download" window and the "Compression queue" for one-time edits.
 */
export function PresetFieldsEditor({
  fields,
  videos,
  base,
  baseCaption = 'как в «По умолчанию»',
  onChange,
}: {
  fields: PresetFields;
  videos?: { id: number; path: string }[] | undefined;
  /** None means "Default" is being edited: it sets every field. */
  base?: FullPresetFields | undefined;
  baseCaption?: string;
  onChange: (fields: PresetFields) => void;
}) {
  const full = { ...base, ...fields } as FullPresetFields;
  const set = (changed: PresetFields) => onChange({ ...fields, ...changed });
  const reset = (key: keyof PresetFields) => {
    const next = { ...fields };
    delete next[key];
    onChange(next);
  };
  const disabled = !full.enabled;
  const own = (key: keyof PresetFields, children: ReactNode) =>
    base ? (
      <OwnField isSet={key in fields} caption={baseCaption} onReset={() => reset(key)}>
        {children}
      </OwnField>
    ) : (
      children
    );

  return (
    <Stack spacing={2}>
      {own(
        'enabled',
        <FormControlLabel
          control={<Checkbox checked={full.enabled} onChange={(_, on) => set({ enabled: on })} />}
          label="Сжимать"
        />,
      )}
      {ORDERED.map((def) => (
        <Box key={def.field}>
          {own(
            def.field,
            <SliderRow
              def={def}
              value={full[def.field]}
              disabled={disabled}
              onChange={(v) => set({ [def.field]: v } as PresetFields)}
            />,
          )}
        </Box>
      ))}
      {own(
        'normalize',
        <FormControlLabel
          disabled={disabled}
          control={<Checkbox checked={full.normalize} onChange={(_, on) => set({ normalize: on })} />}
          label="Нормализовать звук (−14 LUFS)"
        />,
      )}
      {own(
        'crop_borders',
        <FormControlLabel
          disabled={disabled}
          control={<Checkbox checked={full.crop_borders} onChange={(_, on) => set({ crop_borders: on })} />}
          label="Обрезать неподвижные рамки"
        />,
      )}
      <Montage videos={videos ?? []} full={full} set={set} own={own} disabled={disabled} />
    </Stack>
  );
}

/** A field of a preset that may leave it unset: faded with the caption, or "Reset" once it is set. */
function OwnField({
  isSet,
  caption,
  onReset,
  children,
}: {
  isSet: boolean;
  caption: string;
  onReset: () => void;
  children: ReactNode;
}) {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flex: 1 }}>
      <Box sx={{ flex: 1, opacity: isSet ? 1 : 0.5 }}>{children}</Box>
      <Box sx={{ width: OWN_COLUMN_WIDTH, flexShrink: 0 }}>
        {isSet ? (
          <Button size="small" onClick={onReset}>
            Сбросить
          </Button>
        ) : (
          <Typography variant="caption" color="text.secondary">
            {caption}
          </Typography>
        )}
      </Box>
    </Stack>
  );
}

function SliderRow({
  def,
  value,
  disabled,
  onChange,
}: {
  def: SliderDef;
  value: number;
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  const index = Math.max(
    0,
    def.steps.findIndex((s) => s.value === value),
  );
  const step = def.steps[index]!;
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <Box sx={{ width: 200, flexShrink: 0 }}>
        <Tooltip title={def.hint ?? ''}>
          <Typography variant="body2">{def.title}</Typography>
        </Tooltip>
      </Box>
      <Slider
        disabled={disabled}
        min={0}
        max={def.steps.length - 1}
        step={1}
        marks
        value={index}
        onChange={(_, i) => onChange(def.steps[i as number]!.value)}
        valueLabelDisplay="auto"
        valueLabelFormat={(i) => def.steps[i]!.label}
        sx={{ flex: 1 }}
      />
      <Typography variant="body2" color="text.secondary" sx={{ width: 260, flexShrink: 0 }}>
        {step.label} · {describeStep(def, step)}
      </Typography>
    </Stack>
  );
}

function TrimField({
  label,
  value,
  end,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  end: boolean;
  disabled: boolean;
  onChange: (v: string) => void;
}) {
  const error = trimError(value, end);
  return (
    <TextField
      size="small"
      label={label}
      placeholder={end ? '-94f, -10.25, 3:40.5' : '94f, 12.5, 0:12.5'}
      value={value}
      disabled={disabled}
      error={Boolean(error)}
      helperText={error || ' '}
      onChange={(e) => onChange(e.target.value)}
      sx={{ width: 220 }}
    />
  );
}

const sides = ['crop_left', 'crop_top', 'crop_right', 'crop_bottom'] as const;
type Side = (typeof sides)[number];
type Edge = 'start' | 'end';
type Pick = { row: number; edge: Edge } | 'crop';

function Montage({
  videos,
  full,
  set,
  own,
  disabled,
}: {
  videos: { id: number; path: string }[];
  full: FullPresetFields;
  set: (v: PresetFields) => void;
  own: (key: keyof PresetFields, child: ReactNode) => ReactNode;
  disabled: boolean;
}) {
  const [id, select] = useState<number>();
  const [pick, open] = useState<Pick>();
  const [draft, update] = useState<Partial<Record<Side, string>>>({});
  const [zoom, magnify] = useState(1);
  const video = videos.find((v) => v.id === id) ?? videos[0];
  const rows = [{ start: full.trim_start ?? '', end: full.trim_end ?? '' }, ...(full.extra_clips ?? [])];
  const [keys, setKeys] = useState(() => Array.from({ length: 64 }, (_, i) => `clip-${i}`));
  const replace = (next: typeof rows) => {
    const moved = next.map((row) => keys[rows.indexOf(row)]!);
    setKeys([...moved, ...keys.filter((k) => !moved.includes(k))]);
    set({ trim_start: next[0]!.start, trim_end: next[0]!.end, extra_clips: next.slice(1) });
  };
  const change = (i: number, edge: Edge, v: string) =>
    i === 0
      ? set(edge === 'start' ? { trim_start: v } : { trim_end: v })
      : set({ extra_clips: rows.slice(1).map((row, n) => (n + 1 === i ? { ...row, [edge]: v } : row)) });
  const rotation = full.rotation ?? 0;
  const start = (fps: number, count: number) => {
    if (!pick || pick === 'crop') return 0;
    const end = pick.edge === 'end';
    const text = rows[pick.row]?.[pick.edge].trim().toLowerCase() ?? '';
    if (!text) return end ? count - 1 : 0;
    const value = text.replace(/^-/, '');
    const n = value.endsWith('f')
      ? Number(value.slice(0, -1))
      : Math.round(value.split(':').reduce((a, b) => a * 60 + Number(b), 0) * fps);
    return Number.isFinite(n)
      ? Math.min(count - 1, Math.max(0, (text.startsWith('-') ? count - n : n) - Number(end)))
      : 0;
  };
  return (
    <>
      {own(
        'rotation',
        <Stack direction="row" spacing={1}>
          {([0, 270, 180, 90] as const).map((r, i) => (
            <Button
              key={r}
              disabled={disabled}
              aria-pressed={rotation === r}
              variant={rotation === r ? 'contained' : 'outlined'}
              onClick={() => set({ rotation: r })}
            >
              {['Без поворота', '↶ 90°', '180°', '↷ 90°'][i]}
            </Button>
          ))}
        </Stack>,
      )}
      {(['flip_horizontal', 'flip_vertical'] as const).map((key, i) => (
        <Box key={key}>
          {own(
            key,
            <FormControlLabel
              disabled={disabled}
              control={<Checkbox checked={!!full[key]} onChange={(_, on) => set({ [key]: on })} />}
              label={i ? 'Отразить по вертикали' : 'Отразить по горизонтали'}
            />,
          )}
        </Box>
      ))}
      {video && (
        <TextField
          select
          slotProps={{ select: { native: true } }}
          value={video.id}
          label="Видео для просмотра"
          onChange={(e) => select(Number(e.target.value))}
        >
          {videos.map((v) => (
            <option key={v.id} value={v.id}>
              {v.path}
            </option>
          ))}
        </TextField>
      )}
      <Typography>Обрезка кадра · 20 пикселей или 20%</Typography>
      {sides.map((key, i) => (
        <Box key={key}>
          {own(
            key,
            <TextField
              size="small"
              label={['Слева', 'Сверху', 'Справа', 'Снизу'][i]}
              disabled={disabled}
              value={full[key] ?? ''}
              error={!/^(?:[0-9]{1,6}|[0-9]{1,2}(?:\.[0-9]{1,6})?%)?$/.test(full[key]?.trim() ?? '')}
              onChange={(e) => set({ [key]: e.target.value })}
            />,
          )}
        </Box>
      ))}
      {video && (
        <Button
          disabled={disabled}
          onClick={() => {
            update({});
            open('crop');
          }}
        >
          Выбрать область кадра
        </Button>
      )}
      <Stack direction="row">
        <Typography>Оставить фрагменты</Typography>
        <SmartHint rows={SMART_TIME_HINT} />
      </Stack>
      {rows.map((row, i) => (
        <Stack
          key={keys[i]}
          spacing={1}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            const data = e.dataTransfer.getData('application/x-trim-row');
            if (!data || disabled || !rows[Number(data)]) return;
            const next = [...rows];
            next.splice(i, 0, ...next.splice(Number(data), 1));
            replace(next);
          }}
        >
          <Stack direction="row">
            <Button
              draggable={!disabled}
              disabled={disabled}
              onDragStart={(e) => e.dataTransfer.setData('application/x-trim-row', String(i))}
            >
              ⠿ {i + 1}
            </Button>
            {rows.length > 1 && (
              <Button disabled={disabled} onClick={() => replace(rows.filter((_, n) => n !== i))}>
                Удалить
              </Button>
            )}
          </Stack>
          {(['start', 'end'] as const).map((edge) => {
            const field = (
              <Stack direction="row">
                <TrimField
                  label={edge === 'start' ? 'Начало' : 'Конец'}
                  value={row[edge]}
                  end={edge === 'end'}
                  disabled={disabled}
                  onChange={(v) => change(i, edge, v)}
                />
                {video && (
                  <Button disabled={disabled} onClick={() => open({ row: i, edge })}>
                    Кадр
                  </Button>
                )}
              </Stack>
            );
            return <Box key={edge}>{i ? field : own(edge === 'start' ? 'trim_start' : 'trim_end', field)}</Box>;
          })}
        </Stack>
      ))}
      {own(
        'extra_clips',
        <Button
          disabled={disabled || rows.length >= 64}
          onClick={() => set({ extra_clips: [...rows.slice(1), { start: '', end: '' }] })}
        >
          Добавить фрагмент
        </Button>,
      )}
      {video && pick && (
        <FramePicker
          key={video.id}
          fileId={video.id}
          onClose={() => open(undefined)}
          selection={{
            title:
              pick === 'crop' ? 'Перетащите границы кадра' : pick.edge === 'start' ? 'Первый кадр' : 'Последний кадр',
            start,
            choose: (index) => {
              if (pick === 'crop') set(draft);
              else change(pick.row, pick.edge, `${String(index + Number(pick.edge === 'end'))}f`);
            },
            render: (url, w, h) => {
              if (!w || !h) return <img src={url} alt="" />;
              const [width, height] = rotation % 180 ? [h, w] : [w, h];
              const [left = 0, top = 0, right = 0, bottom = 0] = sides.map((side, i) => {
                const text = (draft[side] ?? full[side] ?? '').trim();
                return text.endsWith('%')
                  ? Math.round((parseFloat(text) * (i % 2 ? height : width)) / 100)
                  : Number(text) || 0;
              });
              const x2 = width - right,
                y2 = height - bottom;
              return (
                <Box sx={{ width: '100%', overflow: 'auto' }}>
                  <Button
                    sx={{ position: 'sticky', left: 0, color: 'white' }}
                    onClick={() => magnify(zoom === 4 ? 1 : zoom * 2)}
                  >
                    ×{zoom}
                  </Button>
                  <svg
                    viewBox={`0 0 ${width} ${height}`}
                    style={{ display: 'block', width: `${zoom * 100}%`, touchAction: 'none' }}
                  >
                    <title>Границы кадра</title>
                    <image
                      href={url}
                      width={w}
                      height={h}
                      x={-w / 2}
                      y={-h / 2}
                      transform={
                        'translate(' +
                        width / 2 +
                        ' ' +
                        height / 2 +
                        ') scale(' +
                        (full.flip_horizontal ? -1 : 1) +
                        ' ' +
                        (full.flip_vertical ? -1 : 1) +
                        ') rotate(' +
                        rotation +
                        ')'
                      }
                    />
                    <path
                      fill="black"
                      opacity=".55"
                      fillRule="evenodd"
                      d={
                        'M0 0 H' +
                        width +
                        ' V' +
                        height +
                        ' H0 Z M' +
                        left +
                        ' ' +
                        top +
                        ' H' +
                        x2 +
                        ' V' +
                        y2 +
                        ' H' +
                        left +
                        ' Z'
                      }
                    />
                    {pick === 'crop' &&
                      sides.map((side, i) => (
                        <line
                          key={side}
                          x1={i === 2 ? x2 : left}
                          x2={i === 0 ? left : x2}
                          y1={i === 3 ? y2 : top}
                          y2={i === 1 ? top : y2}
                          stroke="#51dfff"
                          strokeWidth={Math.max(w, h) / 90}
                          style={{ cursor: i % 2 ? 'ns-resize' : 'ew-resize' }}
                          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
                          onPointerMove={(e) => {
                            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
                            const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                              e.currentTarget.ownerSVGElement!.getScreenCTM()!.inverse(),
                            );
                            const value = [pt.x, pt.y, width - pt.x, height - pt.y][i]!;
                            const max = [x2, y2, width - left, height - top][i]! - 2;
                            update((prev) => ({
                              ...prev,
                              [side]: String(Math.max(0, Math.min(max, Math.round(value)))),
                            }));
                          }}
                        />
                      ))}
                  </svg>
                </Box>
              );
            },
          }}
        />
      )}
    </>
  );
}
