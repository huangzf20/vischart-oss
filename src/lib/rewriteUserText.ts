import { authHeaders } from './apiAuth';
import { applyCreditsHeader } from './creditsStore';
import {
  AI_TEXT_REWRITE_MAX_CHARS,
  type AiTextCurrentStyle,
  type AiTextRewriteResult,
} from './aiTextRewrite';

export { AI_TEXT_REWRITE_MAX_CHARS };

export type RewriteUserTextInput = {
  content: string;
  currentStyle?: AiTextCurrentStyle;
  prompt: string;
};

/**
 * Design/rewrite selected canvas text via the server text pipeline.
 * Author: Mike
 */
export async function rewriteUserText(
  input: RewriteUserTextInput,
): Promise<AiTextRewriteResult> {
  const prompt = input.prompt.trim();
  const content = input.content.trim();

  if (!prompt) {
    throw new Error('Prompt is required.');
  }

  if (prompt.length > AI_TEXT_REWRITE_MAX_CHARS) {
    throw new Error(`Prompt must be ${AI_TEXT_REWRITE_MAX_CHARS} characters or fewer.`);
  }

  if (content.length > AI_TEXT_REWRITE_MAX_CHARS) {
    throw new Error(`Content must be ${AI_TEXT_REWRITE_MAX_CHARS} characters or fewer.`);
  }

  const response = await fetch('/api/text/rewrite', {
    method: 'POST',
    headers: await authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      prompt,
      content,
      ...(input.currentStyle ? { currentStyle: input.currentStyle } : {}),
    }),
  });

  applyCreditsHeader(response);
  const payload = (await response.json()) as AiTextRewriteResult & { message?: string };

  if (!response.ok) {
    throw new Error(payload.message ?? 'Text rewrite failed.');
  }

  if (
    typeof payload.content !== 'string' ||
    typeof payload.color !== 'string' ||
    typeof payload.fontFamily !== 'string' ||
    typeof payload.fontSize !== 'number' ||
    typeof payload.fontWeight !== 'number'
  ) {
    throw new Error('Text rewrite response was incomplete.');
  }

  return {
    content: payload.content,
    color: payload.color,
    fontFamily: payload.fontFamily,
    fontSize: payload.fontSize,
    fontWeight: payload.fontWeight,
    ...(typeof payload.curveAmount === 'number' ? { curveAmount: payload.curveAmount } : {}),
  };
}
