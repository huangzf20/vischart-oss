import { defineEventHandler } from 'nitro/h3';
import { withCredits, type AiRequestType } from '../../../api/_lib/credits';
import { getEnv } from '../../../api/_lib/localEnv';
import { OUTBOUND_FETCH_ERROR, fetchExternalImage } from '../../../api/_lib/safeFetch';
import { downloadUserAssetUrl, uploadUserAsset } from '../../../api/_lib/userAssets';
import {
  AI_IMAGE_EDIT_MAX_PROMPT_CHARS,
  AI_IMAGE_MAX_REFERENCE_IMAGES,
  aiImageEditActionLabel,
  aiImagePromptLengthError,
  buildAiImageEditPrompt,
  buildAiImagePrompt,
  coerceAiImageFileFormat,
  isAiImageAspectRatio,
  isAiImageEditAction,
  isAiImageFileFormat,
  isAiImageModel,
  isAiImageQuality,
  isRecraftUtilityAction,
  isSvgAiImageSource,
  maxReferenceImagesForModel,
  resolveAiImageEditModel,
  resolveAiImageModelForQuality,
  type AiImageReferenceInput,
  type RecraftUtilityAction,
} from '../../../src/lib/aiImageOptions';
import { AI_PROMPT_OPTIMIZE_MIN_CHARS } from '../../../src/lib/aiPromptOptimize';
import {
  isSupportedImageSize,
  modelSupportsExplicitImageSize,
  nearestSupportedAspectRatio,
  nearestSupportedImageSize,
} from '../../../src/lib/generation/artboard';
import { generateImageAsset, type GeneratedImage } from '../../../src/lib/generation/imageGen';
import {
  prepareRecraftImageInput,
  runRecraftUtility,
} from '../../../src/lib/generation/recraftNative';
import { RASTER_IMAGE_MODEL } from '../../../src/lib/generation/imageModels';
import { parseAssetSrc } from '../../../src/lib/userAssetSrc';
import {
  authenticateRequest,
  creditsHeader,
  aiGuardResponse,
  internalErrorResponse,
  json,
} from '../../lib/http';

const MAX_REFERENCE_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_REFERENCE_DATA_URL_CHARS = 8 * 1024 * 1024;
const MAX_RECRAFT_SOURCE_BYTES = 50 * 1024 * 1024;
const REFERENCE_FETCH_TIMEOUT_MS = 15_000;

function assetIdFromSrc(src: string): string | null {
  const ref = parseAssetSrc(src);
  if (!ref) {
    return null;
  }

  const filename = ref.storagePath.split('/').pop() ?? '';
  const dot = filename.lastIndexOf('.');
  return dot > 0 ? filename.slice(0, dot) : filename || null;
}

function bufferFromDataUrl(dataUrl: string): Buffer {
  if (dataUrl.length > MAX_REFERENCE_DATA_URL_CHARS) {
    throw new Error('Reference image is too large.');
  }

  const match = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/is.exec(dataUrl);
  if (!match) {
    throw new Error('Reference image data URL is invalid.');
  }

  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_REFERENCE_IMAGE_BYTES) {
    throw new Error('Reference image exceeds the 10MB size limit.');
  }
  return bytes;
}

async function imageFromUrl(
  url: string,
  maxBytes: number,
): Promise<{ bytes: Buffer; contentType: string }> {
  const stored = await downloadUserAssetUrl(url);
  if (stored) {
    if (stored.bytes.byteLength === 0 || stored.bytes.byteLength > maxBytes) {
      throw new Error('Reference image exceeds the size limit.');
    }
    return stored;
  }

  return fetchExternalImage(url, {
    maxBytes,
    timeoutMs: REFERENCE_FETCH_TIMEOUT_MS,
  });
}

async function bufferFromUrl(url: string): Promise<Buffer> {
  const { bytes } = await imageFromUrl(url, MAX_REFERENCE_IMAGE_BYTES);
  return bytes;
}

async function resolveReferenceImages(refs: AiImageReferenceInput[]): Promise<Buffer[]> {
  const buffers: Buffer[] = [];
  for (const ref of refs) {
    if (typeof ref.dataUrl === 'string' && ref.dataUrl) {
      buffers.push(bufferFromDataUrl(ref.dataUrl));
    } else if (typeof ref.url === 'string' && ref.url) {
      buffers.push(await bufferFromUrl(ref.url));
    }
  }
  return buffers;
}

type GenerateBody = {
  action?: unknown;
  aspectRatio?: unknown;
  fileFormat?: unknown;
  mode?: unknown;
  model?: unknown;
  prompt?: unknown;
  quality?: unknown;
  referenceImages?: unknown;
  size?: unknown;
  style?: unknown;
};

/**
 * Reserve credits, run one image producer, and persist whatever it returns.
 * Failures inside `produce` must throw so `withCredits` refunds the reservation.
 */
