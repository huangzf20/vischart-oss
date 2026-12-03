import { describe, expect, it } from 'vitest';
import {
  AI_IMAGE_ASPECT_RATIOS,
  AI_IMAGE_FILE_FORMATS,
  AI_IMAGE_EDIT_ACTIONS,
  AI_IMAGE_EDIT_MAX_PROMPT_CHARS,
  AI_IMAGE_EDIT_MODEL,
  AI_IMAGE_EXPAND_MODEL,
  AI_IMAGE_MAX_PROMPT_CHARS,
  AI_IMAGE_MAX_REFERENCE_IMAGES,
  AI_IMAGE_MODELS,
  AI_IMAGE_STYLES,
  aiImageBrandColorsFragment,
  aiImageEditActionLabel,
  aiImagePromptLengthError,
  appendAiImageBrandColors,
  buildAiImageEditPrompt,
  buildAiImagePrompt,
  coerceAiImageFileFormat,
  editActionAcceptsSvgSource,
  editActionSupportsPrompt,
  editActionSupportsQuality,
  editActionSupportsRatio,
  isAiImageAspectRatio,
  isAiImageEditAction,
  isAiImageModel,
  isAiImageQuality,
  isRecraftUtilityAction,
  isSvgAiImageSource,
  maxReferenceImagesForModel,
  providerOptionsForFileFormat,
  coerceQualityForModel,
  qualitiesForModel,
  resolveAiImageEditModel,
  resolveAiImageModelForQuality,
} from './aiImageOptions';

describe('AI image prompt length', () => {
  it('caps the user prompt at 3000 characters', () => {
    expect(AI_IMAGE_MAX_PROMPT_CHARS).toBe(3000);
    expect(AI_IMAGE_EDIT_MAX_PROMPT_CHARS).toBe(2000);
  });

  it('accepts prompts at the limit and rejects anything longer', () => {
    expect(aiImagePromptLengthError('a'.repeat(AI_IMAGE_MAX_PROMPT_CHARS))).toBeNull();
    expect(aiImagePromptLengthError('a'.repeat(AI_IMAGE_MAX_PROMPT_CHARS + 1))).toBe(
      `Prompt must be ${AI_IMAGE_MAX_PROMPT_CHARS} characters or fewer.`,
    );
  });
});

describe('buildAiImagePrompt', () => {
  it('trims the prompt and leaves auto style untouched', () => {
    expect(buildAiImagePrompt('  a cat  ', 'auto')).toBe('a cat');
  });

  it('appends the style fragment for non-auto styles', () => {
    expect(buildAiImagePrompt('a cat', 'watercolor')).toBe(
      'a cat. Style: soft watercolor painting style.',
    );
  });

  it('ignores unknown style values', () => {
    expect(buildAiImagePrompt('a cat', 'not-a-style')).toBe('a cat');
  });
});

describe('aiImageBrandColorsFragment', () => {
  it('returns empty when there are no colors', () => {
    expect(aiImageBrandColorsFragment(undefined)).toBe('');
    expect(aiImageBrandColorsFragment([])).toBe('');
    expect(aiImageBrandColorsFragment(['  ', ''])).toBe('');
  });

  it('joins trimmed colors as a theme-colors clause', () => {
    expect(aiImageBrandColorsFragment([' #111111 ', '#F5A623'])).toBe(
      'Theme colors: #111111, #F5A623',
    );
  });
});

describe('appendAiImageBrandColors', () => {
  it('leaves the prompt alone when colors are empty', () => {
    expect(appendAiImageBrandColors('  a cat  ', [])).toBe('a cat');
  });

  it('appends theme colors after the user prompt', () => {
    expect(appendAiImageBrandColors('a cat', ['#111111', '#F5A623'])).toBe(
      'a cat. Theme colors: #111111, #F5A623.',
    );
  });
});

describe('buildAiImageEditPrompt', () => {
  it('builds an enhance prompt without a user note', () => {
    const prompt = buildAiImageEditPrompt({ action: 'enhance' });
    expect(prompt).toContain('sharper, clearer and higher resolution');
    expect(prompt).not.toContain('Additional instructions');
  });

  it('appends the user note when provided', () => {
    const prompt = buildAiImageEditPrompt({ action: 'enhance', prompt: 'keep the logo intact' });
    expect(prompt).toContain('Additional instructions: keep the logo intact');
  });

  it('folds the target ratio into expand prompts', () => {
    expect(buildAiImageEditPrompt({ action: 'expand', aspectRatio: '16:9' })).toContain(
      '16:9 aspect ratio',
    );
  });

  it('does not fold aspect ratio into enhance prompts', () => {
    expect(buildAiImageEditPrompt({ action: 'enhance', aspectRatio: '3:2' })).not.toContain(
      'aspect ratio',
    );
  });

  it('folds the style fragment into restyle prompts', () => {
    expect(buildAiImageEditPrompt({ action: 'restyle', style: 'anime' })).toContain(
      'anime art style',
    );
  });

  it('falls back to a generic restyle prompt for auto style', () => {
    expect(buildAiImageEditPrompt({ action: 'restyle', style: 'auto' })).toContain(
      'fresh, cohesive artistic style',
    );
  });

});

