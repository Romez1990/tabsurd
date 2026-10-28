import type { RedownloadFile } from '@/entities/download';

/** One file of the «Перекачка» page (docs/extension/pages/downloads.md, section 3) and the address it goes from. */
export interface RedownloadRow {
  file: RedownloadFile;
  /** The chosen reupload or the typed «Ссылка»; empty — the row needs a link. */
  url: string;
}

/** The main reupload is chosen at once; without reuploads the link is empty. */
export function initialRows(files: readonly RedownloadFile[]): RedownloadRow[] {
  return files.map((file) => ({
    file,
    url: (file.reuploads.find((reupload) => reupload.main) ?? file.reuploads[0])?.url ?? '',
  }));
}

/**
 * What goes to the queue, or null while a row has no address: «В очередь» waits for every row. A file the database
 * does not know is not sent: it needs indexing.
 */
export function readyItems(rows: readonly RedownloadRow[]): { path: string; url: string }[] | null {
  const sent = rows.filter((row) => !row.file.not_in_files);
  if (sent.length === 0 || sent.some((row) => !row.url.trim())) return null;
  return sent.map((row) => ({ path: row.file.path, url: row.url.trim() }));
}
