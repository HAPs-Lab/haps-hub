import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../data/supabase';
import { friendlyError, isNoConnection } from '../data/errors';
import type { Access } from '../data/models';
import { AuthContext, type AuthState } from './context';
import { forgetAccess, rememberAccess, rememberedAccess, rememberedSession } from './remembered';

/**
 * Keeps the sign-in session and the person's roles. The session is shared by every
 * app under haps-lab.github.io/haps-hub/, so signing in once covers all of them.
 * With `offline`, whoever was signed in on this device can go on without a connection.
 */
export function AuthProvider({ offline = false, children }: { offline?: boolean; children: ReactNode }) {
  const [start] = useState(() => {
    const kept = offline ? rememberedSession(import.meta.env.VITE_SUPABASE_URL) : null;
    const may = rememberedAccess(kept?.user.id);
    return may ? { session: kept, access: may } : { session: null, access: null };
  });
  const [session, setSession] = useState<Session | null>(start.session);
  const [access, setAccess] = useState<Access | null>(start.access);
  const [loading, setLoading] = useState(!start.session);
  const [error, setError] = useState<string | null>(null);

  const loadAccess = useCallback(async (s: Session | null) => {
    if (!s) {
      setAccess(null);
      setError(null);
      return;
    }
    const { data, error: rpcError } = await supabase.rpc('my_access');
    const known = offline && rpcError && isNoConnection(rpcError) ? rememberedAccess(s.user.id) : null;
    if (known) {
      setAccess(known);
      setError(null);
    } else if (rpcError) {
      setAccess(null);
      setError(
        rpcError.code === 'PGRST202'
          ? 'The database is not set up yet (the first migration has not been applied).'
          : friendlyError(rpcError),
      );
    } else {
      setAccess(data as Access);
      setError(null);
      if (offline) rememberAccess(s.user.id, data as Access);
    }
  }, [offline]);

  useEffect(() => {
    let active = true;
    supabase.auth
      .getSession()
      .then(async ({ data, error: sessionError }) => {
        if (!active) return;
        // Too old to use, and no connection to renew it: go on with what is known.
        if (start.session && !data.session && sessionError && isNoConnection(sessionError)) return;
        setSession(data.session);
        await loadAccess(data.session);
      })
      .catch(() => undefined) // no readable session: show the sign-in form
      .finally(() => active && setLoading(false));
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'SIGNED_OUT') forgetAccess();
      // Without a connection an old sign-in cannot be renewed, which is not signing out.
      if (offline && !s && event !== 'SIGNED_OUT') return;
      setSession(s);
      // Supabase advises against awaiting other Supabase calls inside this callback.
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        setTimeout(() => void loadAccess(s), 0);
      }
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadAccess, offline, start]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error: e } = await supabase.auth.signInWithPassword({ email, password });
    if (!e) return null;
    return e.message === 'Invalid login credentials'
      ? 'Email or password is not right.'
      : friendlyError(e);
  }, []);

  const signOut = useCallback(async () => {
    // Only this browser: the person stays signed in on their other devices.
    await supabase.auth.signOut({ scope: 'local' });
  }, []);

  const refreshAccess = useCallback(() => loadAccess(session), [loadAccess, session]);

  const value = useMemo<AuthState>(
    () => ({ loading, session, access, error, signIn, signOut, refreshAccess }),
    [loading, session, access, error, signIn, signOut, refreshAccess],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
