import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { getPublicSupabaseKey, getPublicSupabaseUrl } from './localEnv';

const keys = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'VITE_SUPABASE_URL',
  'SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'VITE_SUPABASE_PUBLISHABLE_KEY',
  'VITE_SUPABASE_ANON_KEY',
] as const;

const snapshot = Object.fromEntries(keys.map((key) => [key, process.env[key]]));

beforeAll(() => {
  getPublicSupabaseUrl();
});

afterEach(() => {
  for (const key of keys) {
    const value = snapshot[key];
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
});

describe('getPublicSupabaseUrl', () => {
  it('reads SUPABASE_URL when public names are absent', () => {
    for (const key of keys) {
      delete process.env[key];
    }
    process.env.SUPABASE_URL = 'https://proj.supabase.co';
    expect(getPublicSupabaseUrl()).toBe('https://proj.supabase.co');
  });
});

describe('getPublicSupabaseKey', () => {
  it('reads the anon key fallback', () => {
    for (const key of keys) {
      delete process.env[key];
    }
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
    expect(getPublicSupabaseKey()).toBe('anon-key');
  });
});
