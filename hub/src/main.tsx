import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'core/design';
import { AuthProvider } from 'core/auth';
import { supabaseConfigError } from 'core/data';
import { HubApp } from './HubApp';

const root = createRoot(document.getElementById('root')!);

root.render(
  <StrictMode>
    {supabaseConfigError ? (
      <main className="hh-center">
        <p className="hh-alert hh-alert--error">{supabaseConfigError}</p>
      </main>
    ) : (
      <AuthProvider>
        <HubApp />
      </AuthProvider>
    )}
  </StrictMode>,
);
