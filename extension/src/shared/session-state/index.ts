import { browser } from 'wxt/browser';

/** Read current session data and follow changes, ignoring reads overtaken by a later notification. */
export function watchSession(keys: string[], update: (values: Record<string, unknown>) => void): () => void {
  let version = 0;
  let active = true;
  const read = () => {
    const current = ++version;
    void browser.storage.session
      .get(keys)
      .then((values) => {
        if (active && current === version) update(values);
      })
      .catch(console.error);
  };
  const changed = (changes: Record<string, unknown>, area: string) => {
    if (area === 'session' && keys.some((key) => key in changes)) read();
  };
  browser.storage.onChanged.addListener(changed);
  read();
  return () => {
    active = false;
    browser.storage.onChanged.removeListener(changed);
  };
}
