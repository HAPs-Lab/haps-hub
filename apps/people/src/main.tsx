import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'core/design';
import { AuthProvider } from 'core/auth';
import { supabaseConfigError } from 'core/data';
import { PeopleApp } from './PeopleApp';
import './people.css';

const root = createRoot(document.getElementById('root')!);

root.render(
  <StrictMode>
    {supabaseConfigError ? (
      <main className="hh-center">
        <p className="hh-alert hh-alert--error">{supabaseConfigError}</p>
      </main>
    ) : (
      <AuthProvider>
        <PeopleApp />
      </AuthProvider>
    )}
  </StrictMode>,
);
