type QueueEvent = {
  target: EventTarget;
  currentTarget: Pick<Element, 'contains'>;
};

/** Match only clicks that can select a queue row. */
export function selectionRow({ target, currentTarget }: QueueEvent) {
  if (!(target instanceof Element) || !currentTarget.contains(target) || target.closest('button,input,a,[data-q-grip]'))
    return null;
  return target.closest<HTMLElement>('[data-q-job],[data-q-group]');
}

type SelectionMouseEvent = QueueEvent & Pick<MouseEvent, 'button' | 'shiftKey' | 'preventDefault'>;

/** Stop native text selection before the range click. */
export function preventRangeTextSelection(event: SelectionMouseEvent) {
  if (event.button === 0 && event.shiftKey && selectionRow(event)) event.preventDefault();
}
