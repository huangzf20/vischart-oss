import {
  parseAiPromptOptimizeBody,
  type AiPromptOptimizeInput,
} from './aiPromptOptimize';
import { authHeaders } from './apiAuth';
import { applyCreditsHeader } from './creditsStore';

/** Optimize an image/SVG prompt through the authenticated server endpoint. Author: Mike */
export async function optimizeUserPrompt(input: AiPromptOptimizeInput): Promise<string> {
  const parsed = parseAiPromptOptimizeBody(input);
  if (!parsed.ok) {
    throw new Error(parsed.message);
  }

  const response = await fetch('/api/assets/optimize-prompt', {
    method: 'POST',
    headers: await authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(parsed.value),
  });

  applyCreditsHeader(response);
  const payload = (await response.json()) as { message?: string; prompt?: unknown };
  if (!response.ok) {
    throw new Error(payload.message ?? 'Prompt optimization failed.');
  }
  if (typeof payload.prompt !== 'string' || !payload.prompt.trim()) {
    throw new Error('Prompt optimization response was incomplete.');
  }
  return payload.prompt;
}