describe('option guards', () => {
  it('recognizes the supported models', () => {
    expect(AI_IMAGE_MODELS.map((model) => model.value)).toEqual([
      'google/gemini-3.1-flash-image',
      'openai/gpt-image-2',
      'recraft/recraft-v4.1-pro',
    ]);
    expect(isAiImageModel('openai/gpt-image-2')).toBe(true);
    expect(isAiImageModel('openai/dall-e-3')).toBe(false);
  });

  it('describes Recraft as print-ready with transparent PNG', () => {
    const recraft = AI_IMAGE_MODELS.find((model) =>
      model.value.includes('recraft'),
    );
    expect(recraft?.description).toBe('Print-ready quality; transparent PNG');
  });

  it('hides 4K quality for Recraft and clamps 4K down to 2K', () => {
    expect(qualitiesForModel('recraft/recraft-v4.1-pro').map((q) => q.value)).toEqual([
      '1k',
      '2k',
    ]);
    expect(qualitiesForModel('openai/gpt-image-2').map((q) => q.value)).toEqual([
      '1k',
      '2k',
      '4k',
    ]);
    expect(coerceQualityForModel('recraft/recraft-v4.1-pro', '4k')).toBe('2k');
    expect(coerceQualityForModel('openai/gpt-image-2', '4k')).toBe('4k');
  });

  it('maps Recraft quality tiers to standard vs Pro gateway models', () => {
    expect(resolveAiImageModelForQuality('recraft/recraft-v4.1-pro', '1k')).toBe(
      'recraft/recraft-v4.1',
    );
    expect(resolveAiImageModelForQuality('recraft/recraft-v4.1-pro', '2k')).toBe(
      'recraft/recraft-v4.1-pro',
    );
    expect(resolveAiImageModelForQuality('recraft/recraft-v4.1-pro', '4k')).toBe(
      'recraft/recraft-v4.1-pro',
    );
    expect(resolveAiImageModelForQuality('recraft/recraft-v4.1', '1k')).toBe(
      'recraft/recraft-v4.1',
    );
    expect(resolveAiImageModelForQuality('recraft/recraft-v4.1', '2k')).toBe(
      'recraft/recraft-v4.1-pro',
    );
    expect(resolveAiImageModelForQuality('openai/gpt-image-2', '1k')).toBe(
      'openai/gpt-image-2',
    );
    // Omit quality → Pro (matches the listed UI model).
    expect(resolveAiImageModelForQuality('recraft/recraft-v4.1-pro', undefined)).toBe(
      'recraft/recraft-v4.1-pro',
    );
  });

  it('keeps edit models pointed at the documented defaults', () => {
    expect(AI_IMAGE_EDIT_MODEL).toBe('openai/gpt-image-2');
    expect(AI_IMAGE_EXPAND_MODEL).toBe('google/gemini-3.1-flash-image');
  });

  it('routes expand edits to Gemini so ultrawide ratios like 21:9 are real', () => {
    expect(resolveAiImageEditModel('expand')).toBe(AI_IMAGE_EXPAND_MODEL);
    expect(resolveAiImageEditModel('enhance')).toBe(AI_IMAGE_EDIT_MODEL);
    expect(resolveAiImageEditModel('restyle')).toBe(AI_IMAGE_EDIT_MODEL);
    expect(resolveAiImageEditModel(null)).toBe(AI_IMAGE_EDIT_MODEL);
  });

  it('starts the style list with auto', () => {
    expect(AI_IMAGE_STYLES[0].value).toBe('auto');
    expect(AI_IMAGE_STYLES[0].promptFragment).toBe('');
  });

  it('disallows reference images for recraft (Gateway text-to-image only)', () => {
    expect(maxReferenceImagesForModel('recraft/recraft-v4.1')).toBe(0);
    expect(maxReferenceImagesForModel('openai/gpt-image-2')).toBe(AI_IMAGE_MAX_REFERENCE_IMAGES);
    expect(maxReferenceImagesForModel('google/gemini-3.1-flash-image')).toBe(
      AI_IMAGE_MAX_REFERENCE_IMAGES,
    );
  });

  it('offers raster formats only — generated SVG lives in the SVG tab', () => {
    expect(AI_IMAGE_FILE_FORMATS).toEqual(['jpeg', 'png', 'webp']);
    expect(coerceAiImageFileFormat('svg')).toBe('jpeg');
    expect(coerceAiImageFileFormat(undefined)).toBe('jpeg');
    expect(coerceAiImageFileFormat('webp')).toBe('webp');
  });

  it('asks each provider for the raster format it was given', () => {
    expect(providerOptionsForFileFormat('recraft/recraft-v4.1', 'png')).toEqual({
      recraft: { responseFormat: 'png' },
    });
    expect(providerOptionsForFileFormat('openai/gpt-image-2', 'webp')).toEqual({
      openai: { outputFormat: 'webp' },
    });
  });

  it('exposes six short-labelled edit actions in a 2x3 grid order', () => {
    expect(AI_IMAGE_EDIT_ACTIONS.map(({ label, value }) => ({ label, value }))).toEqual([
      { label: 'Enhance', value: 'enhance' },
      { label: 'Expand', value: 'expand' },
      { label: 'Restyle', value: 'restyle' },
      { label: 'Remove BG', value: 'remove_bg' },
      { label: 'To SVG', value: 'vectorize' },
      { label: 'Upscale', value: 'upscale' },
    ]);
  });

  it('flags the Recraft native utility actions', () => {
    expect(isRecraftUtilityAction('remove_bg')).toBe(true);
    expect(isRecraftUtilityAction('vectorize')).toBe(true);
    expect(isRecraftUtilityAction('upscale')).toBe(true);
    expect(isRecraftUtilityAction('enhance')).toBe(false);
    expect(isRecraftUtilityAction('expand')).toBe(false);
    expect(isRecraftUtilityAction('restyle')).toBe(false);
    expect(isRecraftUtilityAction(null)).toBe(false);
  });

  it('labels edit actions with the short UI wording', () => {
    expect(aiImageEditActionLabel('remove_bg')).toBe('Remove BG');
    expect(aiImageEditActionLabel('vectorize')).toBe('To SVG');
    expect(aiImageEditActionLabel('upscale')).toBe('Upscale');
    expect(aiImageEditActionLabel(null)).toBeUndefined();
  });

  it('detects SVG sources so raster-only actions can be disabled', () => {
    expect(isSvgAiImageSource({ dataUrl: 'data:image/svg+xml;base64,PHN2Zz4=' })).toBe(true);
    expect(isSvgAiImageSource({ url: 'https://cdn.example/a.svg?token=1' })).toBe(true);
    expect(isSvgAiImageSource({ mediaType: 'image/svg+xml' })).toBe(true);
    expect(isSvgAiImageSource({ mediaType: 'image/png', url: 'https://cdn.example/a.png' })).toBe(
      false,
    );
    expect(isSvgAiImageSource({})).toBe(false);
  });

  it('hides the prompt for the Recraft utility actions only', () => {
    expect(editActionSupportsPrompt(null)).toBe(true);
    expect(editActionSupportsPrompt('enhance')).toBe(true);
    expect(editActionSupportsPrompt('restyle')).toBe(true);
    expect(editActionSupportsPrompt('remove_bg')).toBe(false);
    expect(editActionSupportsPrompt('vectorize')).toBe(false);
    expect(editActionSupportsPrompt('upscale')).toBe(false);
  });

  it('only lets remove background take an SVG source', () => {
    expect(editActionAcceptsSvgSource('remove_bg')).toBe(true);
    expect(editActionAcceptsSvgSource('enhance')).toBe(true);
    expect(editActionAcceptsSvgSource('vectorize')).toBe(false);
    expect(editActionAcceptsSvgSource('upscale')).toBe(false);
  });

  it('keeps ratio and quality pickers away from the Recraft utility actions', () => {
    expect(editActionSupportsRatio('upscale')).toBe(false);
    expect(editActionSupportsQuality('upscale')).toBe(false);
    expect(editActionSupportsRatio('remove_bg')).toBe(false);
    expect(editActionSupportsQuality('vectorize')).toBe(false);
  });

  it('lets expand pick a target ratio and enhance pick quality', () => {
    expect(editActionSupportsRatio('expand')).toBe(true);
    expect(editActionSupportsRatio('enhance')).toBe(false);
    expect(editActionSupportsRatio('restyle')).toBe(false);
    expect(editActionSupportsQuality('enhance')).toBe(true);
    expect(editActionSupportsQuality('expand')).toBe(false);
    expect(editActionSupportsQuality(null)).toBe(false);
  });

  it('validates aspect ratios, qualities and edit actions', () => {
    expect(AI_IMAGE_ASPECT_RATIOS).toContain('16:9');
    expect(AI_IMAGE_ASPECT_RATIOS).toContain('2:1');
    expect(isAiImageAspectRatio('16:9')).toBe(true);
    expect(isAiImageAspectRatio('2:1')).toBe(true);
    expect(isAiImageAspectRatio('5:3')).toBe(false);
    expect(isAiImageQuality('2k')).toBe(true);
    expect(isAiImageQuality('8k')).toBe(false);
    expect(isAiImageEditAction('vectorize')).toBe(true);
    expect(isAiImageEditAction('remove_bg')).toBe(true);
    expect(isAiImageEditAction('upscale')).toBe(true);
    expect(isAiImageEditAction('delete')).toBe(false);
  });
});
