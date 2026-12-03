export const USER_ASSETS_BUCKET = 'user-assets';
export const ASSET_SRC_PREFIX = 'asset:';

export type AssetRef = {
  bucket: string;
  storagePath: string;
};

export type PublicUserAssetUrlResolver = (
  storagePath: string,
) => string | undefined;

/**
 * Build a display URL map for public user-assets only.
 * Refs for any other bucket are ignored.
 * Author: Mike
 */
export function buildPublicUserAssetUrlMap(
  refs: AssetRef[],
  resolvePublicUrl: PublicUserAssetUrlResolver,
): Record<string, string> {
  const urlMap: Record<string, string> = {};

  for (const ref of refs) {
    if (ref.bucket !== USER_ASSETS_BUCKET || !ref.storagePath) {
      continue;
    }
    const publicUrl = resolvePublicUrl(ref.storagePath);
    if (publicUrl) {
      urlMap[assetRefKey(ref)] = publicUrl;
    }
  }

  return urlMap;
}

export function toAssetSrc(bucket: string, storagePath: string): string {
  return `${ASSET_SRC_PREFIX}${bucket}/${storagePath}`;
}

export function parseAssetSrc(src: string): AssetRef | null {
  if (!src.startsWith(ASSET_SRC_PREFIX)) {
    return null;
  }

  const rest = src.slice(ASSET_SRC_PREFIX.length);
  const slash = rest.indexOf('/');
  if (slash <= 0 || slash === rest.length - 1) {
    return null;
  }

  return {
    bucket: rest.slice(0, slash),
    storagePath: rest.slice(slash + 1),
  };
}

export function assetRefKey(ref: AssetRef): string {
  return `${ref.bucket}/${ref.storagePath}`;
}

export function extensionForMediaType(mediaType: string): string {
  switch (mediaType) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/webp':
      return 'webp';
    case 'image/svg+xml':
      return 'svg';
    case 'image/png':
    default:
      return 'png';
  }
}
