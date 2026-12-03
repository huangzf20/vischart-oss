import { defineEventHandler } from 'nitro/h3';
import { withCredits } from '../../../api/_lib/credits';
import { parseAiTextRewriteBody } from '../../../src/lib/aiTextRewrite';
import { isGenerationError } from '../../../src/lib/generation/errors';
import { rewriteCanvasText } from '../../../src/lib/generation/textRewrite';
import {
  authenticateRequest,
  creditsHeader,
  aiGuardResponse,
  internalErrorResponse,
  json,
} from '../../lib/http';

/**
 * Design/rewrite selected canvas text via AI Gateway.
 * Author: Mike
 */
export default defineEventHandler(async (event) => {
  const auth = await authenticateRequest(event.req);
  if (auth.response) {
    return auth.response;
  }

  const body = await event.req.json().catch(() => null);
  const parsed = parseAiTextRewriteBody(body);
  if (!parsed.ok) {
    return json(
      { code: parsed.code, message: parsed.message },
      parsed.status,
    );
  }

  try {
    const { balance, value } = await withCredits({
      run: () => rewriteCanvasText(parsed.value),
      safetyPrompt: `${parsed.value.prompt}\n\n${parsed.value.content}`,
      type: 'text_rewrite',
      userId: auth.user.id,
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
      'api/text/rewrite',
      error,
      { code: 'REWRITE_FAILED', message: 'Text rewrite failed.' },
      { userId: auth.user.id },
    );
  }
});
