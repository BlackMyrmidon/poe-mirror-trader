import { useCallback, useEffect, useRef, useState } from 'react';

// Legacy namespace retained so existing profiles keep their settings after the
// PoE Mirror Trader rename.
const PREFIX = 'exileTrader.v1.';

export function readStored<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (raw == null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStored<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage can fail in private mode / quota; the app still works in memory.
  }
}

export function removeStored(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PREFIX + key);
  } catch {
    // ignore
  }
}

export function clearAllStored(): void {
  if (typeof window === 'undefined') return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key?.startsWith(PREFIX)) keys.push(key);
    }
    for (const key of keys) window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function usePersistentState<T>(
  key: string,
  initial: T | (() => T),
): [T, React.Dispatch<React.SetStateAction<T>>, () => void] {
  const fallbackRef = useRef<T | null>(null);
  if (fallbackRef.current === null) {
    fallbackRef.current = typeof initial === 'function' ? (initial as () => T)() : initial;
  }
  const [value, setValue] = useState<T>(() => readStored(key, fallbackRef.current as T));
  const keyRef = useRef(key);
  keyRef.current = key;
  useEffect(() => {
    writeStored(keyRef.current, value);
  }, [value]);
  const reset = useCallback(() => {
    removeStored(keyRef.current);
    setValue(fallbackRef.current as T);
  }, []);
  return [value, setValue, reset];
}
