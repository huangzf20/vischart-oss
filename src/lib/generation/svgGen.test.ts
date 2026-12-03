import { beforeEach, describe, expect, it, vi } from 'vitest';

const generateImage = vi.fn();
const hasGatewayCredentials = vi.fn();
const logAiCallInput = vi.fn();
const logAiCallOutput = vi.fn();

vi.mock('ai', () => ({
  generateImage: (...args: unknown[]) => generateImage(...args),
  generateText: vi.fn(),
}));

vi.mock('./gateway', () => ({
  hasGatewayCredentials: () => hasGatewayCredentials(),
  logAiCallInput: (...args: unknown[]) => logAiCallInput(...args),
  logAiCallOutput: (...args: unknown[]) => logAiCallOutput(...args),
  formatGatewayError: (error: unknown) =>
    error instanceof Error ? error.message : String(error),
}));

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><path d="M0 0h1v1H0z"/></svg>';

function svgImage(mediaType = 'image/svg+xml') {
  return { base64: Buffer.from(SVG, 'utf8').toString('base64'), mediaType };
}

const ARROW_INPUT = {
  prompt: 'A confident star',
  model: 'quiverai/arrow-1.1' as const,
  assetType: 'icon' as const,
  style: 'geometric' as const,
  aspectRatio: '1:1',
};

describe('generateSvgAsset', () => {
  beforeEach(() => {
    vi.resetModules();
    generateImage.mockReset();
    hasGatewayCredentials.mockReset();
    logAiCallInput.mockReset();
    logAiCallOutput.mockReset();
    hasGatewayCredentials.mockReturnValue(true);
  });

  it('calls Arrow through generateImage with no aspect ratio and no retries', async () => {
    generateImage.mockResolvedValue({ images: [svgImage()] });

    const { generateSvgAsset } = await import('./svgGen');
    const result = await generateSvgAsset(ARROW_INPUT);

    const call = generateImage.mock.calls[0]?.[0];
    expect(call).toEqual(
      expect.objectContaining({ model: 'quiverai/arrow-1.1', maxRetries: 0 }),
    );
    expect(call).not.toHaveProperty('aspectRatio');
    expect(call).not.toHaveProperty('providerOptions');
    expect(result.mediaType).toBe('image/svg+xml');
    expect(result.bytes.toString('utf8')).toContain('<svg');
  });

  it('calls Recraft with the vector style and its aspect ratio', async () => {
    generateImage.mockResolvedValue({ images: [svgImage('image/png')] });

    const { generateSvgAsset } = await import('./svgGen');
    await generateSvgAsset({
      ...ARROW_INPUT,
      model: 'recraft/recraft-v4.1-pro',
      assetType: 'illustration',
      aspectRatio: '16:9',
    });

    expect(generateImage).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'recraft/recraft-v4.1-pro',
        aspectRatio: '16:9',
        maxRetries: 0,
        providerOptions: { recraft: { style: 'vector_illustration' } },
      }),
    );
  });

  it('keeps the model output byte-for-byte without sanitizing it', async () => {
    const raw = '<svg xmlns="http://www.w3.org/2000/svg"><style>a{}</style></svg>';
    generateImage.mockResolvedValue({
      images: [{ base64: Buffer.from(raw, 'utf8').toString('base64'), mediaType: 'image/svg+xml' }],
    });

    const { generateSvgAsset } = await import('./svgGen');
    const result = await generateSvgAsset(ARROW_INPUT);

    expect(result.bytes.toString('utf8')).toBe(raw);
  });

  it('fails without retrying when the gateway call throws', async () => {
    generateImage.mockRejectedValue(new Error('gateway exploded'));

    const { generateSvgAsset } = await import('./svgGen');
    await expect(generateSvgAsset(ARROW_INPUT)).rejects.toMatchObject({
      code: 'LLM_FAILED',
      status: 502,
    });
    expect(generateImage).toHaveBeenCalledTimes(1);
  });

  it('fails when the model returns a raster image instead of SVG', async () => {
    generateImage.mockResolvedValue({
      images: [{ base64: Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString('base64'), mediaType: 'image/png' }],
    });

    const { generateSvgAsset } = await import('./svgGen');
    await expect(generateSvgAsset(ARROW_INPUT)).rejects.toMatchObject({
      code: 'IMAGE_FAILED',
      status: 502,
    });
    expect(generateImage).toHaveBeenCalledTimes(1);
  });

  it('throws before calling the model when Gateway credentials are missing', async () => {
    hasGatewayCredentials.mockReturnValue(false);

    const { generateSvgAsset } = await import('./svgGen');
    await expect(generateSvgAsset(ARROW_INPUT)).rejects.toMatchObject({
      code: 'LLM_FAILED',
      status: 503,
    });
    expect(generateImage).not.toHaveBeenCalled();
  });
});
