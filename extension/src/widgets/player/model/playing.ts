import { useEffect, useRef } from 'react';
import { PLAYER_PORT, PLAYER_STATE_KEY, type PlayerPosition, type SharedPlayer } from '@/entities/watch';
import { type Browser, browser } from '@/shared/browser';
import { useVisibleState } from '@/shared/ui';

/** Read a single background snapshot and signal whether this page needs live updates (player.md, sections 1–3). */
export function usePlaying() {
  const [shared, setShared] = useVisibleState<SharedPlayer | null>(null);
  const [position, setPosition] = useVisibleState<PlayerPosition | null>(null);
  const port = useRef<Browser.runtime.Port | null>(null);
  useEffect(() => {
    let active = true;
    let seen = false;
    const listener = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      if (area !== 'session' || !(PLAYER_STATE_KEY in changes)) return;
      seen = true;
      setShared((changes[PLAYER_STATE_KEY]?.newValue as SharedPlayer | undefined) ?? null);
    };
    browser.storage.onChanged.addListener(listener);
    void browser.storage.session
      .get(PLAYER_STATE_KEY)
      .then((values) => {
        if (active && !seen) setShared((values[PLAYER_STATE_KEY] as SharedPlayer | undefined) ?? null);
      })
      .catch(console.error);

    const sync = () => port.current?.postMessage(document.visibilityState === 'visible' ? 'visible' : 'hidden');
    const connect = () => {
      if (!active) return;
      const current = browser.runtime.connect({ name: PLAYER_PORT });
      port.current = current;
      current.onMessage.addListener((position: PlayerPosition | null) => {
        if (active && port.current === current) setPosition(position);
      });
      current.onDisconnect.addListener(() => {
        if (port.current !== current) return;
        port.current = null;
        if (active) window.setTimeout(connect, 1000);
      });
      sync();
    };
    connect();
    document.addEventListener('visibilitychange', sync);
    return () => {
      active = false;
      browser.storage.onChanged.removeListener(listener);
      document.removeEventListener('visibilitychange', sync);
      port.current?.disconnect();
      port.current = null;
    };
  }, [setShared, setPosition]);

  return {
    shared,
    position,
    send: (message: { close: string } | { refresh: number; previewChanged?: boolean }) =>
      port.current?.postMessage(message),
  };
}
