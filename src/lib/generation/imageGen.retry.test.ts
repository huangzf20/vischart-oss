import { beforeEach, describe, expect, it, vi } from 'vitest';

const generateImage = vi.fn();
const hasGatewayCredentials = vi.fn();

vi.mock('ai', () => ({
  generateImage: (...args: unknown[]) => generateImage(...args),
  generateText: vi.fn(),
}));

vi.mock('./gateway', () => ({
  formatGatewayError: (error: unknown) =>
    error instanceof Error ? error.message : String(error),
  hasGatewayCredentials: () => hasGatewayCredentials(),
  logAiCallInput: vi.fn(),
  logAiCallOutput: vi.fn(),
}));

describe('generateImageAsset retries', () => {
  beforeEach(() => {
    vi.resetModules();
    generateImage.mockReset();
    hasGatewayCredentials.mockReset();
    hasGatewayCredentials.mockReturnValue(true);
  });

  /**
   * Default maxRetries is 2. A failed first attempt then aborts during
   * backoff as `Delay was aborted`, hiding the real error and billing twice.
   */
  it('does not retry a failed raster generation', async () => {
    generateImage.mockResolvedValue({
      images: [{ base64: Buffer.from('image').toString('base64'), mediaType: 'image/png' }],
    });

    const { generateImageAsset } = await import('./imageGen');
    await generateImageAsset({
      aspectRatio: '1:1',
      model: 'openai/gpt-image-2',
      projectType: 'poster',
      prompt: 'Ocean vortex',
    });

    expect(generateImage).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'openai/gpt-image-2', maxRetries: 0 }),
    );
  });
});
