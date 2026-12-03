import { extensionForMediaType } from './userAssetSrc';

/** Trigger a browser file download for a remote or same-origin URL. Author: Mike */
export async function downloadUrl(url: string, filename: string): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Download failed (${response.status}).`);
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    link.rel = 'noopener';
    link.click();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function filenameFromMediaType(
  prefix: string,
  id: string,
  mediaType: string,
): string {
  const shortId = id.slice(0, 8);
  return `${prefix}-${shortId}.${extensionForMediaType(mediaType)}`;
}
