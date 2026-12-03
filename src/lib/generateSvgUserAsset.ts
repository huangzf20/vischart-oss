import type { AiSvgGenerationInput } from './aiSvgOptions';
import { authHeaders } from './apiAuth';
import { applyCreditsHeader } from './creditsStore';
import type { GeneratedUserAsset } from './generateUserAsset';

/** Generate and persist an SVG-model asset through the server. Author: Mike */
export async function generateSvgUserAsset(
  input: AiSvgGenerationInput,
): Promise<GeneratedUserAsset> {
  const response = await fetch('/api/assets/generate-svg', {
    method: 'POST',
    headers: await authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      prompt: input.prompt.trim(),
      model: input.model,
      assetType: input.assetType,
      style: input.style,
      aspectRatio: input.aspectRatio,
      ...(input.brandColors?.length ? { brandColors: input.brandColors } : {}),
    }),
  });

  applyCreditsHeader(response);
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.message ?? 'SVG generation failed.');
  }
  if (!payload.id || !payload.src || payload.mediaType !== 'image/svg+xml') {
    throw new Error('SVG generation response was incomplete.');
  }
  return payload as GeneratedUserAsset;
}
