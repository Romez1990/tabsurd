/**
 * Values a hidden tab does not re-render with (docs/extension/technologies.md, section 2.6.2):
 * while the tab is hidden, `set` only remembers the last value; the tab is opened — one `onShow`
 * call gives it away. A tab is visible when it is selected in its window, even if the window is not
 * focused. The React shell around it is `useVisibleState`.
 */
export class VisibleState<T> {
  private pending: { value: T } | null = null;

  constructor(
    private readonly apply: (value: T) => void,
    private readonly isVisible: () => boolean = () => document.visibilityState === 'visible',
  ) {}

  set(next: T): void {
    if (this.isVisible()) this.apply(next);
    else this.pending = { value: next };
  }

  /** The `visibilitychange` listener calls this; a tab just opened applies what piled up. */
  onShow(): void {
    if (!this.isVisible() || this.pending === null) return;
    const saved = this.pending;
    this.pending = null;
    this.apply(saved.value);
  }
}
