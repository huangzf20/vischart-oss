import { randomUUID } from 'node:crypto';
import {
  USER_ASSETS_BUCKET,
  buildPublicUserAssetUrlMap,
  extensionForMediaType,
  toAssetSrc,
  type AssetRef,
} from '../../src/lib/userAssetSrc';
import { getPublicSupabaseUrl } from './localEnv';
import { getSupabaseAdmin } from './supabaseAdmin';

export type UserAssetKind = 'background' | 'hero' | 'other';

export type UserAssetSource = 'upload' | 'ai';

export type UploadUserAssetInput = {
  bytes: Buffer;
  jobId?: string;
  kind: UserAssetKind;
  mediaType: string;
  prompt?: string;
  source: UserAssetSource;
  userId: string;
};

/**
 * Resolve user-assets refs to public object URLs via the admin client.
 * Author: Mike
 */
export function createAdminPublicUserAssetUrlMap(
  refs: AssetRef[],
): Record<string, string> {
  if (refs.length === 0) {
    return {};
  }
  const bucket = getSupabaseAdmin().storage.from(USER_ASSETS_BUCKET);
  return buildPublicUserAssetUrlMap(
    refs,
    (storagePath) => bucket.getPublicUrl(storagePath).data.publicUrl,
  );
}

/**
 * Return the object path when a URL points at this project's user-assets bucket.
 * External URLs and other buckets return null so callers can keep their SSRF checks.
 */
export function storagePathFromUserAssetUrl(
  rawUrl: string,
  supabaseUrl: string,
): string | null {
  let url: URL;
  let projectUrl: URL;
  try {
    url = new URL(rawUrl);
    projectUrl = new URL(supabaseUrl);
  } catch {
    return null;
  }

  if (url.origin !== projectUrl.origin) {
    return null;
  }

  const prefix = ['public', 'sign']
    .map((access) => `/storage/v1/object/${access}/${USER_ASSETS_BUCKET}/`)
    .find((candidate) => url.pathname.startsWith(candidate));
  if (!prefix) {
    return null;
  }

  const encodedPath = url.pathname.slice(prefix.length);
  if (!encodedPath) {
    return null;
  }
  try {
    return decodeURIComponent(encodedPath);
  } catch {
    return null;
  }
}

export async function downloadUserAssetUrl(
  rawUrl: string,
  supabaseUrl = getPublicSupabaseUrl() ?? '',
): Promise<{ bytes: Buffer; contentType: string } | null> {
  const storagePath = storagePathFromUserAssetUrl(rawUrl, supabaseUrl);
  if (!storagePath) {
    return null;
  }

  const { data, error } = await getSupabaseAdmin()
    .storage
    .from(USER_ASSETS_BUCKET)
    .download(storagePath);
  if (error || !data) {
    throw new Error(`Failed to download user asset: ${error?.message ?? 'empty response'}`);
  }

  return {
    bytes: Buffer.from(await data.arrayBuffer()),
    contentType: data.type || 'application/octet-stream',
  };
}

/**
 * Upload an image to Storage and record user_assets.
 * Accepts `source: 'upload'` or `'ai'`. Returns an `asset:user-assets/...` src.
 * Author: Mike
 */
export async function uploadUserAsset(input: UploadUserAssetInput): Promise<string> {
  const admin = getSupabaseAdmin();
  const assetId = randomUUID();
  const extension = extensionForMediaType(input.mediaType);
  const storagePath = `${input.userId}/${assetId}.${extension}`;

  const { error: uploadError } = await admin.storage
    .from(USER_ASSETS_BUCKET)
    .upload(storagePath, input.bytes, {
      contentType: input.mediaType,
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Failed to upload user asset: ${uploadError.message}`);
  }

  // user_assets are user-scoped only — never attach project_id.
  const { error: insertError } = await admin.from('user_assets').insert({
    id: assetId,
    user_id: input.userId,
    project_id: null,
    job_id: input.jobId ?? null,
    bucket: USER_ASSETS_BUCKET,
    storage_path: storagePath,
    media_type: input.mediaType,
    kind: input.kind,
    prompt: input.prompt ?? null,
    source: input.source,
    byte_size: input.bytes.byteLength,
  });

  if (insertError) {
    await admin.storage.from(USER_ASSETS_BUCKET).remove([storagePath]);
    throw new Error(`Failed to record user asset: ${insertError.message}`);
  }

  return toAssetSrc(USER_ASSETS_BUCKET, storagePath);
}
