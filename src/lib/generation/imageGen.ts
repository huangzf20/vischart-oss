import { generateImage, generateText, type GeneratedFile } from 'ai';
import type { ProjectType } from '../projectCatalog';
import type { AiImageFileFormat, AiImageQuality } from '../aiImageOptions';
import {
  DEFAULT_AI_IMAGE_FILE_FORMAT,
  providerOptionsForFileFormat,
  resolveAiImageModelForQuality,
} from '../aiImageOptions';
import { resolveImageSize } from './artboard';
import { clampModelTimeoutMs } from './functionBudget';
import { formatGatewayError, hasGatewayCredentials, logAiCallInput, logAiCallOutput } from './gateway';

const LOG_PREFIX = '[imageGen]';
const DEFAULT_IMAGE_TIMEOUT_MS = 120_000;
/** Seedream 2K via Gateway often queues past 2 minutes under load. */
const SEEDREAM_IMAGE_TIMEOUT_MS = 300_000;

export type GeneratedImage = {
  base64: string;
  mediaType: string;
};

type ImageProviderOptions = Parameters<typeof generateImage>[0]['providerOptions'];
type ImagePrompt = Parameters<typeof generateImage>[0]['prompt'];

export function resolveImageTimeoutMs(model: string): number {
  const fromEnv = Number(process.env.IMAGE_GENERATION_TIMEOUT_MS);
  if (Number.isFinite(fromEnv) && fromEnv > 0) {
    return clampModelTimeoutMs(fromEnv);
  }
  if (model.toLowerCase().includes('seedream')) {
    return clampModelTimeoutMs(SEEDREAM_IMAGE_TIMEOUT_MS);
  }
  return clampModelTimeoutMs(DEFAULT_IMAGE_TIMEOUT_MS);
}

// The AI SDK's built-in media type sniffer only knows binary raster signatures, so it
// mislabels SVG (plain-text XML) as image/png. Detect that case ourselves by checking
// whether the decoded bytes start with '<' once leading whitespace is skipped.
export function resolveMediaType(bytes: Buffer, declaredMediaType: string | undefined): string {
  let i = 0;
  while (
    i < bytes.length &&
    (bytes[i] === 0x20 || bytes[i] === 0x09 || bytes[i] === 0x0a || bytes[i] === 0x0d)
  ) {
    i += 1;
  }
  if (bytes[i] === 0x3c) {
    return 'image/svg+xml';
  }
  return declaredMediaType ?? 'image/png';
}

function toGeneratedImage(image: GeneratedFile | undefined): GeneratedImage | null {
  if (!image) {
    return null;
  }

  if ('base64' in image && image.base64) {
    const bytes = Buffer.from(image.base64, 'base64');
    return { base64: image.base64, mediaType: resolveMediaType(bytes, image.mediaType) };
  }

  if ('uint8Array' in image && image.uint8Array) {
    const buffer = Buffer.from(image.uint8Array);
    return {
      base64: buffer.toString('base64'),
      mediaType: resolveMediaType(buffer, image.mediaType),
    };
  }

  return null;
}

export function imageToDataUrl(image: GeneratedImage): string {
  return `data:${image.mediaType};base64,${image.base64}`;
}

/**
 * Gemini image models (e.g. google/gemini-3.1-flash-image) are chat models on AI
 * Gateway: they reject the images endpoint and must be called via generateText.
 * Gateway selects image output automatically for these models.
 */
export function isGeminiImageModel(model: string): boolean {
  const id = model.toLowerCase();
  return id.startsWith('google/gemini') && id.includes('image');
}

type GeminiContentPart =
  | { text: string; type: 'text' }
  | { image: string | Buffer; type: 'image' };

function toGeminiContent(prompt: ImagePrompt): GeminiContentPart[] {
  if (typeof prompt === 'string') {
    return [{ text: prompt, type: 'text' }];
  }

  const parts: GeminiContentPart[] = [];
  if (prompt.text) {
    parts.push({ text: prompt.text, type: 'text' });
  }
  for (const image of prompt.images) {
    parts.push({ image: image as string | Buffer, type: 'image' });
  }
  return parts;
}

