/** Native banner buttons use the same delay in CSS to keep the site bundles small. */
export function bindButton(button: HTMLButtonElement, action: () => unknown) {
  button.onclick = async () => {
    if (button.disabled) return;
    const task = action();
    if (!(task instanceof Promise)) return;
    button.disabled = true;
    button.ariaBusy = 'true';
    try {
      await task;
    } finally {
      button.disabled = false;
      button.ariaBusy = 'false';
    }
  };
}
