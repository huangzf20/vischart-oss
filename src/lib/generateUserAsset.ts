import type {
  AiImageEditAction,
  AiImageFileFormat,
  AiImageQuality,
  AiImageReferenceInput,
} from './aiImageOptions';
import { authHeaders } from './apiAuth';
import { applyCreditsHeader } from './creditsStore';

export type GeneratedUserAsset = {
  id: string;
  src: string;
  storagePath: string;
  mediaType: string;
  source: 'ai';
  kind: 'other';
  prompt: string;
};

export type GenerateUserAssetInput = {
  mode?: 'generate' | 'edit';
  prompt: string;
  action?: AiImageEditAction;
  aspectRatio?: string;
  fileFormat?: AiImageFileFormat;
  model?: string;
  quality?: AiImageQuality;
  referenceImages?: AiImageReferenceInput[];
  /** Explicit pixel size when the model accepts discrete WxH values. */
  size?: { height: number; width: number };
  style?: string;
};

/**
 * Generate or edit a canvas image via the server AI pipeline and persist it as a user asset.
 * Author: Mike
 */
export async function generateUserAsset(
  input: GenerateUserAssetInput,
): Promise<GeneratedUserAsset> {
  const mode = input.mode === 'edit' ? 'edit' : 'generate';
  const prompt = input.prompt.trim();
  if (mode === 'generate' && !prompt) {
    throw new Error('Prompt is required.');
  }

  const response = await fetch('/api/assets/generate', {
    method: 'POST',
    headers: await authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      mode,
      prompt,
      ...(input.action ? { action: input.action } : {}),
      ...(input.aspectRatio ? { aspectRatio: input.aspectRatio } : {}),
      ...(input.model ? { model: input.model } : {}),
      ...(input.quality ? { quality: input.quality } : {}),
      ...(input.fileFormat ? { fileFormat: input.fileFormat } : {}),
      ...(input.size ? { size: input.size } : {}),
      ...(input.style ? { style: input.style } : {}),
      ...(input.referenceImages?.length ? { referenceImages: input.referenceImages } : {}),
    }),
  });

  applyCreditsHeader(response);
  const payload = await response.json();

  if (!response.ok) {
    throw new Error(payload.message ?? 'Image generation failed.');
  }

  if (!payload.id || !payload.src) {
    throw new Error('Image generation response was incomplete.');
  }

  return payload as GeneratedUserAsset;
}
