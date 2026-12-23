import { useCallback, useEffect, useState } from 'react';
import { friendlyError, type ErrorRules } from '../data/errors';

/**
 * Loads data for a screen. `load` must be stable (wrap it in useCallback), and so must
 * `rules`. `reload()` fetches again and keeps showing the old data meanwhile.
 */
export function useLoad<T>(load: () => Promise<T>, rules?: ErrorRules) {
  const [state, setState] = useState<{ data: T | null; error: string | null }>({ data: null, error: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    load().then(
      (data) => alive && setState({ data, error: null }),
      (e: unknown) => alive && setState((s) => ({ data: s.data, error: friendlyError(e, rules) })),
    );
    return () => {
      alive = false;
    };
  }, [load, rules, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}
