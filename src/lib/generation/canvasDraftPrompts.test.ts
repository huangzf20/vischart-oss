import { describe, expect, it } from 'vitest';
import {
  buildCanvasDraftReferencePrompt,
  buildCanvasDraftSystemPrompt,
  buildCanvasDraftUserPrompt,
} from './canvasDraftPrompts';
import type { CreationPagePlan, GenerateInput } from './types';

const page: CreationPagePlan = {
  page: 1,
  data: [{ name: 'NPS', value: 72 }],
  prompt: 'Clean corporate poster',
  description: 'Customer loyalty rose to 72.',
  headline: 'Loyalty at 72',
};

const input: GenerateInput = {
  aspectRatio: '4:5',
  files: [],
  languageId: 'en',
  languageLabel: 'English',
  pageCount: 1,
  prompt: 'Show NPS improvement',
  artboard: { width: 794, height: 1123 },
};

describe('canvasDraftPrompts', () => {
  it('attaches the field reference the JSON Schema cannot express', () => {
    const reference = buildCanvasDraftReferencePrompt();
    expect(reference).toContain('CANVAS FIELD REFERENCE');
    expect(reference).toContain('CreationPlan');
    expect(reference).toContain('ChartData');
    expect(reference).toContain('asset:<id>');
    expect(reference).toContain('colorMap');
    expect(reference).toContain('edgeTargets');
    expect(reference).toContain('queryFallbacks');
    expect(reference).toContain('kebab-case');
    expect(reference).toContain('trending-up');
    expect(reference).toContain('boxStyle.shadow');
    expect(reference).not.toContain('LayoutTemplate');
    expect(reference).not.toContain('bindings.text');
    expect(reference.length).toBeLessThan(12_000);
  });

  it('system prompt maps blueprint fractions onto canvas pixels', () => {
    const system = buildCanvasDraftSystemPrompt();
    expect(system).toMatch(/SAME aspect ratio/);
    expect(system).toMatch(/fraction/i);
  });

  it('system prompt prioritizes plan numbers over blueprint OCR', () => {
    const system = buildCanvasDraftSystemPrompt();
    expect(system).toMatch(/ONLY source of truth/i);
    expect(system).toMatch(/never invent factual numbers/i);
    expect(system).toMatch(/no data/i);
    expect(system).toContain('asset:<id>');
  });

  it('user prompt pins exact artboard pixels and page data', () => {
    const prompt = buildCanvasDraftUserPrompt({
      artboard: { width: 794, height: 1123 },
      input,
      page,
    });
    expect(prompt).toContain('794');
    expect(prompt).toContain('1123');
    expect(prompt).toContain('Loyalty at 72');
    expect(prompt).toContain('NPS');
    expect(prompt).toContain('queryFallbacks');
  });
});
