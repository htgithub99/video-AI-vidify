import { useCallback, useState } from "react";

export const strategyScope = (viaId: string, folder: string) =>
  "vidify:facebook:strategy:v1:" + JSON.stringify([viaId, folder]);

// Write on selection, including when the user reloads before launching analysis.
// Only UI preferences belong here. Posts, credentials and ongoing jobs stay out.
export function useStrategyPreference<T>(
  scope: string, field: string, fallback: T, accept: (value: unknown) => boolean,
) {
  const key = scope + ":" + field;
  const load = () => {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) {
        const value: unknown = JSON.parse(raw);
        if (accept(value)) return value as T;
      }
    } catch { /* Storage may be unavailable or contain an obsolete value. */ }
    return undefined;
  };
  const [entry, setEntry] = useState(() => ({key, value: load()}));
  if (entry.key !== key) setEntry({key, value: load()});
  const save = useCallback((value: T) => {
    setEntry({key, value});
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Keep the in-memory value. */ }
  }, [key]);
  return [entry.value ?? fallback, save] as const;
}
