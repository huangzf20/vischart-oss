import { createClient, type User } from '@supabase/supabase-js';
import { getPublicSupabaseKey, getPublicSupabaseUrl } from './localEnv';

export function getBearerTokenFromHeader(value: string | null | undefined): string | null {
  if (!value?.startsWith('Bearer ')) {
    return null;
  }

  const token = value.slice('Bearer '.length).trim();
  return token || null;
}

function getSupabasePublicConfig(): { url: string; key: string } {
  const url = getPublicSupabaseUrl();
  const key = getPublicSupabaseKey();

  if (!url || !key) {
    throw new Error(
      'Supabase is not configured. Set SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY).',
    );
  }

  return { url, key };
}

export async function getAuthUserFromToken(token: string | null): Promise<User | null> {
  if (!token) {
    return null;
  }

  const { url, key } = getSupabasePublicConfig();
  const supabase = createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    return null;
  }

  return data.user;
}
