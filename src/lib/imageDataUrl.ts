/**
 * Client-side helpers to turn local image files into request-friendly data URLs.
 * Author: Mike
 */

// Keep request bodies comfortably under the ~4.5MB server limit after base64 inflation.
const MAX_DATA_URL_CHARS = 4_000_000;
const MAX_EDGE = 2048;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read the image file.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onerror = () => reject(new Error('Failed to load the image.'));
    image.onload = () => resolve(image);
    image.src = src;
  });
}

function encodeCanvas(
  image: HTMLImageElement,
  maxEdge: number,
  mediaType: 'image/jpeg' | 'image/webp',
  quality: number,
): string {
  const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight, 1));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Canvas is not available.');
  }
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL(mediaType, quality);
}

/**
 * Read a local image file as a data URL, downscaling and re-encoding when the
 * original would make the generation request too large. SVGs pass through as-is.
 */
export async function fileToImageDataUrl(file: File): Promise<string> {
  const original = await readAsDataUrl(file);
  if (original.length <= MAX_DATA_URL_CHARS || file.type === 'image/svg+xml') {
    return original;
  }

  const image = await loadImage(original);
  const attempts: Array<[number, 'image/jpeg' | 'image/webp', number]> = [
    [MAX_EDGE, 'image/webp', 0.9],
    [MAX_EDGE, 'image/webp', 0.75],
    [1536, 'image/jpeg', 0.85],
    [1024, 'image/jpeg', 0.8],
  ];
  for (const [edge, mediaType, quality] of attempts) {
    const encoded = encodeCanvas(image, edge, mediaType, quality);
    if (encoded.length <= MAX_DATA_URL_CHARS) {
      return encoded;
    }
  }
  return encodeCanvas(image, 1024, 'image/jpeg', 0.7);
}

/** Probe an image's natural dimensions from any img-loadable src. */
export async function loadImageNaturalSize(
  src: string,
): Promise<{ height: number; width: number } | null> {
  try {
    const image = await loadImage(src);
    if (!image.naturalWidth || !image.naturalHeight) {
      return null;
    }
    return { width: image.naturalWidth, height: image.naturalHeight };
  } catch {
    return null;
  }
}
