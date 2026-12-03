import { authHeaders } from './apiAuth';
import { applyCreditsHeader } from './creditsStore';
import {
  AI_CHART_ASSISTANT_MAX_PROMPT_CHARS,
  type AiChartAssistantChartState,
  type AiChartAssistantResult,
} from './aiChartAssistant';

export { AI_CHART_ASSISTANT_MAX_PROMPT_CHARS };

export type RunChartAssistantInput = {
  chart: AiChartAssistantChartState;
  prompt: string;
};

/**
 * Edit the selected canvas chart via the server text pipeline: `chart` (current
 * data/settings) is sent as system-prompt context, `prompt` as the user instruction.
 * Author: Mike
 */
export async function runChartAssistant(
  input: RunChartAssistantInput,
): Promise<AiChartAssistantResult> {
  const prompt = input.prompt.trim();

  if (!prompt) {
    throw new Error('Prompt is required.');
  }

  if (prompt.length > AI_CHART_ASSISTANT_MAX_PROMPT_CHARS) {
    throw new Error(`Prompt must be ${AI_CHART_ASSISTANT_MAX_PROMPT_CHARS} characters or fewer.`);
  }

  const response = await fetch('/api/chart/assistant', {
    method: 'POST',
    headers: await authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ prompt, chart: input.chart }),
  });

  applyCreditsHeader(response);
  const payload = (await response.json()) as AiChartAssistantResult & { message?: string };

  if (!response.ok) {
    throw new Error(payload.message ?? 'Chart edit failed.');
  }

  if (
    typeof payload.chartType !== 'string' ||
    typeof payload.title !== 'string' ||
    typeof payload.seriesLabel !== 'string' ||
    !Array.isArray(payload.palette) ||
    !payload.data ||
    !Array.isArray(payload.data.xAxis) ||
    !Array.isArray(payload.data.series)
  ) {
    throw new Error('Chart edit response was incomplete.');
  }

  return payload;
}
