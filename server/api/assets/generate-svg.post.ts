import { defineEventHandler } from 'nitro/h3';
import { withCredits } from '../../../api/_lib/credits';
import { uploadUserAsset } from '../../../api/_lib/userAssets';
import { parseAiSvgGenerationBody } from '../../../src/lib/aiSvgOptions';
import { isGenerationError } from '../../../src/lib/generation/errors';
import { generateSvgAsset } from '../../../src/lib/generation/svgGen';
import { parseAssetSrc } from '../../../src/lib/userAssetSrc';
import {
  authenticateRequest,
  creditsHeader,
  aiGuardResponse,
  internalErrorResponse,
  json,
} from '../../lib/http';

function assetIdFromSrc(src: string): string | null {
  const ref = parseAssetSrc(src);
  if (!ref) {
    return null;
  }
  const filename = ref.storagePath.split('/').pop() ?? '';
  const dot = filename.lastIndexOf('.');
  return dot > 0 ? filename.slice(0, dot) : filename || null;
}

/** Generate an SVG with a dedicated SVG model and persist it as an AI user asset. Author: Mike */
export default defineEventHandler(async (event) => {
  const auth = await authenticateRequest(event.req);
  if (auth.response) {
    return auth.response;
  }

  const body = await event.req.json().catch(() => null);
  const parsed = parseAiSvgGenerationBody(body);
  if (!parsed.ok) {
    return json({ code: parsed.code, message: parsed.message }, parsed.status);
  }

  try {
    const { balance, value } = await withCredits({
      safetyPrompt: parsed.value.prompt,
      type: 'svg_generate',
      userId: auth.user.id,
      run: async () => {
        const generated = await generateSvgAsset(parsed.value);
        const src = await uploadUserAsset({
          bytes: generated.bytes,
          kind: 'other',
          mediaType: generated.mediaType,
          prompt: parsed.value.prompt,
          source: 'ai',
          userId: auth.user.id,
        });
        const ref = parseAssetSrc(src);
        const id = assetIdFromSrc(src);
        if (!ref || !id) {
          throw new Error('Failed to resolve generated SVG asset.');
        }
        return {
          id,
          src,
          storagePath: ref.storagePath,
          mediaType: generated.mediaType,
          source: 'ai' as const,
          kind: 'other' as const,
          prompt: parsed.value.prompt,
        };
      },
    });
    return json(value, 200, creditsHeader(balance));
  } catch (error) {
    const guarded = aiGuardResponse(error);
    if (guarded) {
      return guarded;
    }
    if (isGenerationError(error)) {
      return json({ code: error.code, message: error.message }, error.status);
    }
    return internalErrorResponse(
      'api/assets/generate-svg',
      error,
      { code: 'ASSET_SAVE_FAILED', message: 'SVG asset could not be saved.' },
      { userId: auth.user.id },
    );
  }
});
