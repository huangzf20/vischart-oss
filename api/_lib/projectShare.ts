import { randomBytes } from 'node:crypto';
import type { CanvasDocument } from '../../src/lib/canvasModel';
import { normalizeCanvasDocument } from '../../src/lib/canvasModel';
import type { ProjectType } from '../../src/lib/projectCatalog';
// Import from userAssetSrc (pure), never from src/lib/userAssets (browser client).
import {
  assetRefKey,
  parseAssetSrc,
  type AssetRef,
} from '../../src/lib/userAssetSrc';
import { CANVAS_DOCUMENTS_BUCKET, getSupabaseAdmin } from './supabaseAdmin';
import { createAdminPublicUserAssetUrlMap } from './userAssets';

export type ShareExpiresIn = '1d' | '7d' | '30d' | 'forever';

const EXPIRES_IN_VALUES = new Set<ShareExpiresIn>(['1d', '7d', '30d', 'forever']);
const DAY_MS = 24 * 60 * 60 * 1000;
const PRESET_DAYS: Record<Exclude<ShareExpiresIn, 'forever'>, number> = {
  '1d': 1,
  '7d': 7,
  '30d': 30,
};

export function createShareToken(): string {
  return randomBytes(16).toString('base64url'); // 22 chars
}

export function parseExpiresIn(value: unknown): ShareExpiresIn | null {
  return typeof value === 'string' && EXPIRES_IN_VALUES.has(value as ShareExpiresIn)
    ? (value as ShareExpiresIn)
    : null;
}

export function expiresAtFromPreset(
  expiresIn: ShareExpiresIn,
  now: Date = new Date(),
): string | null {
  if (expiresIn === 'forever') {
    return null;
  }
  return new Date(now.getTime() + PRESET_DAYS[expiresIn] * DAY_MS).toISOString();
}

/** Best-effort UI preset; null when expiry is in the past or unmatched. */
export function matchExpiresInPreset(
  expiresAt: string | null,
  now: Date = new Date(),
): ShareExpiresIn | null {
  if (!expiresAt) {
    return 'forever';
  }
  const ms = new Date(expiresAt).getTime() - now.getTime();
  if (!Number.isFinite(ms) || ms <= 0) {
    return null;
  }
  const days = ms / DAY_MS;
  let best: ShareExpiresIn | null = null;
  let bestDelta = Infinity;
  for (const [key, presetDays] of Object.entries(PRESET_DAYS) as Array<
    [Exclude<ShareExpiresIn, 'forever'>, number]
  >) {
    const delta = Math.abs(days - presetDays);
    if (delta < bestDelta && delta <= 0.51) {
      best = key;
      bestDelta = delta;
    }
  }
  return best;
}

export type ProjectShareStatus = {
  enabled: boolean;
  token: string | null;
  url: string | null;
  expiresAt: string | null;
  expiresIn: ShareExpiresIn | null;
  sharedToPlaza: boolean;
  sharedToPlazaAt: string | null;
};

export function buildShareUrl(origin: string, token: string): string {
  return `${origin.replace(/\/$/, '')}/s/${encodeURIComponent(token)}`;
}

export function toShareStatus(
  row: {
    share_token: string | null;
    share_expires_at: string | null;
    shared_to_plaza: boolean;
    shared_to_plaza_at: string | null;
  },
  origin: string,
): ProjectShareStatus {
  const enabled = Boolean(row.share_token);
  return {
    enabled,
    token: row.share_token,
    url: row.share_token ? buildShareUrl(origin, row.share_token) : null,
    expiresAt: enabled ? row.share_expires_at : null,
    expiresIn: enabled ? matchExpiresInPreset(row.share_expires_at) : null,
    sharedToPlaza: Boolean(row.shared_to_plaza),
    sharedToPlazaAt: row.shared_to_plaza_at,
  };
}

export function isShareExpired(
  expiresAt: string | null,
  now: Date = new Date(),
): boolean {
  if (!expiresAt) {
    return false;
  }
  const ms = new Date(expiresAt).getTime();
  return !Number.isFinite(ms) || ms <= now.getTime();
}

export function isSharePubliclyAvailable(row: {
  share_token: string | null;
  share_expires_at: string | null;
  status: string;
}): boolean {
  return (
    Boolean(row.share_token) &&
    row.status !== 'trashed' &&
    !isShareExpired(row.share_expires_at)
  );
}

type ShareRow = {
  id: string;
  user_id: string;
  name: string;
  type: ProjectType;
  status: string;
  document_path: string | null;
  share_token: string | null;
  share_expires_at: string | null;
  shared_to_plaza: boolean;
  shared_to_plaza_at: string | null;
};

const SHARE_SELECT =
  'id, user_id, name, type, status, document_path, share_token, share_expires_at, shared_to_plaza, shared_to_plaza_at';

