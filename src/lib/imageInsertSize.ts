import { assetRefKey, parseAssetSrc } from './userAssetSrc';
import { createPublicUserAssetUrlMap } from './userAssets';

/** Default frame when natural size cannot be probed. */
export const DEFAULT_IMAGE_INSERT_SIZE = { width: 260, height: 220 } as const;

/** Cap the longer edge so large photos fit the artboard comfortably. */
export const IMAGE_INSERT_MAX_DIMENSION = 360;

export function scaleImageInsertSize(
  natural: { width: number; height: number },
  maxDimension = IMAGE_INSERT_MAX_DIMENSION,
): { width: number; height: number } {
  const scale = Math.min(
    maxDimension / natural.width,
    maxDimension / natural.height,
    1,
  );
  return {
    width: Math.round(natural.width * scale),
    height: Math.round(natural.height * scale),
  };
}

/**
 * Resize a canvas image frame to the replacement image's aspect ratio while
 * keeping the current longer edge (so Expand does not stay on the old frame).
 * Author: Mike
 */
export function fitImageFrameToNaturalSize(
  current: { width: number; height: number },
  natural: { width: number; height: number },
): { width: number; height: number } {
  const maxDimension = Math.max(current.width, current.height, 1);
  return scaleImageInsertSize(natural, maxDimension);
}

/** Returns scaled insert size when both dimensions are known; otherwise null. */
export function resolveImageInsertSize(payload: {
  width?: number;
  height?: number;
  src?: string;
}): { width: number; height: number } | null {
  if (payload.width && payload.height) {
    return scaleImageInsertSize({
      width: payload.width,
      height: payload.height,
    });
  }
  return null;
}

/** Read natural pixel size by loading the image URL in the browser. */
export function loadImageNaturalSize(
  src: string,
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => {
      reject(new Error('Failed to load image for size'));
    };
    image.src = src;
  });
}

/** Turn `asset:` refs into a browser-loadable public URL when needed. */
export async function resolveImageProbeSrc(
  src: string,
  probeSrc?: string,
): Promise<string> {
  if (probeSrc) {
    return probeSrc;
  }

  const ref = parseAssetSrc(src);
  if (!ref) {
    return src;
  }

  const urlMap = createPublicUserAssetUrlMap([ref]);
  return urlMap[assetRefKey(ref)] ?? src;
}

/** Prefer payload dimensions; otherwise probe the image, then fall back. */
export async function resolveImageInsertSizeAsync(payload: {
  width?: number;
  height?: number;
  src: string;
  /** Already-resolved display URL for probing when `src` is an `asset:` ref. */
  probeSrc?: string;
}): Promise<{ width: number; height: number }> {
  const known = resolveImageInsertSize(payload);
  if (known) {
    return known;
  }

  try {
    const probeSrc = await resolveImageProbeSrc(payload.src, payload.probeSrc);
    const natural = await loadImageNaturalSize(probeSrc);
    if (natural.width > 0 && natural.height > 0) {
      return scaleImageInsertSize(natural);
    }
  } catch {
    // Fall through to default.
  }

  return { ...DEFAULT_IMAGE_INSERT_SIZE };
}
