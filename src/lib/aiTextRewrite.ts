/**
 * Shared validation, prompts, and normalization for canvas artistic text AI.
 * Author: Mike
 */

import { z } from 'zod';
import {
  buildGoogleFontFamilyValue,
  clampFontWeightToMeta,
  extractFontFace,
  type GoogleFontCategory,
} from './googleFonts';

export const AI_TEXT_REWRITE_MAX_CHARS = 500;
export const AI_TEXT_REWRITE_MAX_TOKENS = 1000;
export const AI_TEXT_REWRITE_MODEL = 'anthropic/claude-sonnet-5.5';
export const AI_TEXT_REWRITE_MIN_FONT_SIZE = 8;
export const AI_TEXT_REWRITE_MAX_FONT_SIZE = 200;

export type AiTextCurrentStyle = {
  color: string;
  curveAmount: number;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
};

export type AiTextRewriteInput = {
  content: string;
  currentStyle?: AiTextCurrentStyle;
  prompt: string;
};

export type AiTextRewriteResult = {
  color: string;
  content: string;
  curveAmount?: number;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
};

export type ResolvedGoogleFont = {
  category: GoogleFontCategory;
  family: string;
  weights: number[];
  wghtAxis?: { min: number; max: number };
};

export type ParseAiTextRewriteBodyResult =
  | { ok: true; value: AiTextRewriteInput }
  | { ok: false; code: string; message: string; status: number };

export const AiTextRewriteResultSchema = z.object({
  content: z.string().min(1).max(AI_TEXT_REWRITE_MAX_CHARS),
  color: z.string().min(4).max(24),
  fontFamily: z.string().min(1).max(80),
  fontSize: z.number().int().min(AI_TEXT_REWRITE_MIN_FONT_SIZE).max(AI_TEXT_REWRITE_MAX_FONT_SIZE),
  fontWeight: z.number().int().min(100).max(900),
  curveAmount: z.number().int().min(-100).max(100),
});

export type AiTextRewriteModelOutput = z.infer<typeof AiTextRewriteResultSchema>;

function parseOptionalCurrentStyle(value: unknown): AiTextCurrentStyle | undefined {
  if (!value || typeof value !== 'object') {
    return undefined;
  }

  const record = value as Record<string, unknown>;
  const color = typeof record.color === 'string' ? record.color.trim() : '';
  const fontFamily =
    typeof record.fontFamily === 'string' ? record.fontFamily.trim() : '';
  const fontSize = Number(record.fontSize);
  const fontWeight = Number(record.fontWeight);
  const curveAmount = Number(record.curveAmount ?? 0);

  if (
    !color ||
    !fontFamily ||
    !Number.isFinite(fontSize) ||
    !Number.isFinite(fontWeight) ||
    !Number.isFinite(curveAmount)
  ) {
    return undefined;
  }

  return {
    color,
    fontFamily,
    fontSize: Math.round(fontSize),
    fontWeight: Math.round(fontWeight),
    curveAmount: Math.round(curveAmount),
  };
}

export function parseAiTextRewriteBody(body: unknown): ParseAiTextRewriteBodyResult {
  const record =
    body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  const promptRaw = typeof record?.prompt === 'string' ? record.prompt : '';
  const prompt = promptRaw.trim();

  if (!prompt) {
    return {
      ok: false,
      code: 'INVALID_PROMPT',
      message: 'Prompt is required.',
      status: 400,
    };
  }

  if (prompt.length > AI_TEXT_REWRITE_MAX_CHARS) {
    return {
      ok: false,
      code: 'PROMPT_TOO_LONG',
      message: `Prompt must be ${AI_TEXT_REWRITE_MAX_CHARS} characters or fewer.`,
      status: 400,
    };
  }

  if (typeof record?.content !== 'string') {
    return {
      ok: false,
      code: 'INVALID_CONTENT',
      message: 'Content must be a string.',
      status: 400,
    };
  }

  const content = record.content.trim();
  if (content.length > AI_TEXT_REWRITE_MAX_CHARS) {
    return {
      ok: false,
      code: 'CONTENT_TOO_LONG',
      message: `Content must be ${AI_TEXT_REWRITE_MAX_CHARS} characters or fewer.`,
      status: 400,
    };
  }

  const currentStyle = parseOptionalCurrentStyle(record.currentStyle);

  return {
    ok: true,
    value: {
      prompt,
      content,
      ...(currentStyle ? { currentStyle } : {}),
    },
  };
}