export async function getOwnedProjectShare(
  userId: string,
  projectId: string,
): Promise<ShareRow | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('projects')
    .select(SHARE_SELECT)
    .eq('id', projectId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  return (data as ShareRow | null) ?? null;
}

export type UpsertShareResult =
  | { ok: true; status: ProjectShareStatus }
  | { ok: false; reason: 'not_found' | 'not_saved' };

export async function upsertProjectShare(input: {
  userId: string;
  projectId: string;
  expiresIn: ShareExpiresIn;
  origin: string;
}): Promise<UpsertShareResult> {
  const row = await getOwnedProjectShare(input.userId, input.projectId);
  if (!row || row.status === 'trashed') {
    return { ok: false, reason: 'not_found' };
  }
  // A link renders document_path; without it the recipient would only ever see a 404.
  if (!row.document_path) {
    return { ok: false, reason: 'not_saved' };
  }
  const token = row.share_token ?? createShareToken();
  const expiresAt = expiresAtFromPreset(input.expiresIn);
  const { data, error } = await getSupabaseAdmin()
    .from('projects')
    .update({
      share_token: token,
      share_expires_at: expiresAt,
    })
    .eq('id', input.projectId)
    .eq('user_id', input.userId)
    .select(SHARE_SELECT)
    .maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  if (!data) {
    return { ok: false, reason: 'not_found' };
  }
  return { ok: true, status: toShareStatus(data as ShareRow, input.origin) };
}

export async function clearProjectShare(
  userId: string,
  projectId: string,
): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('projects')
    .update({ share_token: null, share_expires_at: null })
    .eq('id', projectId)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  return Boolean(data);
}

export type PlazaShareResult = {
  sharedToPlaza: boolean;
  sharedToPlazaAt: string | null;
};

/** Plaza state is independent of the link, so this needs no request origin. */
export async function setProjectPlazaShare(input: {
  userId: string;
  projectId: string;
  shared: boolean;
}): Promise<PlazaShareResult | null> {
  const row = await getOwnedProjectShare(input.userId, input.projectId);
  if (!row || row.status === 'trashed') {
    return null;
  }
  const { data, error } = await getSupabaseAdmin()
    .from('projects')
    .update({
      shared_to_plaza: input.shared,
      shared_to_plaza_at: input.shared ? new Date().toISOString() : null,
    })
    .eq('id', input.projectId)
    .eq('user_id', input.userId)
    .select('shared_to_plaza, shared_to_plaza_at')
    .maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  if (!data) {
    return null;
  }
  return {
    sharedToPlaza: Boolean(data.shared_to_plaza),
    sharedToPlazaAt: (data.shared_to_plaza_at as string | null) ?? null,
  };
}

export type PublicSharePayload = {
  name: string;
  type: ProjectType;
  document: CanvasDocument;
  assetUrlMap: Record<string, string>;
};

export async function loadPublicSharePayload(
  token: string,
): Promise<PublicSharePayload | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('projects')
    .select(SHARE_SELECT)
    .eq('share_token', token)
    .maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  const row = data as ShareRow | null;
  if (!row || !isSharePubliclyAvailable(row) || !row.document_path) {
    return null;
  }

  const admin = getSupabaseAdmin();
  const { data: file, error: downloadError } = await admin.storage
    .from(CANVAS_DOCUMENTS_BUCKET)
    .download(row.document_path);
  if (downloadError || !file) {
    return null;
  }

  const raw = JSON.parse(await file.text()) as unknown;
  const document = normalizeCanvasDocument(raw as CanvasDocument);

  return {
    name: row.name,
    type: row.type,
    document,
    assetUrlMap: createShareAssetUrlMap(document),
  };
}

/** Resolve user-assets in a shared document to public URLs. Author: Mike */
export function createShareAssetUrlMap(
  document: CanvasDocument,
): Record<string, string> {
  return createAdminPublicUserAssetUrlMap(collectDocumentAssetRefs(document));
}

/**
 * Server-side twin of `collectAssetRefs` in `src/lib/userAssets.ts`. Duplicated
 * deliberately: that module imports the browser Supabase client.
 * Author: Mike
 */
export function collectDocumentAssetRefs(document: CanvasDocument): AssetRef[] {
  const seen = new Set<string>();
  const refs: AssetRef[] = [];

  const push = (src: string | undefined) => {
    if (!src) {
      return;
    }
    const ref = parseAssetSrc(src);
    if (!ref) {
      return;
    }
    const key = assetRefKey(ref);
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    refs.push(ref);
  };

  for (const slide of document.slides) {
    push(slide.background?.image?.src);
    for (const element of slide.elements) {
      if (element.type === 'image') {
        push(element.src);
      }
    }
  }

  return refs;
}
