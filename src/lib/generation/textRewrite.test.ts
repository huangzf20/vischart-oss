import { beforeEach, describe, expect, it, vi } from 'vitest';

const generateObject = vi.fn();
const hasGatewayCredentials = vi.fn();
const logAiCallInput = vi.fn();
const logAiCallOutput = vi.fn();
const formatGatewayError = vi.fn((error: unknown) =>
  error instanceof Error ? error.message : String(error),
);
const getGoogleFontResolver = vi.fn();

vi.mock('ai', () => ({
  generateObject: (...args: unknown[]) => generateObject(...args),
}));

vi.mock('./gateway', () => ({
  formatGatewayError: (error: unknown) => formatGatewayError(error),
  hasGatewayCredentials: () => hasGatewayCredentials(),
  logAiCallInput: (...args: unknown[]) => logAiCallInput(...args),
  logAiCallOutput: (...args: unknown[]) => logAiCallOutput(...args),
  OPENAI_OBJECT_PROVIDER_OPTIONS: { openai: { strictJsonSchema: false } },
  repairModelJson: async () => null,
}));

vi.mock('../googleFontsCatalog', () => ({
  getGoogleFontResolver: () => getGoogleFontResolver(),
}));

describe('rewriteCanvasText', () => {
  beforeEach(() => {
    vi.resetModules();
    generateObject.mockReset();
    hasGatewayCredentials.mockReset();
    logAiCallInput.mockReset();
    logAiCallOutput.mockReset();
    getGoogleFontResolver.mockReset();
    hasGatewayCredentials.mockReturnValue(true);
    getGoogleFontResolver.mockReturnValue((family: string) =>
      family === 'Pacifico'
        ? { family: 'Pacifico', category: 'Handwriting', weights: [400] }
        : family === 'Inter'
          ? { family: 'Inter', category: 'Sans Serif', weights: [400, 600, 700] }
          : null,
    );
    delete process.env.GENERATION_MODEL;
  });

  it('calls generateObject and returns a normalized artistic text patch', async () => {
    generateObject.mockResolvedValue({
      object: {
        content: '  Friendlier hello  ',
        color: '#ef4444',
        fontFamily: 'Pacifico',
        fontSize: 56,
        fontWeight: 400,
        curveAmount: 25,
      },
    });

    const { rewriteCanvasText } = await import('./textRewrite');
    const {
      AI_TEXT_REWRITE_MAX_TOKENS,
      AI_TEXT_REWRITE_MODEL,
      AiTextRewriteResultSchema,
    } = await import('../aiTextRewrite');

    const result = await rewriteCanvasText({
      prompt: 'Make it warmer and friendlier',
      content: 'Hello',
      currentStyle: {
        color: '#111827',
        fontFamily: 'Inter',
        fontSize: 32,
        fontWeight: 600,
        curveAmount: 0,
      },
    });

    expect(generateObject).toHaveBeenCalledWith(
      expect.objectContaining({
        model: AI_TEXT_REWRITE_MODEL,
        schema: AiTextRewriteResultSchema,
        maxOutputTokens: AI_TEXT_REWRITE_MAX_TOKENS,
        temperature: 0.5,
      }),
    );
    expect(result).toEqual({
      content: 'Friendlier hello',
      color: '#ef4444',
      fontFamily: '"Pacifico", cursive',
      fontSize: 56,
      fontWeight: 400,
      curveAmount: 25,
    });
  });

  it('throws when gateway credentials are missing', async () => {
    hasGatewayCredentials.mockReturnValue(false);

    const { rewriteCanvasText } = await import('./textRewrite');
    await expect(
      rewriteCanvasText({ prompt: 'rewrite', content: 'Hi' }),
    ).rejects.toMatchObject({
      code: 'LLM_FAILED',
      status: 503,
    });
    expect(generateObject).not.toHaveBeenCalled();
  });
});
