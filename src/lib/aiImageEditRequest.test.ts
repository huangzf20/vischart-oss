import { describe, expect, it } from 'vitest';
import { buildAiImageEditGenerateInput } from './aiImageEditRequest';

describe('buildAiImageEditGenerateInput', () => {
  const reference = { url: 'https://example.com/source.png' };

  it('sends quality for enhance and omits pixel size', () => {
    expect(
      buildAiImageEditGenerateInput({
        action: 'enhance',
        prompt: 'keep the logo',
        style: 'anime',
        sizeValue: { kind: 'ratio', aspectRatio: '16:9' },
        quality: '4k',
        sourceSize: { width: 800, height: 600 },
        reference,
      }),
    ).toEqual({
      mode: 'edit',
      action: 'enhance',
      prompt: 'keep the logo',
      aspectRatio: '4:3',
      quality: '4k',
      referenceImages: [reference],
    });
  });

  it('sends selected ratio and style for expand / restyle', () => {
    expect(
      buildAiImageEditGenerateInput({
        action: 'expand',
        prompt: '',
        style: 'auto',
        sizeValue: { kind: 'ratio', aspectRatio: '9:16' },
        quality: '2k',
        sourceSize: { width: 800, height: 600 },
        reference,
      }),
    ).toMatchObject({
      mode: 'edit',
      action: 'expand',
      aspectRatio: '9:16',
    });

    expect(
      buildAiImageEditGenerateInput({
        action: 'restyle',
        prompt: 'warmer tones',
        style: 'watercolor',
        sizeValue: { kind: 'ratio', aspectRatio: '1:1' },
        quality: '2k',
        sourceSize: { width: 800, height: 600 },
        reference,
      }),
    ).toMatchObject({
      action: 'restyle',
      style: 'watercolor',
      prompt: 'warmer tones',
    });
  });

  it('allows freeform edit with only a prompt', () => {
    expect(
      buildAiImageEditGenerateInput({
        action: null,
        prompt: '  remove background  ',
        style: 'auto',
        sizeValue: { kind: 'ratio', aspectRatio: '1:1' },
        quality: '2k',
        sourceSize: null,
        reference,
      }),
    ).toEqual({
      mode: 'edit',
      prompt: 'remove background',
      aspectRatio: '1:1',
      referenceImages: [reference],
    });
  });
});
