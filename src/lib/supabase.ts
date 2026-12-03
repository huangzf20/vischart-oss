import { createClient } from '@supabase/supabase-js';
import {
  collectPublicSupabaseEnv,
  resolvePublicSupabaseKey,
  resolvePublicSupabaseUrl,
} from './supabaseEnv';

const env = collectPublicSupabaseEnv();
const supabaseUrl = resolvePublicSupabaseUrl(env);
const supabasePublishableKey = resolvePublicSupabaseKey(env);

function isValidHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export const isSupabaseConfigured = Boolean(
  supabaseUrl && supabasePublishableKey && isValidHttpUrl(supabaseUrl),
);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        detectSessionInUrl: true,
        persistSession: true,
      },
    })
  : null;