async function respondWithGeneratedAsset(options: {
  produce: () => Promise<GeneratedImage | null>;
  prompt: string;
  type: AiRequestType;
  userId: string;
}): Promise<Response> {
  try {
    const { balance, value } = await withCredits({
      run: async () => {
        const image = await options.produce();
        if (!image) {
          throw new Error('Image generation failed.');
        }

        const src = await uploadUserAsset({
          bytes: Buffer.from(image.base64, 'base64'),
          kind: 'other',
          mediaType: image.mediaType,
          prompt: options.prompt,
          source: 'ai',
          userId: options.userId,
        });

        const ref = parseAssetSrc(src);
        const id = assetIdFromSrc(src);
        if (!ref || !id) {
          throw new Error('Failed to resolve generated asset.');
        }

        return {
          id,
          src,
          storagePath: ref.storagePath,
          mediaType: image.mediaType,
          source: 'ai',
          kind: 'other',
          prompt: options.prompt,
        };
      },
      safetyPrompt: options.type === 'image_utility' ? undefined : options.prompt,
      type: options.type,
      userId: options.userId,
    });

    return json(value, 200, creditsHeader(balance));
  } catch (error) {
    const guarded = aiGuardResponse(error);
    if (guarded) {
      return guarded;
    }
    if (error instanceof Error && error.name === 'RecraftInputError') {
      return json({ code: 'INVALID_REFERENCE', message: error.message }, 400);
    }

    return internalErrorResponse(
      'api/assets/generate',
      error,
      { code: 'IMAGE_FAILED', message: 'Image generation failed.' },
      { userId: options.userId },
    );
  }
}

/**
 * Remove BG / To SVG / Upscale run on Recraft's own REST API, so they skip the
 * Gateway model plumbing entirely and are charged as cheap utility requests.
 */
async function respondWithRecraftUtility(options: {
  action: RecraftUtilityAction;
  source: AiImageReferenceInput | undefined;
  userId: string;
}): Promise<Response> {
  const label = aiImageEditActionLabel(options.action) ?? options.action;
  const source = options.source;
  const dataUrl = typeof source?.dataUrl === 'string' ? source.dataUrl.trim() : '';
  const url = typeof source?.url === 'string' ? source.url.trim() : '';
  const imageUrl = dataUrl || url;

  if (!imageUrl) {
    return json({ code: 'NO_INPUT', message: 'A source image is required.' }, 400);
  }
  if (!/^(data:image\/|https?:\/\/)/i.test(imageUrl)) {
    return json(
      { code: 'NO_INPUT', message: 'The source image must be a data URL or an http(s) URL.' },
      400,
    );
  }
  // Recraft only keeps vector output for remove-background; vectorize and crisp
  // upscale reject SVG input outright.
  if (options.action !== 'remove_bg' && isSvgAiImageSource({ dataUrl, url })) {
    return json(
      {
        code: 'UNSUPPORTED_SOURCE',
        message: `${label} needs a PNG, JPG or WEBP source image.`,
      },
      400,
    );
  }

  let preparedImageUrl: string;
  try {
    if (dataUrl) {
      const match = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/is.exec(dataUrl);
      if (!match) {
        return json({ code: 'INVALID_REFERENCE', message: 'The source image is invalid.' }, 400);
      }
      preparedImageUrl = await prepareRecraftImageInput(
        Buffer.from(match[2], 'base64'),
        match[1],
      );
    } else {
      const sourceImage = await imageFromUrl(url, MAX_RECRAFT_SOURCE_BYTES);
      preparedImageUrl = await prepareRecraftImageInput(
        sourceImage.bytes,
        sourceImage.contentType,
      );
    }
  } catch (error) {
    if (error instanceof Error && error.name === 'RecraftInputError') {
      return json({ code: 'INVALID_REFERENCE', message: error.message }, 400);
    }
    return internalErrorResponse(
      'api/assets/generate Recraft source',
      error,
      { code: 'INVALID_REFERENCE', message: OUTBOUND_FETCH_ERROR, status: 400 },
      { userId: options.userId },
    );
  }

  return respondWithGeneratedAsset({
    produce: () =>
      runRecraftUtility({
        action: options.action,
        imageUrl: preparedImageUrl,
        token: getEnv('RECRAFT_API_TOKEN'),
      }),
    prompt: label,
    type: 'image_utility',
    userId: options.userId,
  });
}

function parseBodySize(value: unknown): { height: number; width: number } | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const width = Number((value as { width?: unknown }).width);
  const height = Number((value as { height?: unknown }).height);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  return { width: Math.round(width), height: Math.round(height) };
}

