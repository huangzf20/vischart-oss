import { describe, expect, it } from 'vitest';
import { resolvePublicSupabaseKey, resolvePublicSupabaseUrl } from './supabaseEnv';

describe('resolvePublicSupabaseUrl', () => {
  it('reads SUPABASE_URL', () => {
    expect(
      resolvePublicSupabaseUrl({
        SUPABASE_URL: 'https://proj.supabase.co',
      }),
    ).toBe('https://proj.supabase.co');
  });

  it('reads NEXT_PUBLIC_SUPABASE_URL before SUPABASE_URL', () => {
    expect(
      resolvePublicSupabaseUrl({
        NEXT_PUBLIC_SUPABASE_URL: 'https://public.supabase.co',
        SUPABASE_URL: 'https://proj.supabase.co',
      }),
    ).toBe('https://public.supabase.co');
  });
});

describe('resolvePublicSupabaseKey', () => {
  it('accepts NEXT_PUBLIC_SUPABASE_ANON_KEY', () => {
    expect(
      resolvePublicSupabaseKey({
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
      }),
    ).toBe('anon-key');
  });
});
