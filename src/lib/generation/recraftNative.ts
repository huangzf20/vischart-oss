import sharp from 'sharp';
import type { RecraftUtilityAction } from '../aiImageOptions';
import { resolveMediaType, type GeneratedImage } from './imageGen';

const RECRAFT_API_BASE = 'https://external.api.recraft.ai/v1';
const RECRAFT_TIMEOUT_MS = 120_000;
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
export const RECRAFT_MAX_INPUT_BYTES = 15 * 1024 * 1024;
export const RECRAFT_INPUT_TOO_LARGE_MESSAGE =
  'Image is too large. Try a smaller image (max 15MB).';

const RECRAFT_PATHS: Record<RecraftUtilityAction, string> = {
  remove_bg: '/images/removeBackground',
  vectorize: '/images/vectorize',
  upscale: '/images/crispUpscale',
};

export function recraftPathForAction(action: RecraftUtilityAction): string {
  return RECRAFT_PATHS[action];
}

export class RecraftInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RecraftInputError';
  }
}

export async function prepareRecraftImageInput(
  bytes: Buffer,
  declaredMediaType?: string,
): Promise<string> {
  const mediaType = resolveMediaType(bytes, declaredMediaType);
  if (bytes.byteLength <= RECRAFT_MAX_INPUT_BYTES) {
    return `data:${mediaType};base64,${bytes.toString('base64')}`;
  }
  if (mediaType === 'image/svg+xml') {
    throw new RecraftInputError(RECRAFT_INPUT_TOO_LARGE_MESSAGE);
  }

  const attempts: Array<{ edge: number; quality: number }> = [
    { edge: 4096, quality: 85 },
    { edge: 3072, quality: 80 },
    { edge: 2048, quality: 75 },
    { edge: 1536, quality: 70 },
    { edge: 1024, quality: 65 },
  ];
  try {
    for (const attempt of attempts) {
      const compressed = await sharp(bytes, { limitInputPixels: 100_000_000 })
        .rotate()
        .resize(attempt.edge, attempt.edge, {
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: attempt.quality, alphaQuality: attempt.quality, effort: 4 })
        .toBuffer();
      if (compressed.byteLength <= RECRAFT_MAX_INPUT_BYTES) {
        return `data:image/webp;base64,${compressed.toString('base64')}`;
      }
    }
  } catch {
    throw new RecraftInputError(RECRAFT_INPUT_TOO_LARGE_MESSAGE);
  }

  throw new RecraftInputError(RECRAFT_INPUT_TOO_LARGE_MESSAGE);
}

async function readErrorMessage(response: Response): Promise<string> {
  const text = await response.text().catch(() => '');
  if (!text) {
    return `Recraft request failed with status ${response.status}.`;
  }
  try {
    const parsed = JSON.parse(text) as { code?: string; message?: string };
    return parsed.message ?? parsed.code ?? text;
  } catch {
    return text;
  }
}

async function bytesFromResultUrl(url: string, fetchImpl: typeof fetch): Promise<Buffer> {
  if (url.startsWith('data:')) {
    const base64 = url.slice(url.indexOf(',') + 1);
    return Buffer.from(base64, 'base64');
  }
  if (url.startsWith('http://') || url.startsWith('https://')) {
    const response = await fetchImpl(url);
    if (!response.ok) {
      throw new Error(`Failed to download the Recraft result (status ${response.status}).`);
    }
    return Buffer.from(await response.arrayBuffer());
  }
  if (BASE64_PATTERN.test(url)) {
    return Buffer.from(url, 'base64');
  }
  throw new Error('Recraft returned an unsupported image reference.');
}

/**
 * Call one of Recraft's native image tools. These live outside AI Gateway, whose
 * Recraft image-input routes return 404, so this hits Recraft's REST API directly.
 * Author: Mike
 */
export async function runRecraftUtility(options: {
  action: RecraftUtilityAction;
  fetchImpl?: typeof fetch;
  imageUrl: string;
  token?: string;
}): Promise<GeneratedImage> {
  const token = options.token?.trim();
  if (!token) {
    throw new Error('RECRAFT_API_TOKEN is not configured on the server.');
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const response = await fetchImpl(`${RECRAFT_API_BASE}${recraftPathForAction(options.action)}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      image_url: options.imageUrl,
      response_format: 'b64_json',
    }),
    signal: AbortSignal.timeout(RECRAFT_TIMEOUT_MS),
  });

  if (!response.ok) {
    const message = await readErrorMessage(response);
    if (/image size|no more than 15728640|image is too large/i.test(message)) {
      throw new RecraftInputError(RECRAFT_INPUT_TOO_LARGE_MESSAGE);
    }
    throw new Error(message);
  }

  const payload = (await response.json()) as {
    image?: { b64_json?: string; url?: string };
  };
  const image = payload.image;
  const declaredBase64 = image?.b64_json?.trim();
  const resultUrl = image?.url?.trim();

  const bytes = declaredBase64
    ? Buffer.from(declaredBase64, 'base64')
    : resultUrl
      ? await bytesFromResultUrl(resultUrl, fetchImpl)
      : null;

  if (!bytes || bytes.length === 0) {
    throw new Error('Recraft returned no image data.');
  }

  return {
    base64: bytes.toString('base64'),
    mediaType: resolveMediaType(bytes, undefined),
  };
}
