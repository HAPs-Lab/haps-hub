import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '../design';
import { AuthProvider } from '../auth/AuthProvider';
import { supabaseConfigError } from '../data/supabase';
import { Notice } from '../ui/Feedback';

/** Starts an app: shared styles, sign-in, and a clear message if the settings are missing. */
export function mountApp(app: ReactNode) {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {supabaseConfigError ? (
        <main className="hh-center">
          <Notice kind="error">{supabaseConfigError}</Notice>
        </main>
      ) : (
        <AuthProvider>{app}</AuthProvider>
      )}
    </StrictMode>,
  );
}
