import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '../design';
import { AuthProvider } from '../auth/AuthProvider';
import { supabaseConfigError } from '../data/supabase';
import { Notice } from '../ui/Feedback';

/**
 * Starts an app: shared styles, sign-in, and a clear message if the settings are missing.
 * `offline` for an app that also works without a connection (see core/vite/offline.ts).
 */
export function mountApp(app: ReactNode, { offline }: { offline?: boolean } = {}) {
  if (offline && import.meta.env.PROD && 'serviceWorker' in navigator) {
    // Without it the app still works, but only with a connection.
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {supabaseConfigError ? (
        <main className="hh-center">
          <Notice kind="error">{supabaseConfigError}</Notice>
        </main>
      ) : (
        <AuthProvider offline={offline}>{app}</AuthProvider>
      )}
    </StrictMode>,
  );
}
