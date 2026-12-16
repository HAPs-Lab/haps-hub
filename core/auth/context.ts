import { createContext, useContext } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { Access } from '../data/models';

export interface AuthState {
  /** True until the stored session and the person's access have been read. */
  loading: boolean;
  session: Session | null;
  access: Access | null;
  /** Set when access could not be loaded (for example, the database is paused). */
  error: string | null;
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  refreshAccess: () => Promise<void>;
}

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