export default defineEventHandler(async (event) => {
  const auth = await authenticateRequest(event.req);
  if (auth.response) {
    return auth.response;
  }

  const body = (await event.req.json().catch(() => null)) as GenerateBody | null;
  const mode = body?.mode === 'edit' ? 'edit' : 'generate';
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  const promptLengthError = aiImagePromptLengthError(
    prompt,
    mode === 'edit' ? AI_IMAGE_EDIT_MAX_PROMPT_CHARS : undefined,
  );
  if (promptLengthError) {
    return json({ code: 'PROMPT_TOO_LONG', message: promptLengthError }, 400);
  }
  const style = typeof body?.style === 'string' ? body.style : undefined;
  const aspectRatio =
    typeof body?.aspectRatio === 'string' && isAiImageAspectRatio(body.aspectRatio)
      ? body.aspectRatio
      : '1:1';
  const quality =
    typeof body?.quality === 'string' && isAiImageQuality(body.quality) ? body.quality : undefined;
  const referenceImages = (
    Array.isArray(body?.referenceImages) ? body.referenceImages : []
  )
    .filter(
      (ref): ref is AiImageReferenceInput =>
        typeof ref === 'object' &&
        ref !== null &&
        (typeof (ref as AiImageReferenceInput).url === 'string' ||
          typeof (ref as AiImageReferenceInput).dataUrl === 'string'),
    )
    .slice(0, AI_IMAGE_MAX_REFERENCE_IMAGES);

  let model: string;
  let finalPrompt: string;

  if (mode === 'edit') {
    const action =
      typeof body?.action === 'string' && isAiImageEditAction(body.action) ? body.action : null;
    if (isRecraftUtilityAction(action)) {
      return respondWithRecraftUtility({
        action,
        source: referenceImages[0],
        userId: auth.user.id,
      });
    }
    if (!action && !prompt) {
      return json(
        { code: 'NO_INPUT', message: 'An edit action or instructions are required.' },
        400,
      );
    }
    if (referenceImages.length === 0) {
      return json({ code: 'NO_INPUT', message: 'A source image is required.' }, 400);
    }
    model = resolveAiImageEditModel(action);
    finalPrompt = action ? buildAiImageEditPrompt({ action, aspectRatio, prompt, style }) : prompt;
  } else {
    if (prompt.length < AI_PROMPT_OPTIMIZE_MIN_CHARS) {
      return json(
        {
          code: 'NO_INPUT',
          message: `Prompt must be at least ${AI_PROMPT_OPTIMIZE_MIN_CHARS} characters.`,
        },
        400,
      );
    }
    model =
      typeof body?.model === 'string' && isAiImageModel(body.model)
        ? body.model
        : RASTER_IMAGE_MODEL;
    finalPrompt = buildAiImagePrompt(prompt, style);
  }

  // Recraft: Quality picks standard (1K) vs Pro (2K/4K) Gateway model + size table.
  model = resolveAiImageModelForQuality(model, quality);

  const fileFormat = coerceAiImageFileFormat(
    typeof body?.fileFormat === 'string' && isAiImageFileFormat(body.fileFormat)
      ? body.fileFormat
      : undefined,
  );

  const maxReferences = maxReferenceImagesForModel(model);
  if (referenceImages.length > maxReferences) {
    return json(
      {
        code: 'TOO_MANY_REFERENCES',
        message:
          maxReferences === 0
            ? `${model} only supports text-to-image via AI Gateway. Remove reference images or switch to Gemini / GPT Image 2.`
            : `${model} accepts at most ${maxReferences} reference image(s).`,
      },
      400,
    );
  }

  const requestedSize = parseBodySize(body?.size);
  let explicitSize: `${number}x${number}` | undefined;
  let resolvedAspectRatio = aspectRatio;
  if (requestedSize && modelSupportsExplicitImageSize(model)) {
    const accepted = isSupportedImageSize(
      requestedSize.width,
      requestedSize.height,
      model,
      quality,
    )
      ? requestedSize
      : nearestSupportedImageSize(
          requestedSize.width,
          requestedSize.height,
          model,
          quality,
        );
    explicitSize = `${accepted.width}x${accepted.height}`;
    resolvedAspectRatio = nearestSupportedAspectRatio(accepted.width, accepted.height);
  }

  // Resolved before reserving credits so a rejected reference URL is a plain
  // 400 instead of a spend/refund round trip.
  let images: Buffer[];
  try {
    images = await resolveReferenceImages(referenceImages);
  } catch (error) {
    return internalErrorResponse(
      'api/assets/generate reference',
      error,
      { code: 'INVALID_REFERENCE', message: OUTBOUND_FETCH_ERROR, status: 400 },
      { userId: auth.user.id },
    );
  }

  return respondWithGeneratedAsset({
    produce: async () => {
      return generateImageAsset({
        model,
        prompt: images.length > 0 ? { text: finalPrompt, images } : finalPrompt,
        aspectRatio: resolvedAspectRatio,
        projectType: 'poster',
        // Enhance may pass quality; other edits omit it and keep the model default.
        quality,
        fileFormat: mode === 'generate' ? fileFormat : undefined,
        size: explicitSize,
      });
    },
    prompt: finalPrompt,
    type: mode === 'edit' ? 'image_edit' : 'image_generate',
    userId: auth.user.id,
  });
});
