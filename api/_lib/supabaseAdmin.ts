import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getEnv, getPublicSupabaseUrl } from './localEnv';

let adminClient: SupabaseClient | null = null;

/**
 * Service-role Supabase client for server-side job/project writes.
 * Never expose this key to the browser.
 * Author: Mike
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (adminClient) {
    return adminClient;
  }

  const url = getPublicSupabaseUrl();
  const serviceRoleKey = getEnv('SUPABASE_SERVICE_ROLE_KEY');

  if (!url || !serviceRoleKey) {
    throw new Error(
      'Supabase admin is not configured. Set SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY.',
    );
  }

  adminClient = createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return adminClient;
}

export const CANVAS_DOCUMENTS_BUCKET = 'canvas-documents';
export const GENERATION_ARTIFACTS_BUCKET = 'generation-artifacts';

export function canvasDocumentPath(userId: string, projectId: string): string {
  return `${userId}/${projectId}.json`;
}
