import { defineEventHandler } from 'nitro/h3';
import { withCredits } from '../../../api/_lib/credits';
import { parseAiChartAssistantBody } from '../../../src/lib/aiChartAssistant';
import { isGenerationError } from '../../../src/lib/generation/errors';
import { generateChartAssistantPatch } from '../../../src/lib/generation/chartAssistant';
import {
  authenticateRequest,
  creditsHeader,
  aiGuardResponse,
  internalErrorResponse,
  json,
} from '../../lib/http';

/**
 * Edit the selected canvas chart via AI Gateway.
 * Author: Mike
 */
export default defineEventHandler(async (event) => {
  const auth = await authenticateRequest(event.req);
  if (auth.response) {
    return auth.response;
  }

  const body = await event.req.json().catch(() => null);
  const parsed = parseAiChartAssistantBody(body);
  if (!parsed.ok) {
    return json(
      { code: parsed.code, message: parsed.message },
      parsed.status,
    );
  }

  try {
    const { balance, value } = await withCredits({
      run: () => generateChartAssistantPatch(parsed.value),
      safetyPrompt: parsed.value.prompt,
      type: 'chart_assistant',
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
      'api/chart/assistant',
      error,
      { code: 'CHART_ASSISTANT_FAILED', message: 'Chart edit failed.' },
      { userId: auth.user.id },
    );
  }
});
