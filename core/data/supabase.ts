import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * The one Supabase client shared by every app. It only ever uses the public
 * Project URL and publishable key; what a person can read or change is decided
 * by row-level security in the database, never by this code.
 */
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const supabaseConfigError: string | null =
  !url || !key
    ? 'Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY. Copy .env.example to .env.local and fill in both values.'
    : key.startsWith('sb_secret_')
      ? 'A secret key was given where the publishable key belongs. Remove it at once and use the sb_publishable_ key.'
      : null;

export const supabase: SupabaseClient = createClient(
  supabaseConfigError ? 'http://invalid.localhost' : (url as string),
  supabaseConfigError ? 'invalid' : (key as string),
  {
    auth: {
      flowType: 'pkce',
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
);
