import { describe, expect, it } from 'vitest';
import { CreationPlanSchema } from './creationPlanSchema';
import { normalizeCreationPlan } from './creationPlan';
import { buildBlueprintImagePrompt } from './blueprintGen';
import { buildCreationPlanSystemPrompt } from './prompts';
import { buildCanvasDraftSystemPrompt, buildCanvasDraftUserPrompt } from './canvasDraftPrompts';
import { fallbackLayoutArchetype, LAYOUT_ARCHETYPES } from './layoutArchetypes';
import type { CreationPlan, GenerateInput } from './types';

const input: GenerateInput = {
  aspectRatio: '16:9',
  files: [],
  languageId: 'en',
  languageLabel: 'English',
  pageCount: 3,
  prompt: 'Quarterly review',
};

const basePage = { data: [{ name: 'NPS', value: 72 }], prompt: 'theme', description: 'story' };

describe('layout archetypes', () => {
  it('plan schema keeps known layouts and drops unknown ones instead of failing', () => {
    const parsed = CreationPlanSchema.parse({
      projectName: 'x',
      projectType: 'presentation',
      pages: [
        { ...basePage, page: 1, layout: 'split' },
        { ...basePage, page: 2, layout: 'sidebar-thing' },
      ],
    });
    expect(parsed.pages[0].layout).toBe('split');
    expect(parsed.pages[1].layout).toBeUndefined();
  });

  it('normalize fills missing layouts and padded pages get their own layout', () => {
    const plan: CreationPlan = {
      projectName: 'x',
      projectType: 'presentation',
      pages: [{ ...basePage, page: 1, layout: 'big-number' }],
    };
    const normalized = normalizeCreationPlan(plan, input);
    expect(normalized.pages.map((page) => page.layout)).toEqual([
      'big-number',
      fallbackLayoutArchetype(1),
      fallbackLayoutArchetype(2),
    ]);
  });

  it('fallback rotation varies consecutive pages', () => {
    for (let index = 0; index < 10; index += 1) {
      expect(fallbackLayoutArchetype(index)).not.toBe(fallbackLayoutArchetype(index + 1));
    }
  });

  it('planner prompt lists every archetype and asks for variety', () => {
    const system = buildCreationPlanSystemPrompt();
    for (const id of LAYOUT_ARCHETYPES) {
      expect(system).toContain(id);
    }
    expect(system).toMatch(/consecutive pages the same layout/);
  });

  it('blueprint prompt carries the composition brief and bans the default template', () => {
    const prompt = buildBlueprintImagePrompt(
      { ...basePage, page: 1, layout: 'hero-image' },
      input,
      { width: 1920, height: 1080 },
    );
    expect(prompt).toContain('Composition\nA subject-matter photo or illustration fills the ENTIRE frame');
    expect(prompt).toContain('generic infographic template');
  });

  it('reconstruction prompts preserve composition instead of stacking', () => {
    const system = buildCanvasDraftSystemPrompt();
    expect(system).toMatch(/Preserve the blueprint COMPOSITION/);
    expect(system).toContain('background.image');
    const user = buildCanvasDraftUserPrompt({
      artboard: { width: 1920, height: 1080 },
      input,
      page: { ...basePage, page: 1, layout: 'split' },
    });
    expect(user).toContain('"layout": "split"');
  });
});