async function generateGeminiImageAsset(options: {
  aspectRatio: string;
  model: string;
  prompt: ImagePrompt;
  quality?: AiImageQuality;
}): Promise<GeneratedImage | null> {
  const timeoutMs = resolveImageTimeoutMs(options.model);
  logAiCallInput(LOG_PREFIX, 'gemini image generation', {
    model: options.model,
    prompt: options.prompt,
    timeoutMs,
  });

  try {
    const result = await generateText({
      model: options.model,
      messages: [{ role: 'user', content: toGeminiContent(options.prompt) }],
      abortSignal: AbortSignal.timeout(timeoutMs),
    });

    logAiCallOutput(LOG_PREFIX, 'gemini image generation', result);

    const imageFiles = result.files.filter((candidate) =>
      candidate.mediaType.startsWith('image/'),
    );
    const file = imageFiles[0];
    const image = toGeneratedImage(file);
    if (!image) {
      console.error(`${LOG_PREFIX} Gemini image generation returned no usable image`, {
        model: options.model,
        fileCount: result.files.length,
      });
    }
    return image;
  } catch (error) {
    console.error(`${LOG_PREFIX} Gemini image generation failed`, {
      model: options.model,
      error: formatGatewayError(error),
      prompt: options.prompt,
    });
    return null;
  }
}

export async function generateImageAsset(options: {
  aspectRatio: string;
  model: string;
  projectType: ProjectType;
  prompt: ImagePrompt;
  providerOptions?: ImageProviderOptions;
  quality?: AiImageQuality;
  fileFormat?: AiImageFileFormat;
  /** Explicit WxH when the user picked custom pixels (gpt-image / recraft). */
  size?: `${number}x${number}`;
}): Promise<GeneratedImage | null> {
  if (!hasGatewayCredentials()) {
    console.warn(`${LOG_PREFIX} Skipping image generation because gateway credentials are missing`, {
      model: options.model,
    });
    return null;
  }

  const format = options.fileFormat ?? DEFAULT_AI_IMAGE_FILE_FORMAT;
  const model = resolveAiImageModelForQuality(options.model, options.quality);
  const formatProviderOptions = providerOptionsForFileFormat(options.model, format);
  const providerOptions = {
    ...(formatProviderOptions ?? {}),
    ...(options.providerOptions ?? {}),
  } as ImageProviderOptions | undefined;
  const hasProviderOptions = Boolean(
    providerOptions && Object.keys(providerOptions).length > 0,
  );

  if (isGeminiImageModel(model)) {
    return generateGeminiImageAsset({ ...options, model });
  }

  const size =
    options.size ??
    resolveImageSize(options.aspectRatio, model, options.projectType, options.quality);
  const timeoutMs = resolveImageTimeoutMs(model);
  logAiCallInput(LOG_PREFIX, 'image generation', {
    model,
    prompt: options.prompt,
    size,
    quality: options.quality ?? null,
    fileFormat: format,
    timeoutMs,
    providerOptions: hasProviderOptions ? providerOptions : null,
  });

  try {
    const result = await generateImage({
      model,
      prompt: options.prompt,
      size,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(timeoutMs),
      ...(hasProviderOptions ? { providerOptions } : {}),
    });

    logAiCallOutput(LOG_PREFIX, 'image generation', result);

    const image = toGeneratedImage(result.images[0]);
    if (!image) {
      console.error(`${LOG_PREFIX} Image generation returned no usable image`, {
        model,
        imageCount: result.images.length,
        warnings: result.warnings,
      });
    }
    return image;
  } catch (error) {
    console.error(`${LOG_PREFIX} Image generation failed`, {
      model,
      error: formatGatewayError(error),
      prompt: options.prompt,
      size,
    });
    return null;
  }
}
