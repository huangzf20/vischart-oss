import { beforeEach, describe, expect, it, vi } from 'vitest';

const generateImage = vi.fn();
const generateText = vi.fn();
const hasGatewayCredentials = vi.fn();

vi.mock('ai', () => ({
  generateImage: (...args: unknown[]) => generateImage(...args),
  generateText: (...args: unknown[]) => generateText(...args),
}));

vi.mock('./gateway', () => ({
  formatGatewayError: (error: unknown) =>
    error instanceof Error ? error.message : String(error),
  hasGatewayCredentials: () => hasGatewayCredentials(),
  logAiCallInput: vi.fn(),
  logAiCallOutput: vi.fn(),
}));

describe('generateImageAsset with Gemini', () => {
  beforeEach(() => {
    generateImage.mockReset();
    generateText.mockReset();
    hasGatewayCredentials.mockReset();
    hasGatewayCredentials.mockReturnValue(true);
  });

  it('lets AI Gateway select Gemini image output without Google provider options', async () => {
    generateText.mockResolvedValue({
      files: [
        {
          base64: Buffer.from('image').toString('base64'),
          mediaType: 'image/png',
        },
      ],
    });

    const { generateImageAsset } = await import('./imageGen');
    await generateImageAsset({
      aspectRatio: '2:1',
      model: 'google/gemini-3.1-flash-image',
      projectType: 'poster',
      prompt: 'A looping arrow',
      quality: '2k',
    });

    expect(generateText).toHaveBeenCalledWith(
      expect.not.objectContaining({
        providerOptions: expect.anything(),
      }),
    );
    expect(generateImage).not.toHaveBeenCalled();
  });
});
