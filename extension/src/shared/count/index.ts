const COMPACT = new Intl.NumberFormat('ru', { notation: 'compact', maximumFractionDigits: 1 });
const PLURALS = new Intl.PluralRules('ru');

/** A count with its noun: "1 просмотр", "5 лайков", "1,2 млн просмотров". Forms: one, few, many. */
export function formatCount(count: number, forms: readonly [string, string, string]): string {
  if (count >= 1000) return `${COMPACT.format(count)} ${forms[2]}`;
  const rule = PLURALS.select(count);
  return `${count} ${rule === 'one' ? forms[0] : rule === 'few' ? forms[1] : forms[2]}`;
}
