import { generateImage, type GeneratedFile } from 'ai';
import {
  buildAiSvgPrompt,
  providerOptionsForSvgModel,
  svgAspectRatioParam,
  type AiSvgGenerationInput,
} from '../aiSvgOptions';
import { GenerationError } from './errors';
import { clampModelTimeoutMs } from './functionBudget';
import {
  formatGatewayError,
  hasGatewayCredentials,
  logAiCallInput,
  logAiCallOutput,
} from './gateway';
import { resolveMediaType } from './imageGen';

const LOG_PREFIX = '[svgGen]';
const DEFAULT_TIMEOUT_MS = 180_000;

export type GeneratedSvgAsset = {
  bytes: Buffer;
  mediaType: 'image/svg+xml';
};

function toBytes(image: GeneratedFile | undefined): Buffer | null {
  if (!image) {
    return null;
  }
  if ('base64' in image && image.base64) {
    return Buffer.from(image.base64, 'base64');
  }
  if ('uint8Array' in image && image.uint8Array) {
    return Buffer.from(image.uint8Array);
  }
  return null;
}

/**
 * Generate one SVG with a dedicated SVG model on AI Gateway. These models emit
 * production vector markup, so the output is stored as returned — no rewriting,
 * no repair pass, and no retry on failure.
 * Author: Mike
 */
export async function generateSvgAsset(
  input: AiSvgGenerationInput,
): Promise<GeneratedSvgAsset> {
  if (!hasGatewayCredentials()) {
    throw new GenerationError(
      'LLM_FAILED',
      'AI Gateway credentials are missing. Run vercel env pull or set AI_GATEWAY_API_KEY.',
      503,
    );
  }

  const { model } = input;
  const prompt = buildAiSvgPrompt(input);
  const aspectRatio = svgAspectRatioParam(model, input.aspectRatio);
  const providerOptions = providerOptionsForSvgModel(model);
  const timeoutMs = clampModelTimeoutMs(
    Number(process.env.SVG_GENERATION_TIMEOUT_MS ?? DEFAULT_TIMEOUT_MS),
  );

  logAiCallInput(LOG_PREFIX, 'SVG generation', {
    model,
    prompt,
    aspectRatio: aspectRatio ?? null,
    providerOptions: providerOptions ?? null,
    timeoutMs,
  });

  let result: Awaited<ReturnType<typeof generateImage>>;
  try {
    result = await generateImage({
      model,
      prompt,
      maxRetries: 0,
      ...(aspectRatio ? { aspectRatio } : {}),
      ...(providerOptions ? { providerOptions } : {}),
      abortSignal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    console.error(`${LOG_PREFIX} AI Gateway call failed`, {
      model,
      error: formatGatewayError(error),
    });
    throw new GenerationError('LLM_FAILED', 'SVG generation failed.', 502);
  }

  logAiCallOutput(LOG_PREFIX, 'SVG generation', result);

  const image = result.images[0];
  const bytes = toBytes(image);
  if (!bytes || bytes.length === 0) {
    console.error(`${LOG_PREFIX} SVG generation returned no usable file`, {
      model,
      imageCount: result.images.length,
      warnings: result.warnings,
    });
    throw new GenerationError('IMAGE_FAILED', 'The model returned no SVG.', 502);
  }

  if (resolveMediaType(bytes, image?.mediaType) !== 'image/svg+xml') {
    console.error(`${LOG_PREFIX} SVG generation returned a non-SVG file`, {
      model,
      mediaType: image?.mediaType ?? null,
    });
    throw new GenerationError(
      'IMAGE_FAILED',
      'The model returned a raster image instead of SVG. Try again or switch the SVG model.',
      502,
    );
  }

  return { bytes, mediaType: 'image/svg+xml' };
}
