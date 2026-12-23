import type { Copy, RelatedChoice } from '../api/files';

export type CensoredVersion = {
  original: number;
  number: number;
  choice: RelatedChoice;
};

const MARK = '_censored';

/** Match the last marker in the same directory, as in Tidy Reel's filesystem.censored. */
export function groupCensored(files: Pick<Copy, 'id' | 'path'>[], choices: RelatedChoice[]): CensoredVersion[] {
  const originals = files.map((file) => ({ id: file.id, stem: pathStem(file.path) }));
  const versions = choices.map((choice) => {
    const path = pathStem(choice.source);
    const marker = path.lastIndexOf(MARK);
    const stem = path.slice(0, marker);
    const index = originals.findIndex((file) => file.stem === stem);
    const original = originals[index];
    if (marker < 0 || !original)
      throw new Error('Не удалось определить оригинал цензурированной версии. Повторите поиск.');
    return { choice, index, original: original.id, plain: path === stem + MARK };
  });
  // The service returns paths in name order. Keep that order after the plain version.
  versions.sort((a, b) => a.index - b.index || Number(b.plain) - Number(a.plain));
  return versions.map(({ choice, original }, i) => ({ original, number: i + 1, choice }));
}

function pathStem(path: string) {
  return path.slice(0, path.lastIndexOf('.')).replaceAll('/', '\\').toLowerCase();
}

/** Follow the selected original until the user edits the censored versions. */
export function automaticCensored(versions: CensoredVersion[], original: number) {
  const preferred = versions.find((item) => item.original === original) ?? versions[0];
  return preferred ? keepOnly(versions, preferred.choice.source) : [];
}

export function keepOnly(versions: CensoredVersion[], source: string) {
  return versions.map((item) => ({ ...item, choice: { ...item.choice, version: source, suffix: '' } }));
}

/** Keep all references direct, including when a whole subgroup moves to a different winner. */
export function chooseCensored(versions: CensoredVersion[], source: string, destination: string, target: string) {
  const next = versions.map((item) => {
    const { choice } = item;
    const moved = choice.source === source || choice.version === source;
    return { ...item, choice: moved ? { ...choice, version: destination, suffix: '' } : { ...choice } };
  });
  const kept = next.filter(isKept);
  if (kept.length === 1) return keepOnly(next, destination);
  if (source !== destination) return next;

  // Reserve existing filenames for their own subgroup when the result uses another original's name.
  const used = new Set<string>();
  kept.sort((a, b) => Number(a.choice.source === source) - Number(b.choice.source === source));
  for (const { choice } of kept) {
    let index = 0;
    while (used.has(choice.suffix) || occupied(next, choice, target)) {
      choice.suffix = `_${++index}`;
    }
    used.add(choice.suffix);
  }
  return next;
}

export function isKept({ choice }: CensoredVersion) {
  return choice.source === choice.version;
}

export function suffixError(versions: CensoredVersion[], choice: RelatedChoice, target: string) {
  if (/[\\/:*?"<>|]/.test(choice.suffix)) return 'Уберите недопустимые символы из суффикса.';
  if (
    versions.some(
      (item) =>
        isKept(item) &&
        item.choice.source !== choice.source &&
        item.choice.suffix.toLowerCase() === choice.suffix.toLowerCase(),
    )
  )
    return 'Укажите разные суффиксы.';
  if (occupied(versions, choice, target)) return 'Имя занято другой версией. Измените суффикс.';
  return '';
}

function occupied(versions: CensoredVersion[], choice: RelatedChoice, target: string) {
  const path = censoredPath(target, choice).toLowerCase().replaceAll('/', '\\');
  return versions.some(
    ({ choice: other }) => other.version !== choice.source && other.source.toLowerCase().replaceAll('/', '\\') === path,
  );
}

/** Use the same destination for the form and the individual confirmations. */
export function censoredPath(target: string, choice: RelatedChoice) {
  return (
    target.slice(0, target.lastIndexOf('.')) +
    MARK +
    choice.suffix +
    choice.source.slice(choice.source.lastIndexOf('.'))
  );
}
