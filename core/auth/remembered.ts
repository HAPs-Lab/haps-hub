import type { Session } from '@supabase/supabase-js';
import type { Access } from '../data/models';

/**
 * For apps that also open without a connection: who was signed in on this device and what
 * they may do, as known the last time. It only decides which screens show. The database
 * checks everything again when there is a connection.
 */
const ACCESS_KEY = 'haps-access';

/** Where supabase-js keeps the sign-in of a project. */
function sessionKey(url: string): string {
  return `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;
}

/** The sign-in kept on this device, also when it is too old to use without renewing it. */
export function rememberedSession(url: string | undefined): Session | null {
  try {
    const kept = JSON.parse(localStorage.getItem(sessionKey(url!)) ?? 'null') as Session | null;
    return kept?.user?.id && kept.refresh_token ? kept : null;
  } catch {
    return null;
  }
}

export function rememberAccess(userId: string, access: Access): void {
  // The person's own phone and email are not needed to work.
  const person = access.person && { ...access.person, email: null, phone: null };
  try {
    localStorage.setItem(ACCESS_KEY, JSON.stringify({ userId, access: { ...access, person } }));
  } catch {
    // No room or no permission: the app then needs a connection to open.
  }
}

export function rememberedAccess(userId: string | undefined): Access | null {
  try {
    const kept = JSON.parse(localStorage.getItem(ACCESS_KEY) ?? 'null') as { userId: string; access: Access } | null;
    return kept && kept.userId === userId ? kept.access : null;
  } catch {
    return null;
  }
}

export function forgetAccess(): void {
  try {
    localStorage.removeItem(ACCESS_KEY);
  } catch {
    // Nothing was kept.
  }
}
