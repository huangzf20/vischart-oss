/**
 * Public Supabase URL / anon key from process.env and Vite import.meta.env.
 * Author: Mike
 */

export function resolvePublicSupabaseUrl(env: Record<string, string | undefined>): string {
  return env.VITE_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL || '';
}

export function resolvePublicSupabaseKey(env: Record<string, string | undefined>): string {
  return (
    env.VITE_SUPABASE_PUBLISHABLE_KEY
    || env.VITE_SUPABASE_ANON_KEY
    || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    || env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    || ''
  );
}

export function processEnvRecord(): Record<string, string | undefined> {
  if (typeof process === 'undefined' || !process.env) {
    return {};
  }
  return process.env;
}

export function collectPublicSupabaseEnv(): Record<string, string | undefined> {
  const runtime = processEnvRecord();
  const meta = import.meta.env ?? {};
  return {
    VITE_SUPABASE_URL: meta.VITE_SUPABASE_URL || runtime.VITE_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_URL: meta.NEXT_PUBLIC_SUPABASE_URL || runtime.NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_URL: runtime.SUPABASE_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY:
      meta.VITE_SUPABASE_PUBLISHABLE_KEY || runtime.VITE_SUPABASE_PUBLISHABLE_KEY,
    VITE_SUPABASE_ANON_KEY: meta.VITE_SUPABASE_ANON_KEY || runtime.VITE_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      meta.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || runtime.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SUPABASE_ANON_KEY:
      meta.NEXT_PUBLIC_SUPABASE_ANON_KEY || runtime.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  };
}
