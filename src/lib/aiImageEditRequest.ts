import {
  DEFAULT_AI_IMAGE_ASPECT_RATIO,
  editActionSupportsQuality,
  editActionSupportsRatio,
  type AiImageEditAction,
  type AiImageQuality,
  type AiImageReferenceInput,
} from './aiImageOptions';
import type { GenerateUserAssetInput } from './generateUserAsset';
import { nearestSupportedAspectRatio } from './generation/artboard';

export type AiImageEditSizeValue = { kind: 'ratio'; aspectRatio: string };

export type BuildAiImageEditGenerateInputOptions = {
  action: AiImageEditAction | null;
  prompt: string;
  quality: AiImageQuality;
  reference: AiImageReferenceInput;
  sizeValue: AiImageEditSizeValue;
  sourceSize: { height: number; width: number } | null;
  style: string;
};

/**
 * Build the generateUserAsset payload for an AI Images edit apply.
 * Author: Mike
 */
export function buildAiImageEditGenerateInput(
  options: BuildAiImageEditGenerateInputOptions,
): GenerateUserAssetInput {
  const note = options.prompt.trim();
  const usesSelectedRatio = editActionSupportsRatio(options.action);
  const usesSelectedQuality = editActionSupportsQuality(options.action);
  const targetRatio = usesSelectedRatio
    ? options.sizeValue.aspectRatio
    : options.sourceSize
      ? nearestSupportedAspectRatio(options.sourceSize.width, options.sourceSize.height)
      : DEFAULT_AI_IMAGE_ASPECT_RATIO;

  return {
    mode: 'edit',
    ...(options.action ? { action: options.action } : {}),
    prompt: note,
    ...(options.action === 'restyle' ? { style: options.style } : {}),
    aspectRatio: targetRatio,
    ...(usesSelectedQuality ? { quality: options.quality } : {}),
    referenceImages: [options.reference],
  };
}
