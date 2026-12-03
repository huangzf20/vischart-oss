/**
 * Decoded bitmaps stay in memory for as long as the element is cached, so the
 * cache is capped rather than unbounded.
 */
export const IMAGE_ELEMENT_CACHE_LIMIT = 24;

const decodedImages = new Map<string, HTMLImageElement>();
const inFlightDecodes = new Map<string, Promise<HTMLImageElement | null>>();

function decodeImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

function evictOverflow() {
  while (decodedImages.size > IMAGE_ELEMENT_CACHE_LIMIT) {
    const oldest = decodedImages.keys().next().value;
    if (oldest === undefined) {
      return;
    }
    decodedImages.delete(oldest);
  }
}

/**
 * `blob:` URLs are revoked right after drawing and `data:` URLs would store a
 * multi-megabyte cache key, so neither is worth keeping.
 */
function isTransientSrc(src: string): boolean {
  return src.startsWith('blob:') || src.startsWith('data:');
}

/**
 * Decode an image URL once and reuse the decoded element across canvas renders
 * (project preview, slide thumbnails, export). Failed loads resolve to null and
 * are not cached, so a later call retries.
 *
 * Author: Mike
 */
export async function loadCachedImageElement(
  src: string,
): Promise<HTMLImageElement | null> {
  if (isTransientSrc(src)) {
    return decodeImage(src);
  }

  const cached = decodedImages.get(src);
  if (cached) {
    decodedImages.delete(src);
    decodedImages.set(src, cached);
    return cached;
  }

  const pending = inFlightDecodes.get(src);
  if (pending) {
    return pending;
  }

  const request = (async () => {
    const image = await decodeImage(src);
    inFlightDecodes.delete(src);
    if (image) {
      decodedImages.set(src, image);
      evictOverflow();
    }
    return image;
  })();

  inFlightDecodes.set(src, request);
  return request;
}
