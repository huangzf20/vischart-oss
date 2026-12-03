import { describe, expect, it } from 'vitest';
import { buildBackgroundImagePrompt, sanitizeBackgroundImagePrompt } from './backgroundPrompt';
import type { GenerateInput } from './types';

const input: GenerateInput = {
  prompt: 'Ocean biodiversity report',
  files: [],
  aspectRatio: '2:3',
  languageId: 'en',
  languageLabel: 'English',
  pageCount: 1,
  styleId: undefined,
};

describe('buildBackgroundImagePrompt', () => {
  it('forces full-bleed backdrop language and rejects icon framing', () => {
    const prompt = buildBackgroundImagePrompt('deep teal underwater light rays', input);
    expect(prompt).toMatch(/Full-bleed/i);
    expect(prompt).toMatch(/NOT an icon/i);
    expect(prompt).toMatch(/deep teal underwater light rays/);
    expect(prompt).toMatch(/Ocean biodiversity report/);
  });
});

describe('sanitizeBackgroundImagePrompt', () => {
  it('replaces asks to render UI into the image', () => {
    expect(sanitizeBackgroundImagePrompt('teal fog with big headlines')).toMatch(
      /atmospheric depth/,
    );
  });

  it('appends the no-text guard when missing', () => {
    expect(sanitizeBackgroundImagePrompt('teal fog')).toMatch(/do not render text/);
  });
});
