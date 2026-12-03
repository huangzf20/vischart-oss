import { describe, expect, it } from 'vitest';
import {
  AI_SVG_MAX_PROMPT_CHARS,
  AI_SVG_MODELS,
  DEFAULT_AI_SVG_MODEL,
  aspectRatiosForSvgModel,
  buildAiSvgPrompt,
  parseAiSvgGenerationBody,
  providerOptionsForSvgModel,
  svgAspectRatioParam,
} from './aiSvgOptions';

describe('AI SVG models', () => {
  it('caps the user prompt at 3000 characters', () => {
    expect(AI_SVG_MAX_PROMPT_CHARS).toBe(3000);
  });

  it('offers the two dedicated SVG models with Arrow as the default', () => {
    expect(AI_SVG_MODELS.map((option) => option.value)).toEqual([
      'quiverai/arrow-1.1',
      'recraft/recraft-v4.1-pro',
    ]);
    expect(DEFAULT_AI_SVG_MODEL).toBe('quiverai/arrow-1.1');
  });

  it('requests Recraft vector output through the vector_illustration style', () => {
    expect(providerOptionsForSvgModel('recraft/recraft-v4.1-pro')).toEqual({
      recraft: { style: 'vector_illustration' },
    });
    expect(providerOptionsForSvgModel('recraft/recraft-v4.1')).toEqual({
      recraft: { style: 'vector_illustration' },
    });
    expect(providerOptionsForSvgModel('quiverai/arrow-1.1')).toBeUndefined();
  });

  it('passes an aspect ratio only to the model that accepts one', () => {
    expect(svgAspectRatioParam('recraft/recraft-v4.1-pro', '16:9')).toBe('16:9');
    expect(svgAspectRatioParam('recraft/recraft-v4.1', '1:1')).toBe('1:1');
    expect(svgAspectRatioParam('quiverai/arrow-1.1', '16:9')).toBeUndefined();
  });

  it('drops ratios Recraft does not support and keeps the full list for Arrow', () => {
    expect(aspectRatiosForSvgModel('recraft/recraft-v4.1-pro')).not.toContain('21:9');
    expect(aspectRatiosForSvgModel('recraft/recraft-v4.1')).not.toContain('21:9');
    expect(aspectRatiosForSvgModel('recraft/recraft-v4.1-pro')).toContain('16:9');
    expect(aspectRatiosForSvgModel('quiverai/arrow-1.1')).toContain('21:9');
  });
});

describe('parseAiSvgGenerationBody', () => {
  it('normalizes icon input to a square, defaults the model, and accepts brand colors', () => {
    expect(
      parseAiSvgGenerationBody({
        prompt: '  Friendly cloud icon  ',
        assetType: 'icon',
        style: 'outline',
        aspectRatio: '16:9',
        brandColors: ['#abc', '#112233'],
      }),
    ).toEqual({
      ok: true,
      value: {
        prompt: 'Friendly cloud icon',
        model: 'quiverai/arrow-1.1',
        assetType: 'icon',
        style: 'outline',
        aspectRatio: '1:1',
        brandColors: ['#AABBCC', '#112233'],
      },
    });
  });

  it('accepts an illustration ratio and defaults optional controls', () => {
    expect(
      parseAiSvgGenerationBody({
        prompt: 'Editorial forest',
        model: 'recraft/recraft-v4.1-pro',
        assetType: 'illustration',
        aspectRatio: '16:9',
      }),
    ).toEqual({
      ok: true,
      value: {
        prompt: 'Editorial forest',
        model: 'recraft/recraft-v4.1-pro',
        assetType: 'illustration',
        style: 'auto',
        aspectRatio: '16:9',
      },
    });
  });

  it.each([
    [{ prompt: '' }, 'INVALID_PROMPT'],
    [{ prompt: 'xx' }, 'INVALID_PROMPT'],
    [{ prompt: 'xxx', model: 'anthropic/claude-opus-5' }, 'INVALID_INPUT'],
    [{ prompt: 'xxx', assetType: 'logo' }, 'INVALID_INPUT'],
    [{ prompt: 'xxx', assetType: 'illustration', aspectRatio: '7:5' }, 'INVALID_INPUT'],
    [
      {
        prompt: 'xxx',
        model: 'recraft/recraft-v4.1-pro',
        assetType: 'illustration',
        aspectRatio: '21:9',
      },
      'INVALID_INPUT',
    ],
    [{ prompt: 'xxx', brandColors: ['red'] }, 'INVALID_INPUT'],
    [{ prompt: 'xxx', brandColors: Array.from({ length: 4 }, () => '#000000') }, 'INVALID_INPUT'],
    [{ prompt: 'x'.repeat(AI_SVG_MAX_PROMPT_CHARS + 1) }, 'PROMPT_TOO_LONG'],
  ])('rejects invalid input %#', (body, code) => {
    expect(parseAiSvgGenerationBody(body)).toMatchObject({ ok: false, code });
  });
});

describe('buildAiSvgPrompt', () => {
  it('describes the asset, style, palette, and framing in one prompt', () => {
    const prompt = buildAiSvgPrompt({
      prompt: 'A compass & star',
      model: 'quiverai/arrow-1.1',
      assetType: 'icon',
      style: 'geometric',
      aspectRatio: '1:1',
      brandColors: ['#635BFF'],
    });

    expect(prompt).toContain('A compass & star');
    expect(prompt).toContain('icon');
    expect(prompt).toContain('geometric');
    expect(prompt).toContain('#635BFF');
    expect(prompt).toContain('1:1');
    expect(prompt).toContain('transparent background');
    expect(prompt.toLowerCase()).toContain('no text');
    expect(prompt).not.toContain('Detail:');
  });

  it('omits the palette clause when no brand colors are supplied', () => {
    const prompt = buildAiSvgPrompt({
      prompt: 'Editorial forest',
      model: 'recraft/recraft-v4.1-pro',
      assetType: 'illustration',
      style: 'auto',
      aspectRatio: '16:9',
    });

    expect(prompt).toContain('illustration');
    expect(prompt).toContain('16:9');
    expect(prompt).not.toContain('Palette');
  });
});
