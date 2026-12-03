import { describe, expect, it } from 'vitest';
import {
  AI_PROMPT_OPTIMIZE_MAX_CHARS,
  AI_PROMPT_OPTIMIZE_MAX_TOKENS,
  AI_PROMPT_OPTIMIZE_MIN_CHARS,
  AI_PROMPT_OPTIMIZE_MODEL,
  buildAiPromptOptimizeSystemPrompt,
  normalizeAiPromptOptimizeResult,
  parseAiPromptOptimizeBody,
} from './aiPromptOptimize';

describe('aiPromptOptimize constants', () => {
  it('uses the requested model and limits', () => {
    expect(AI_PROMPT_OPTIMIZE_MODEL).toBe('openai/gpt-5.6-terra');
    expect(AI_PROMPT_OPTIMIZE_MIN_CHARS).toBe(3);
    expect(AI_PROMPT_OPTIMIZE_MAX_CHARS).toBe(3000);
    expect(AI_PROMPT_OPTIMIZE_MAX_TOKENS).toBe(2000);
  });
});

describe('parseAiPromptOptimizeBody', () => {
  it.each(['image', 'svg'] as const)('accepts and trims a valid %s prompt', (kind) => {
    expect(parseAiPromptOptimizeBody({ kind, prompt: '  draw a fox  ' })).toEqual({
      ok: true,
      value: { kind, prompt: 'draw a fox' },
    });
  });

  it.each([
    [{ kind: 'image', prompt: 'ab' }, 'PROMPT_TOO_SHORT'],
    [{ kind: 'image', prompt: 'x'.repeat(3001) }, 'PROMPT_TOO_LONG'],
    [{ kind: 'video', prompt: 'draw a fox' }, 'INVALID_KIND'],
  ])('rejects invalid input', (body, code) => {
    expect(parseAiPromptOptimizeBody(body)).toMatchObject({ ok: false, code, status: 400 });
  });
});

describe('buildAiPromptOptimizeSystemPrompt', () => {
  it('gives image-specific aesthetic guidance', () => {
    const prompt = buildAiPromptOptimizeSystemPrompt('image');
    expect(prompt).toContain('prompt expert');
    expect(prompt).toContain('composition');
    expect(prompt).toContain('lighting');
    expect(prompt).toContain('3000 characters');
  });

  it('gives SVG illustration-specific guidance', () => {
    const prompt = buildAiPromptOptimizeSystemPrompt('svg');
    expect(prompt).toContain('prompt expert');
    expect(prompt).toContain('vector');
    expect(prompt).toContain('SVG');
    expect(prompt).toContain('3000 characters');
  });
});

describe('normalizeAiPromptOptimizeResult', () => {
  it('trims non-empty output', () => {
    expect(normalizeAiPromptOptimizeResult('  polished prompt  ')).toBe('polished prompt');
  });

  it('caps output at 3000 characters', () => {
    expect(normalizeAiPromptOptimizeResult('x'.repeat(3500))).toHaveLength(3000);
  });

  it('rejects empty output', () => {
    expect(() => normalizeAiPromptOptimizeResult('   ')).toThrow('empty');
  });
});
