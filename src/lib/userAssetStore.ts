import { supabase } from './supabase';
import {
  USER_ASSETS_BUCKET,
  assetRefKey,
  extensionForMediaType,
  toAssetSrc,
} from './userAssetSrc';
import { createPublicUserAssetUrlMap } from './userAssets';

export type UserAssetSource = 'upload' | 'ai';
export type UserAssetKind = 'background' | 'hero' | 'other';

export type UserAssetRecord = {
  id: string;
  userId: string;
  projectId: string | null;
  bucket: string;
  storagePath: string;
  mediaType: string;
  kind: UserAssetKind;
  source: UserAssetSource;
  prompt: string | null;
  byteSize: number | null;
  createdAt: string;
  src: string;
  displayUrl?: string;
};

export const USER_ASSET_MAX_BYTES = 10 * 1024 * 1024;
export const DEFAULT_USER_ASSETS_PAGE_SIZE = 20;
export const USER_ASSET_ACCEPT = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
] as const;

const USER_ASSET_SELECT =
  'id, user_id, project_id, bucket, storage_path, media_type, kind, source, prompt, byte_size, created_at';

type UserAssetRow = {
  id: string;
  user_id: string;
  project_id: string | null;
  bucket: string;
  storage_path: string;
  media_type: string;
  kind: UserAssetKind;
  source: UserAssetSource;
  prompt: string | null;
  byte_size: number | null;
  created_at: string;
};

function mapUserAssetRow(row: UserAssetRow): UserAssetRecord {
  return {
    id: row.id,
    userId: row.user_id,
    projectId: row.project_id,
    bucket: row.bucket,
    storagePath: row.storage_path,
    mediaType: row.media_type,
    kind: row.kind,
    source: row.source,
    prompt: row.prompt,
    byteSize: row.byte_size,
    createdAt: row.created_at,
    src: toAssetSrc(row.bucket, row.storage_path),
  };
}

async function requireUserId(): Promise<string> {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new Error('Not authenticated.');
  }

  return data.user.id;
}

/**
 * Client-side validation before uploading canvas images.
 * Author: Mike
 */
export function validateUserAssetFile(file: File): string | null {
  if (!(USER_ASSET_ACCEPT as readonly string[]).includes(file.type)) {
    return 'Unsupported file type. Use PNG, JPEG, WebP, or SVG.';
  }

  if (file.size > USER_ASSET_MAX_BYTES) {
    return 'File exceeds the 10MB size limit.';
  }

  return null;
}

export type ListUserAssetsParams = {
  page?: number;
  pageSize?: number;
  source?: UserAssetSource;
};

export type ListUserAssetsResult = {
  items: UserAssetRecord[];
  page: number;
  pageSize: number;
  total: number;
};

/** List the current user's assets, newest first, with pagination. */
export async function listUserAssets(
  options: ListUserAssetsParams = {},
): Promise<ListUserAssetsResult> {
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.max(1, options.pageSize ?? DEFAULT_USER_ASSETS_PAGE_SIZE);
  const userId = await requireUserId();
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase!
    .from('user_assets')
    .select(USER_ASSET_SELECT, { count: 'exact' })
    .eq('user_id', userId)
    .is('deleted_at', null);

  if (options.source) {
    query = query.eq('source', options.source);
  }

  const { count, data, error } = await query
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) {
    throw new Error(`Failed to list user assets: ${error.message}`);
  }

  return {
    items: (data ?? []).map((row) => mapUserAssetRow(row as UserAssetRow)),
    page,
    pageSize,
    total: count ?? 0,
  };
}

/** Attach public display URLs for user-asset thumbnails. */
export function resolveUserAssetDisplayUrls(
  assets: UserAssetRecord[],
): UserAssetRecord[] {
  if (assets.length === 0) {
    return assets;
  }

  const urlMap = createPublicUserAssetUrlMap(
    assets.map((asset) => ({
      bucket: asset.bucket,
      storagePath: asset.storagePath,
    })),
  );

  return assets.map((asset) => ({
    ...asset,
    displayUrl:
      urlMap[
        assetRefKey({ bucket: asset.bucket, storagePath: asset.storagePath })
      ],
  }));
}

/**
 * Soft-delete a user asset owned by the current user.
 * Storage object is kept so existing canvas references keep working.
 * Author: Mike
 */
export async function softDeleteUserAsset(assetId: string): Promise<void> {
  const userId = await requireUserId();
  const deletedAt = new Date().toISOString();

  const { data, error } = await supabase!
    .from('user_assets')
    .update({ deleted_at: deletedAt })
    .eq('id', assetId)
    .eq('user_id', userId)
    .select('id');

  if (error) {
    throw new Error(`Failed to delete user asset: ${error.message}`);
  }

  if (!data || data.length === 0) {
    throw new Error('Asset not found or you do not have permission to delete it.');
  }
}

/**
 * Upload a canvas image to Storage and record user_assets.
 * Author: Mike
 */
export async function uploadUserImage(file: File): Promise<UserAssetRecord> {
  const validationError = validateUserAssetFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const userId = await requireUserId();
  const assetId = crypto.randomUUID();
  const extension = extensionForMediaType(file.type);
  const storagePath = `${userId}/${assetId}.${extension}`;

  const { error: uploadError } = await supabase!.storage
    .from(USER_ASSETS_BUCKET)
    .upload(storagePath, file, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Failed to upload user asset: ${uploadError.message}`);
  }

  // user_assets are user-scoped only — never attach project_id.
  const { error: insertError } = await supabase!.from('user_assets').insert({
    id: assetId,
    user_id: userId,
    project_id: null,
    bucket: USER_ASSETS_BUCKET,
    storage_path: storagePath,
    media_type: file.type,
    kind: 'other',
    source: 'upload',
    byte_size: file.size,
  });

  if (insertError) {
    await supabase!.storage.from(USER_ASSETS_BUCKET).remove([storagePath]);
    throw new Error(`Failed to record user asset: ${insertError.message}`);
  }

  return mapUserAssetRow({
    id: assetId,
    user_id: userId,
    project_id: null,
    bucket: USER_ASSETS_BUCKET,
    storage_path: storagePath,
    media_type: file.type,
    kind: 'other',
    source: 'upload',
    prompt: null,
    byte_size: file.size,
    created_at: new Date().toISOString(),
  });
}
