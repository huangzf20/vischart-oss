import { defineEventHandler } from 'nitro/h3';
import { withCredits } from '../../../api/_lib/credits';
import { parseAiPromptOptimizeBody } from '../../../src/lib/aiPromptOptimize';
import { isGenerationError } from '../../../src/lib/generation/errors';
import { optimizePrompt } from '../../../src/lib/generation/promptOptimize';
import {
  authenticateRequest,
  creditsHeader,
  aiGuardResponse,
  internalErrorResponse,
  json,
} from '../../lib/http';

/** Optimize an AI image or SVG prompt and charge the shared credit balance. Author: Mike */
export default defineEventHandler(async (event) => {
  const auth = await authenticateRequest(event.req);
  if (auth.response) {
    return auth.response;
  }

  const body = await event.req.json().catch(() => null);
  const parsed = parseAiPromptOptimizeBody(body);
  if (!parsed.ok) {
    return json({ code: parsed.code, message: parsed.message }, parsed.status);
  }

  try {
    const { balance, value } = await withCredits({
      safetyPrompt: parsed.value.prompt,
      type: 'prompt_optimize',
      userId: auth.user.id,
      run: () => optimizePrompt(parsed.value),
    });
    return json({ prompt: value }, 200, creditsHeader(balance));
  } catch (error) {
    const guarded = aiGuardResponse(error);
    if (guarded) {
      return guarded;
    }
    if (isGenerationError(error)) {
      return json({ code: error.code, message: error.message }, error.status);
    }
    return internalErrorResponse(
      'api/assets/optimize-prompt',
      error,
      { code: 'PROMPT_OPTIMIZE_FAILED', message: 'Prompt optimization failed.' },
      { userId: auth.user.id },
    );
  }
});
