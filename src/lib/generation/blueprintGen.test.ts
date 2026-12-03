import { beforeEach, describe, expect, it, vi } from 'vitest';

const generateImageAsset = vi.fn();
const generationArtifactExists = vi.fn();
const uploadGenerationBytes = vi.fn();
const downloadGenerationBytes = vi.fn();

vi.mock('./imageGen', () => ({ generateImageAsset }));
vi.mock('./generationArtifacts', async () => {
  const actual = await vi.importActual<typeof import('./generationArtifacts')>(
    './generationArtifacts',
  );
  return {
    ...actual,
    generationArtifactExists,
    uploadGenerationBytes,
    downloadGenerationBytes,
  };
});

const { buildBlueprintImagePrompt, generatePageBlueprint } = await import('./blueprintGen');

describe('blueprintGen', () => {
  beforeEach(() => {
    generateImageAsset.mockReset();
    generationArtifactExists.mockReset();
    uploadGenerationBytes.mockReset();
    downloadGenerationBytes.mockReset();
  });

  it('builds a full-page design prompt with plan story and brand hooks', () => {
    const prompt = buildBlueprintImagePrompt(
      {
        page: 1,
        data: [{ name: 'NPS', value: 72 }],
        prompt: 'loyalty poster',
        description: 'NPS rose to 72',
        headline: 'Loyalty 72',
      },
      {
        aspectRatio: '4:5',
        files: [],
        languageId: 'en',
        languageLabel: 'English',
        pageCount: 1,
        prompt: 'Show NPS',
      },
      { width: 794, height: 1123 },
    );

    expect(prompt).toContain('794x1123');
    expect(prompt).toContain('Poster/Normal');
    expect(prompt).toContain('Canvas format\nPoster/Normal');
    expect(prompt).toContain('Page theme\nloyalty poster');
    expect(prompt).toContain('Headline direction\nLoyalty 72');
    expect(prompt).toContain('VISUAL BLUEPRINT');
    expect(prompt).toContain('Loyalty 72');
    expect(prompt).toContain('NPS');
  });

  it('names the canvas from the matching artboard preset and project group', () => {
    const prompt = buildBlueprintImagePrompt(
      { page: 1, data: [], prompt: 'theme' },
      {
        aspectRatio: '16:9',
        files: [],
        languageId: 'en',
        languageLabel: 'English',
        pageCount: 1,
        prompt: '',
      },
      { width: 1920, height: 1080 },
      'presentation',
    );

    expect(prompt).toContain('PPT/Widescreen (16:9)');
    expect(prompt).toContain('Canvas format\nPPT/Widescreen (16:9)');
  });

  it('prefers the project-type group when several presets share a size', () => {
    const prompt = buildBlueprintImagePrompt(
      { page: 1, data: [], prompt: 'theme' },
      {
        aspectRatio: '9:16',
        files: [],
        languageId: 'en',
        languageLabel: 'English',
        pageCount: 1,
        prompt: '',
      },
      { width: 1080, height: 1920 },
      'tiktok',
    );

    expect(prompt).toContain('TikTok Video');
    expect(prompt).not.toContain('Instagram Reel');
  });

  it('asks for a full-bleed design without locking style or materials', () => {
    const prompt = buildBlueprintImagePrompt(
      { page: 1, data: [], prompt: 'theme' },
      {
        aspectRatio: '4:5',
        files: [],
        languageId: 'en',
        languageLabel: 'English',
        pageCount: 1,
        prompt: '',
      },
      { width: 720, height: 900 },
    );

    expect(prompt).toContain('No meaningless decoration');
    expect(prompt).toContain('brand and canvas format');
    expect(prompt).not.toContain('MINIMAL');
    expect(prompt).not.toMatch(/2-4 colors, flat solid fills/);
    expect(prompt).toMatch(/no letterbox bars/);
    expect(prompt).toContain('4:5');
    expect(prompt).toContain('data poster / slide');
    expect(prompt).not.toContain('Canvas format');
  });

  it('adds brand guidelines as readable text when they exist', () => {
    const prompt = buildBlueprintImagePrompt(
      { page: 1, data: [], prompt: 'theme' },
      {
        aspectRatio: '4:5',
        brand: {
          name: 'Acme',
          guidelines: {
            notes: 'Use navy and gold only. No photography.',
          },
          defaultFontFamily: null,
          brandColors: [],
          chartExtensionColors: [],
          chartFonts: {},
          textColor: null,
          shapeColor: null,
          mapAreaColor: null,
          mapBorderColor: null,
          fonts: [],
        },
        files: [],
        languageId: 'en',
        languageLabel: 'English',
        pageCount: 1,
        prompt: '',
      },
      { width: 720, height: 900 },
    );

    expect(prompt).toContain('Brand guidelines\nUse navy and gold only. No photography.');
    expect(prompt).not.toContain('Brand guidelines:');
  });

  it('omits the guidelines line when the brand has none', () => {
    const prompt = buildBlueprintImagePrompt(
      { page: 1, data: [], prompt: 'theme' },
      {
        aspectRatio: '4:5',
        brand: {
          name: 'Acme',
          guidelines: {},
          defaultFontFamily: null,
          brandColors: ['#112233'],
          chartExtensionColors: [],
          chartFonts: {},
          textColor: null,
          shapeColor: null,
          mapAreaColor: null,
          mapBorderColor: null,
          fonts: [],
        },
        files: [],
        languageId: 'en',
        languageLabel: 'English',
        pageCount: 1,
        prompt: '',
      },
      { width: 720, height: 900 },
    );

    expect(prompt).not.toContain('Brand guidelines');
  });

  it('hard-fails when the image model returns nothing', async () => {
    generationArtifactExists.mockResolvedValue(false);
    generateImageAsset.mockResolvedValue(null);

    await expect(
      generatePageBlueprint({
        artboard: { width: 794, height: 1123 },
        input: {
          aspectRatio: '4:5',
          files: [],
          languageId: 'en',
          languageLabel: 'English',
          pageCount: 1,
          prompt: 'x',
        },
        jobId: 'job-1',
        page: { page: 1, data: [], prompt: 'theme' },
        projectType: 'poster',
        userId: 'user-1',
      }),
    ).rejects.toMatchObject({ code: 'IMAGE_FAILED' });
  });

  it('reuses an existing blueprint artifact without regenerating', async () => {
    generationArtifactExists.mockResolvedValue(true);
    downloadGenerationBytes.mockResolvedValue({
      bytes: Buffer.from('png'),
      contentType: 'image/png',
    });

    const result = await generatePageBlueprint({
      artboard: { width: 794, height: 1123 },
      input: {
        aspectRatio: '4:5',
        files: [],
        languageId: 'en',
        languageLabel: 'English',
        pageCount: 1,
        prompt: 'x',
      },
      jobId: 'job-1',
      page: { page: 2, data: [], prompt: 'theme' },
      projectType: 'poster',
      userId: 'user-1',
    });

    expect(result.path).toContain('page-2.png');
    expect(generateImageAsset).not.toHaveBeenCalled();
  });

  it('uploads a new blueprint when missing', async () => {
    generationArtifactExists.mockResolvedValue(false);
    generateImageAsset.mockResolvedValue({
      base64: Buffer.from('hello').toString('base64'),
      mediaType: 'image/png',
    });
    uploadGenerationBytes.mockResolvedValue(undefined);

    const result = await generatePageBlueprint({
      artboard: { width: 720, height: 900 },
      input: {
        aspectRatio: '4:5',
        files: [],
        languageId: 'en',
        languageLabel: 'English',
        pageCount: 1,
        prompt: 'x',
      },
      jobId: 'job-1',
      page: { page: 1, data: [], prompt: 'theme' },
      projectType: 'poster',
      userId: 'user-1',
    });

    expect(result.path).toContain('blueprints/page-1.png');
    expect(uploadGenerationBytes).toHaveBeenCalledOnce();
    expect(generateImageAsset).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'openai/gpt-image-2.5-flare',
        quality: '1k',
      }),
    );

    // Blueprint must share the artboard ratio, otherwise reconstructed frames drift.
    const size = generateImageAsset.mock.calls[0]?.[0]?.size as string;
    const [width, height] = size.split('x').map(Number);
    expect(width / height).toBe(720 / 900);
    expect(result.width).toBe(width);
    expect(result.height).toBe(height);
  });
});
