import { createClient } from '@supabase/supabase-js';

// Next.js may prerender client-component modules during a deployment build.
// Missing deployment env should not crash unrelated static routes at import
// time; the app will surface a clear runtime config error before auth/data use.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const configured = Boolean(url && anonKey);
const supabaseUrl = url || 'https://build-placeholder.supabase.co';
const supabaseAnonKey = anonKey || 'build-placeholder-anon-key';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export function hasSupabaseConfig() {
  return configured;
}
