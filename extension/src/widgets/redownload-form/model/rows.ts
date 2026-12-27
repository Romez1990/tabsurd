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
  /** The site preview of a typed link: from the search on the channels or asked of the site. */
  linkPreview: string | null;
  previewRequest?: symbol | null;
  previewError?: string;
}

/** The main reupload is chosen at once; without reuploads the link is empty. */
export function initialRows(files: readonly RedownloadFile[]): RedownloadRow[] {
  return files.map((file) => ({
    file,
    url: (file.reuploads.find((reupload) => reupload.main) ?? file.reuploads[0])?.url ?? '',
    candidates: [],
    thumbnail: 'frame',
    linkPreview: null,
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
    return file.url
      ? { ...row, url: file.url, candidates: [], linkPreview: file.thumbnail_url ?? null }
      : { ...row, candidates: file.candidates };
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

/** The site preview of the chosen address: the reupload's, or the one found for a typed link. */
export function sitePreview(row: RedownloadRow): string | null {
  const reupload = row.file.reuploads.find((item) => item.url === row.url);
  return reupload ? (reupload.thumbnail_url ?? null) : row.linkPreview;
}

/** A typed link of a file with a chosen frame whose site preview is still unknown: it is asked of the site. */
export function needsLinkPreview(row: RedownloadRow): boolean {
  return canGo(row.file) && row.file.has_thumbnail_frame && !!row.url.trim() && sitePreview(row) === null;
}

/** A link typed or picked from the similar ones; a picked one brings its preview from the channel. */
export function withLink(row: RedownloadRow, url: string): RedownloadRow {
  const candidate = row.candidates.find((item) => item.url === url);
  return { ...row, url, previewRequest: null, previewError: '', linkPreview: candidate?.thumbnail_url ?? null };
}

export function canGo(file: RedownloadFile): boolean {
  return !file.error && !file.censored;
}

/** A fresh request owns the result even when the same folder, path and link are chosen again. */
export function finishPreview(
  rows: RedownloadRow[] | null,
  request: symbol,
  linkPreview: string | null,
  previewError = '',
) {
  return (
    rows?.map((row) =>
      row.previewRequest === request ? { ...row, previewRequest: null, linkPreview, previewError } : row,
    ) ?? null
  );
}
