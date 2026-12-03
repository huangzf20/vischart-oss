import { beforeEach, describe, expect, it, vi } from 'vitest';

const generateText = vi.fn();
const hasGatewayCredentials = vi.fn();

vi.mock('ai', () => ({
  generateText: (...args: unknown[]) => generateText(...args),
}));

vi.mock('./gateway', () => ({
  formatGatewayError: (error: unknown) => (error instanceof Error ? error.message : String(error)),
  hasGatewayCredentials: () => hasGatewayCredentials(),
  logAiCallInput: vi.fn(),
  logAiCallOutput: vi.fn(),
}));

describe('optimizePrompt', () => {
  beforeEach(() => {
    vi.resetModules();
    generateText.mockReset();
    hasGatewayCredentials.mockReset();
    hasGatewayCredentials.mockReturnValue(true);
  });

  it.each(['image', 'svg'] as const)('optimizes a %s prompt with Terra', async (kind) => {
    generateText.mockResolvedValue({
      finishReason: 'stop',
      text: '  A polished visual prompt  ',
    });
    const { optimizePrompt } = await import('./promptOptimize');
    const {
      AI_PROMPT_OPTIMIZE_MAX_TOKENS,
      AI_PROMPT_OPTIMIZE_MODEL,
    } = await import('../aiPromptOptimize');

    await expect(optimizePrompt({ kind, prompt: 'draw a fox' })).resolves.toBe(
      'A polished visual prompt',
    );
    expect(generateText).toHaveBeenCalledWith(
      expect.objectContaining({
        model: AI_PROMPT_OPTIMIZE_MODEL,
        prompt: 'draw a fox',
        maxOutputTokens: AI_PROMPT_OPTIMIZE_MAX_TOKENS,
        maxRetries: 0,
        system: expect.stringContaining(kind === 'image' ? 'raster' : 'SVG'),
      }),
    );
  });

  it('accepts non-empty output when the token limit is reached', async () => {
    generateText.mockResolvedValue({
      finishReason: 'length',
      text: 'Usable capped prompt',
    });
    const { optimizePrompt } = await import('./promptOptimize');

    await expect(optimizePrompt({ kind: 'image', prompt: 'draw a fox' })).resolves.toBe(
      'Usable capped prompt',
    );
  });

  it('throws a generation error for empty output', async () => {
    generateText.mockResolvedValue({ finishReason: 'stop', text: '   ' });
    const { optimizePrompt } = await import('./promptOptimize');

    await expect(optimizePrompt({ kind: 'svg', prompt: 'draw a fox' })).rejects.toMatchObject({
      code: 'LLM_FAILED',
      status: 502,
    });
  });
});