export function buildAiTextRewriteSystemPrompt(): string {
  return [
    'You are an artistic typography designer for poster and slide canvas text.',
    'Always return a complete JSON object with content, color, fontFamily, fontSize, fontWeight, and curveAmount.',
    'Design from the user prompt: rewrite or restyle the current text, and if the user directly asks for new copy/content, write that content.',
    `Keep content within ${AI_TEXT_REWRITE_MAX_CHARS} characters.`,
    'Preserve the original language unless the user asks to translate.',
    'fontFamily must be a real Google Fonts family name only (no CSS stacks, no system fonts). Prefer expressive Display or Handwriting faces for artistic looks, or clean Sans/Serif when the prompt asks for professional tone.',
    'color must be a hex color (#rgb or #rrggbb) that fits the requested mood.',
    `fontSize is an integer from ${AI_TEXT_REWRITE_MIN_FONT_SIZE} to ${AI_TEXT_REWRITE_MAX_FONT_SIZE}.`,
    'fontWeight is an integer from 100 to 900 that suits the chosen Google Font.',
    'curveAmount is an integer from -100 to 100 (0 = straight, positive arcs upward, negative arcs downward). Use non-zero curve only when it helps the artistic direction.',
    'Do not explain your choices; return only the structured object.',
  ].join(' ');
}

export function buildAiTextRewriteUserPrompt(input: AiTextRewriteInput): string {
  const lines = [
    'Instruction:',
    input.prompt,
    '',
    'Current text:',
    input.content || '(empty)',
  ];

  if (input.currentStyle) {
    lines.push(
      '',
      'Current style:',
      `color: ${input.currentStyle.color}`,
      `fontFamily: ${input.currentStyle.fontFamily}`,
      `fontSize: ${input.currentStyle.fontSize}`,
      `fontWeight: ${input.currentStyle.fontWeight}`,
      `curveAmount: ${input.currentStyle.curveAmount}`,
    );
  }

  return lines.join('\n');
}

function normalizeHexColor(value: string, fallback: string): string {
  const trimmed = value.trim();
  const short = /^#([0-9a-fA-F]{3})$/.exec(trimmed);
  if (short) {
    const [r, g, b] = short[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }

  const long = /^#([0-9a-fA-F]{6})$/.exec(trimmed);
  if (long) {
    return `#${long[1].toLowerCase()}`;
  }

  return fallback;
}

function clampInt(value: number, min: number, max: number): number {
  return Math.round(Math.min(max, Math.max(min, value)));
}

function fallbackFamilyName(style: AiTextCurrentStyle): string {
  return extractFontFace(style.fontFamily) ?? (style.fontFamily.trim() || 'Inter');
}

/**
 * Validate and adapt model output into a canvas text patch.
 */
export function normalizeAiTextRewriteResult(
  raw: AiTextRewriteModelOutput,
  options: {
    fallbackStyle: AiTextCurrentStyle;
    resolveGoogleFont: (family: string) => ResolvedGoogleFont | null;
  },
): AiTextRewriteResult {
  const content = raw.content.trim().slice(0, AI_TEXT_REWRITE_MAX_CHARS);
  const color = normalizeHexColor(raw.color, options.fallbackStyle.color);
  const fontSize = clampInt(
    raw.fontSize,
    AI_TEXT_REWRITE_MIN_FONT_SIZE,
    AI_TEXT_REWRITE_MAX_FONT_SIZE,
  );
  const curveRaw = clampInt(raw.curveAmount, -100, 100);
  const requestedFamily = raw.fontFamily.trim().replace(/^["']|["']$/g, '');
  const resolved =
    options.resolveGoogleFont(requestedFamily) ??
    options.resolveGoogleFont(fallbackFamilyName(options.fallbackStyle));

  const family = resolved?.family ?? 'Inter';
  const category = resolved?.category ?? 'Sans Serif';
  const fontWeight = resolved
    ? clampFontWeightToMeta(clampInt(raw.fontWeight, 100, 900), {
        weights: resolved.weights,
        wghtAxis: resolved.wghtAxis,
      })
    : clampInt(raw.fontWeight, 100, 900);

  return {
    content: content.length > 0 ? content : 'Text',
    color,
    fontFamily: buildGoogleFontFamilyValue(family, category),
    fontSize,
    fontWeight,
    ...(curveRaw === 0 ? {} : { curveAmount: curveRaw }),
  };
}
