import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../data/supabase';
import { friendlyError } from '../data/errors';
import type { Access } from '../data/models';
import { AuthContext, type AuthState } from './context';

/**
 * Keeps the sign-in session and the person's roles. The session is shared by every
 * app under haps-lab.github.io/haps-hub/, so signing in once covers all of them.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [access, setAccess] = useState<Access | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAccess = useCallback(async (s: Session | null) => {
    if (!s) {
      setAccess(null);
      setError(null);
      return;
    }
    const { data, error: rpcError } = await supabase.rpc('my_access');
    if (rpcError) {
      setAccess(null);
      setError(
        rpcError.code === 'PGRST202'
          ? 'The database is not set up yet (the first migration has not been applied).'
          : friendlyError(rpcError),
      );
    } else {
      setAccess(data as Access);
      setError(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!active) return;
        setSession(data.session);
        await loadAccess(data.session);
      })
      .catch(() => undefined) // no readable session: show the sign-in form
      .finally(() => active && setLoading(false));
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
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
  }, [loadAccess]);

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
