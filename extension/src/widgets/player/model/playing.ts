import { useEffect, useRef } from 'react';
import {
  PLAYER_LIVE_KEY,
  PLAYER_PORT,
  PLAYER_STATE_KEY,
  type PlayerPosition,
  type SharedPlayer,
} from '@/entities/watch';
import { type Browser, browser } from '@/shared/browser';
import { useVisibleState } from '@/shared/ui';

/** Read a single background snapshot and signal whether this page needs live updates (player.md, sections 1–3). */
export function usePlaying(expanded: boolean) {
  const [shared, setShared] = useVisibleState<SharedPlayer | null>(null);
  const [position, setPosition] = useVisibleState<PlayerPosition | null>(null);
  const port = useRef<Browser.runtime.Port | null>(null);
  const expandedRef = useRef(expanded);
  useEffect(() => {
    expandedRef.current = expanded;
    port.current?.postMessage(expanded && document.visibilityState === 'visible' ? 'visible' : 'hidden');
  }, [expanded]);

  useEffect(() => {
    let active = true;
    const seen = new Set<string>();
    const read = (key: string, value: unknown) => {
      if (key === PLAYER_STATE_KEY) setShared((value as SharedPlayer | undefined) ?? null);
      if (key === PLAYER_LIVE_KEY) setPosition((value as PlayerPosition | undefined) ?? null);
    };
    const listener = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      if (area !== 'session') return;
      for (const key of [PLAYER_STATE_KEY, PLAYER_LIVE_KEY]) {
        if (key in changes) {
          seen.add(key);
          read(key, changes[key]?.newValue);
        }
      }
    };
    browser.storage.onChanged.addListener(listener);
    void browser.storage.session
      .get([PLAYER_STATE_KEY, PLAYER_LIVE_KEY])
      .then((values) => {
        if (!active) return;
        for (const key of [PLAYER_STATE_KEY, PLAYER_LIVE_KEY]) if (!seen.has(key)) read(key, values[key]);
      })
      .catch(console.error);

    const sync = () =>
      port.current?.postMessage(expandedRef.current && document.visibilityState === 'visible' ? 'visible' : 'hidden');
    const connect = () => {
      if (!active) return;
      const current = browser.runtime.connect({ name: PLAYER_PORT });
      port.current = current;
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
