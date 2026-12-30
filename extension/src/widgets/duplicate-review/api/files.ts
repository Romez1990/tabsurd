import { connectedClient, type LocalServiceSchemas as S, serviceErrorText } from '@/shared/api';
import { singleFlight } from '@/shared/lib';
export type Search = S['Search'];
export type Cluster = S['Cluster'];
export type Copy = S['Copy'];
export type Results = S['Results'];
export type Decision = S['Decision'];
async function client() {
  const c = await connectedClient();
  if (!c) throw new Error('Подключите Tidy Reel в настройках.');
  return c;
}
export async function searchFiles(body: Search) {
  const { data, error, response } = await (await client()).POST('/api/duplicates/search', { body });
  if (!data) throw new Error(serviceErrorText(response.status, error));
  return data;
}
export const openReviewFile = singleFlight(async function openReviewFile(
  body: S['DuplicateFileAction'],
  enqueue: boolean = false,
) {
  const { error, response } = await (await client()).POST('/api/duplicates/file', {
    body,
    params: { query: { enqueue } },
  });
  if (!response.ok) throw new Error(serviceErrorText(response.status, error));
});
export type RelatedChoice = S['RelatedChoice'];
export async function loadRelated(body: Decision) {
  const { data, error, response } = await (await client()).POST('/api/duplicates/related', { body });
  if (!data) throw new Error(serviceErrorText(response.status, error));
  return data;
}
export async function decide(body: Decision) {
  const { data, error, response } = await (await client()).POST('/api/duplicates/decide', { body });
  if (!response.ok || data === undefined) throw new Error(serviceErrorText(response.status, error));
  return data;
}
export function baseName(path: string) {
  return path.split(/[\\/]/).at(-1) ?? path;
}
export function folderOf(path: string) {
  return path.slice(0, -baseName(path).length).replace(/(?<!:)[\\/]$/, '');
}
export function stem(path: string) {
  return baseName(path).replace(/\.[^.]*$/, '');
}
export function duration(seconds: number) {
  const total = Math.round(seconds);
  return [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60]
    .slice(total >= 3600 ? 0 : 1)
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}
export function picture(f: Copy) {
  const r = f.resolution;
  return [r >= 2160 ? '4K' : r >= 1440 ? '2K' : r ? `${r}p` : '', f.fps ? `${Number(f.fps.toFixed(2))} FPS` : '']
    .filter(Boolean)
    .join(' · ');
}
export function quality(f: Copy) {
  return [picture(f), f.duration ? `Длительность ${duration(f.duration)}` : '', sizeOf(f.size)]
    .filter(Boolean)
    .join(' · ');
}
export function sizeOf(n: number) {
  return n < 1048576
    ? `${Math.ceil(n / 1024)} КБ`
    : n < 1073741824
      ? `${(n / 1048576).toFixed(1)} МБ`
      : `${(n / 1073741824).toFixed(2)} ГБ`;
}
export function asDate(ns: string) {
  return new Date(Number(ns) / 1000000).toLocaleString('ru-RU');
}
export function caption(group: Cluster) {
  return (
    group.decision ||
    [
      group.links.every((x) => x.kind === 'exact')
        ? 'Полное совпадение'
        : group.links.some((x) => x.kind === 'exact')
          ? 'Смешанное совпадение'
          : 'Совпадение по кадрам',
      `${Number((100 * group.degree).toFixed(1))}%`,
    ].join(' · ')
  );
}

export type StoppedMerge = S['StoppedMerge'];
export type RecoveryAction = S['Recovery']['action'];
export async function resumeMerge(key: number, action: RecoveryAction, path = '') {
  const c = await client();
  if (action === 'locate') {
    const picked = await c.POST('/api/{queue}/pick-original', { params: { path: { queue: 'downloads' } } });
    if (!picked.response.ok) throw new Error(serviceErrorText(picked.response.status, picked.error));
    if (!picked.data) return;
    path = picked.data;
  }
  const { error, response } = await c.POST('/api/duplicates/{key}/resume', {
    params: { path: { key } },
    body: { action, path },
  });
  if (!response.ok) throw new Error(serviceErrorText(response.status, error));
}

export async function previewMerge(body: Decision) {
  const { data, error, response } = await (await client()).POST('/api/duplicates/preview', { body });
  if (!data) throw new Error(serviceErrorText(response.status, error));
  return data;
}
