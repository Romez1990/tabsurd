import { useRef } from 'react';
import { clickedRange, setChecked } from './check-list';

export interface CheckList<R> {
  /** The row is fully checked: for a row of several keys, all of them. */
  isChecked: (row: R) => boolean;
  /** Some keys of the row are checked, not all. */
  isPartly: (row: R) => boolean;
  /** A click on the row; with Shift, on the range from the last clicked row. */
  toggle: (row: R, shift: boolean) => void;
  allChecked: boolean;
  someChecked: boolean;
  /** «Выбрать все»: checks all the rows, or unchecks them when all are checked. */
  toggleAll: () => void;
}

/**
 * A list of same-kind rows with checkboxes (docs/extension/specification.md, section 2, «Список с галочками»).
 * `rows` are the shown rows that can be checked, in the order on the screen; `keysOf` gives the checked keys a row
 * stands for (a folder of a tree stands for its files). The range takes the state the clicked row gets.
 */
export function useCheckList<R, K = R>({
  rows,
  checked,
  onChange,
  keysOf = (row) => [row as unknown as K],
}: {
  rows: readonly R[];
  checked: ReadonlySet<K>;
  onChange: (checked: ReadonlySet<K>) => void;
  keysOf?: (row: R) => readonly K[];
}): CheckList<R> {
  const anchor = useRef<R | null>(null);
  const isChecked = (row: R) => {
    const keys = keysOf(row);
    return keys.length > 0 && keys.every((key) => checked.has(key));
  };
  const isPartly = (row: R) => !isChecked(row) && keysOf(row).some((key) => checked.has(key));
  const allKeys = rows.flatMap(keysOf);
  const allChecked = allKeys.length > 0 && allKeys.every((key) => checked.has(key));

  return {
    isChecked,
    isPartly,
    toggle: (row, shift) => {
      const on = !isChecked(row);
      const range = clickedRange(rows, anchor.current, row, shift);
      anchor.current = row;
      onChange(setChecked(checked, range.flatMap(keysOf), on));
    },
    allChecked,
    someChecked: !allChecked && allKeys.some((key) => checked.has(key)),
    toggleAll: () => onChange(setChecked(checked, allKeys, !allChecked)),
  };
}
