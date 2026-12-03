import { describe, expect, it } from 'vitest';
import {
  AI_TEXT_REWRITE_MAX_CHARS,
  AI_TEXT_REWRITE_MAX_TOKENS,
  AI_TEXT_REWRITE_MODEL,
  AiTextRewriteResultSchema,
  buildAiTextRewriteSystemPrompt,
  buildAiTextRewriteUserPrompt,
  normalizeAiTextRewriteResult,
  parseAiTextRewriteBody,
  type AiTextCurrentStyle,
} from './aiTextRewrite';

const fallbackStyle: AiTextCurrentStyle = {
  color: '#111827',
  fontFamily: 'Inter',
  fontSize: 32,
  fontWeight: 600,
  curveAmount: 0,
};

describe('aiTextRewrite constants', () => {
  it('caps prompt/content at 500 chars and allows enough tokens for structured output', () => {
    expect(AI_TEXT_REWRITE_MAX_CHARS).toBe(500);
    expect(AI_TEXT_REWRITE_MAX_TOKENS).toBe(1000);
    expect(AI_TEXT_REWRITE_MODEL).toBe('anthropic/claude-sonnet-5.5');
  });
});

describe('parseAiTextRewriteBody', () => {
  it('accepts trimmed prompt, content, and optional currentStyle', () => {
    expect(
      parseAiTextRewriteBody({
        prompt: '  make it shorter  ',
        content: '  Hello world  ',
        currentStyle: {
          color: '#ff0000',
          fontFamily: 'Pacifico',
          fontSize: 48,
          fontWeight: 400,
          curveAmount: 20,
        },
      }),
    ).toEqual({
      ok: true,
      value: {
        prompt: 'make it shorter',
        content: 'Hello world',
        currentStyle: {
          color: '#ff0000',
          fontFamily: 'Pacifico',
          fontSize: 48,
          fontWeight: 400,
          curveAmount: 20,
        },
      },
    });
  });

  it('rejects an empty prompt', () => {
    expect(parseAiTextRewriteBody({ prompt: '   ', content: 'Hi' })).toEqual({
      ok: false,
      code: 'INVALID_PROMPT',
      message: 'Prompt is required.',
      status: 400,
    });
  });

  it('rejects a prompt longer than 500 characters', () => {
    const prompt = 'a'.repeat(AI_TEXT_REWRITE_MAX_CHARS + 1);
    expect(parseAiTextRewriteBody({ prompt, content: 'Hi' })).toEqual({
      ok: false,
      code: 'PROMPT_TOO_LONG',
      message: `Prompt must be ${AI_TEXT_REWRITE_MAX_CHARS} characters or fewer.`,
      status: 400,
    });
  });

  it('rejects content longer than 500 characters', () => {
    const content = 'b'.repeat(AI_TEXT_REWRITE_MAX_CHARS + 1);
    expect(parseAiTextRewriteBody({ prompt: 'rewrite', content })).toEqual({
      ok: false,
      code: 'CONTENT_TOO_LONG',
      message: `Content must be ${AI_TEXT_REWRITE_MAX_CHARS} characters or fewer.`,
      status: 400,
    });
  });

  it('rejects non-string content', () => {
    expect(parseAiTextRewriteBody({ prompt: 'rewrite', content: 12 })).toEqual({
      ok: false,
      code: 'INVALID_CONTENT',
      message: 'Content must be a string.',
      status: 400,
    });
  });
});

describe('aiTextRewrite prompts', () => {
  it('puts artistic design rules in the system prompt and allows direct content requests', () => {
    const system = buildAiTextRewriteSystemPrompt();
    expect(system).toMatch(/Google Font/i);
    expect(system).toMatch(/color/i);
    expect(system).toMatch(/curveAmount/i);
    expect(system).toMatch(/fontSize/i);
    expect(system).toMatch(/fontWeight/i);
    expect(system).toMatch(/content/i);
    expect(system).toContain(String(AI_TEXT_REWRITE_MAX_CHARS));
    expect(system).toMatch(/user may (ask|request|provide)|directly|new (text|copy|content)/i);
  });

  it('includes instruction, current text, and current style in the user prompt', () => {
    const user = buildAiTextRewriteUserPrompt({
      prompt: 'Make it a vintage arched sign',
      content: 'Welcome aboard',
      currentStyle: fallbackStyle,
    });
    expect(user).toContain('Make it a vintage arched sign');
    expect(user).toContain('Welcome aboard');
    expect(user).toContain('#111827');
    expect(user).toContain('Inter');
  });
});

describe('AiTextRewriteResultSchema', () => {
  it('requires the full artistic text fields', () => {
    const parsed = AiTextRewriteResultSchema.parse({
      content: 'Hello',
      color: '#ef4444',
      fontFamily: 'Pacifico',
      fontSize: 56,
      fontWeight: 400,
      curveAmount: 35,
    });
    expect(parsed.fontFamily).toBe('Pacifico');
    expect(parsed.curveAmount).toBe(35);
  });
});

describe('normalizeAiTextRewriteResult', () => {
  it('builds a canvas font stack and snaps weight for a valid Google Font', () => {
    const result = normalizeAiTextRewriteResult(
      {
        content: '  SALE  ',
        color: '#ef4444',
        fontFamily: 'Pacifico',
        fontSize: 64,
        fontWeight: 450,
        curveAmount: 40,
      },
      {
        fallbackStyle,
        resolveGoogleFont: (family) =>
          family === 'Pacifico'
            ? { family: 'Pacifico', category: 'Handwriting', weights: [400] }
            : null,
      },
    );

    expect(result.content).toBe('SALE');
    expect(result.color).toBe('#ef4444');
    expect(result.fontFamily).toBe('"Pacifico", cursive');
    expect(result.fontSize).toBe(64);
    expect(result.fontWeight).toBe(400);
    expect(result.curveAmount).toBe(40);
  });

  it('falls back to the current font when the model invents an unknown family', () => {
    const result = normalizeAiTextRewriteResult(
      {
        content: 'Hello',
        color: '#111827',
        fontFamily: 'Totally Fake Font',
        fontSize: 32,
        fontWeight: 600,
        curveAmount: 0,
      },
      {
        fallbackStyle,
        resolveGoogleFont: () => null,
      },
    );

    expect(result.fontFamily).toBe('"Inter", "Segoe UI", Arial, sans-serif');
    expect(result.curveAmount).toBeUndefined();
  });

  it('clamps size/curve and normalizes hex color', () => {
    const result = normalizeAiTextRewriteResult(
      {
        content: 'Hi',
        color: '#abc',
        fontFamily: 'Inter',
        fontSize: 999,
        fontWeight: 900,
        curveAmount: -150,
      },
      {
        fallbackStyle,
        resolveGoogleFont: (family) =>
          family === 'Inter'
            ? { family: 'Inter', category: 'Sans Serif', weights: [400, 600, 900] }
            : null,
      },
    );

    expect(result.color).toBe('#aabbcc');
    expect(result.fontSize).toBe(200);
    expect(result.curveAmount).toBe(-100);
  });
});
