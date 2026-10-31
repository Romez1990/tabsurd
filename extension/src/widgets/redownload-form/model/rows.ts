import type { ChannelsMatch, MatchCandidate, RedownloadFile, RedownloadItem } from '@/entities/download';

/** One checked file of the redownload (docs/extension/pages/downloads.md, section 3) and the address it goes from. */
export interface RedownloadRow {
  file: RedownloadFile;
  /** The chosen reupload or the typed «Ссылка»; empty — the row needs a link. */
  url: string;
  /** What the search on the channels offers when it did not find exactly one video. */
  candidates: MatchCandidate[];
  /** For a file with a chosen frame: «Выбранный кадр» or «Превью с сайта»; the frame at first. */
  thumbnail: 'frame' | 'site';
}

/** The main reupload is chosen at once; without reuploads the link is empty. */
export function initialRows(files: readonly RedownloadFile[]): RedownloadRow[] {
  return files.map((file) => ({
    file,
    url: (file.reuploads.find((reupload) => reupload.main) ?? file.reuploads[0])?.url ?? '',
    candidates: [],
    thumbnail: 'frame',
  }));
}

/** The files the search on the channels looks for: those that can go and have no address yet. */
export function withoutLink(rows: readonly RedownloadRow[]): string[] {
  return rows.filter((row) => canGo(row.file) && !row.url.trim()).map((row) => row.file.path);
}

/** The result of the search: one video found fills the link, otherwise the similar ones are offered. */
export function applyMatch(rows: readonly RedownloadRow[], match: ChannelsMatch): RedownloadRow[] {
  const found = new Map(match.files.map((file) => [file.path, file]));
  return rows.map((row) => {
    const file = found.get(row.file.path);
    if (!file || row.url.trim()) return row;
    return file.url ? { ...row, url: file.url, candidates: [] } : { ...row, candidates: file.candidates };
  });
}

/**
 * What goes to the queue, or null while a row has no address: «В очередь» waits for every row. A file the database
 * does not know and a censored version are not sent.
 */
export function readyItems(rows: readonly RedownloadRow[]): RedownloadItem[] | null {
  const sent = rows.filter((row) => canGo(row.file));
  if (sent.length === 0 || sent.some((row) => !row.url.trim())) return null;
  return sent.map((row) => ({
    path: row.file.path,
    url: row.url.trim(),
    ...(row.file.has_thumbnail_frame ? { thumbnail: row.thumbnail } : {}),
  }));
}

export function canGo(file: RedownloadFile): boolean {
  return !file.not_in_files && !file.censored;
}
