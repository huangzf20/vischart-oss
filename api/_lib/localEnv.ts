import fs from 'node:fs';
import path from 'node:path';

let loaded = false;

function parseEnvValue(raw: string): string {
  const value = raw.trim();
  if (
    (value.startsWith('"') && value.endsWith('"'))
    || (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  return value;
}

export function loadLocalEnv(): void {
  if (loaded) {
    return;
  }
  loaded = true;

  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) {
    return;
  }

  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const separatorIndex = trimmed.indexOf('=');
    if (separatorIndex <= 0) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = parseEnvValue(trimmed.slice(separatorIndex + 1));
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

export function getEnv(name: string): string | undefined {
  loadLocalEnv();
  return process.env[name];
}

export function getPublicSupabaseUrl(): string | undefined {
  return (
    getEnv('NEXT_PUBLIC_SUPABASE_URL')
    ?? getEnv('VITE_SUPABASE_URL')
    ?? getEnv('SUPABASE_URL')
  );
}

export function getPublicSupabaseKey(): string | undefined {
  return (
    getEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY')
    ?? getEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY')
    ?? getEnv('VITE_SUPABASE_PUBLISHABLE_KEY')
    ?? getEnv('VITE_SUPABASE_ANON_KEY')
  );
}
