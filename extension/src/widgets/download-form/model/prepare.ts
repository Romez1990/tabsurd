import {
  checkChannel,
  checkVideo,
  folderHistory,
  libraryRoots,
  type PageKind,
  popupDefaults,
  readPageCheck,
  requestPageCheck,
} from '@/entities/download';
import { loadPresets } from '@/features/recompress-presets';

export type PreparedForm = Awaited<ReturnType<typeof prepareForm>>;

export async function prepareForm(url: string, kind: PageKind, tabId: number | undefined) {
  const [check, presets, folders] = await Promise.all([
    loadCheck(url, kind, tabId),
    loadPresets(),
    kind === 'video' ? loadFolders() : null,
  ]);
  const defaults = 'video' in check ? await popupDefaults(check) : null;
  return { check, presets, folders, defaults };
}

async function loadFolders() {
  const [roots, history] = await Promise.all([libraryRoots(), folderHistory()]);
  return { roots, history };
}

async function loadCheck(url: string, kind: PageKind, tabId: number | undefined) {
  if (tabId === undefined) return kind === 'video' ? checkVideo(url) : checkChannel(url);
  const previous = await readPageCheck(tabId, url, kind);
  return previous?.data ?? requestPageCheck(tabId, url, true, kind);
}
