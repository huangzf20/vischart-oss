import { describe, expect, it } from 'vitest';
import { buildBrandPromptContext, buildBrandPromptText } from './brandPrompt';
import type { GenerateInput } from './types';

function input(): GenerateInput {
  return {
    aspectRatio: '1:1',
    files: [],
    languageId: 'en',
    languageLabel: 'English',
    pageCount: 1,
    prompt: 'Quarterly report',
    brand: {
      name: 'Acme',
      guidelines: {
        industry: 'Finance',
        audience: 'Investors',
        values: [{ name: 'Clarity' }],
        style: 'Calm and precise',
      },
      defaultFontFamily: 'Inter',
      brandColors: ['#112233'],
      chartExtensionColors: ['#445566'],
      chartFonts: {},
      textColor: null,
      shapeColor: null,
      mapAreaColor: null,
      mapBorderColor: null,
      fonts: [],
    },
  };
}

describe('brand prompt context', () => {
  it('serializes brand guidance as labelled data', () => {
    expect(buildBrandPromptContext(input())).toEqual({
      name: 'Acme',
      industry: 'Finance',
      targetAudience: 'Investors',
      values: ['Clarity'],
      style: 'Calm and precise',
      additionalNotes: null,
      defaultFontFamily: 'Inter',
      brandColors: ['#112233'],
      chartExtendedColors: ['#445566'],
      textColor: null,
      shapeColor: null,
      chartFonts: {},
    });
  });

  it('returns no context when a preset relies on styleId only', () => {
    expect(buildBrandPromptContext({ ...input(), brand: undefined, styleId: 'business' })).toBeNull();
  });

  it('does not instruct generation code to post-process output', () => {
    const text = buildBrandPromptText(input());
    expect(text).toContain('Brand guidance');
    expect(text).toContain('Acme');
    expect(text).not.toMatch(/post-process|force replace|overwrite generated/i);
  });
});
