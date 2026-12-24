import {
  type ChannelCheck,
  checkChannel,
  checkVideo,
  folderHistory,
  libraryRoots,
  listFolders,
  type PageKind,
  popupDefaults,
  readPageCheck,
  requestPageCheck,
} from '@/entities/download';
import { loadPresets } from '@/features/recompress-presets';

import { insidePath, modelOfFolder } from './model-path';

export type PreparedForm = Awaited<ReturnType<typeof prepareForm>>;

export async function prepareForm(url: string, kind: PageKind, tabId: number | undefined) {
  const [check, presets, folders] = await Promise.all([
    loadCheck(url, kind, tabId),
    loadPresets(),
    kind === 'video' ? loadFolders() : null,
  ]);
  const defaults = 'video' in check ? await popupDefaults(check) : null;
  const previousModel =
    defaults && folders
      ? (check.models.find((model) => insidePath(model, defaults.folder) !== null) ??
        (await modelOfFolder(defaults.folder, folders.roots, listFolders)))
      : null;
  return { check, presets, folders, defaults, previousModel };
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

/** A trash-only channel still creates restorable jobs. Streaming channels have no preview. */
export function isChannelEmpty(counts: Pick<ChannelCheck, 'matching' | 'to_trash'> | null) {
  return counts?.matching === 0 && counts.to_trash === 0;
}
