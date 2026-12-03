import { describe, expect, it } from 'vitest';
import {
  buildCanvasDraftSchema,
  completeCanvasDraftElement,
  draftAssetIdFromSrc,
  toDraftAssetSrc,
  type CanvasDraft,
} from './canvasDraftSchema';
import { createDefaultTextElement } from '../canvasModel';

const ARTBOARD = { width: 794, height: 1123 };

function validDraft(overrides: Partial<CanvasDraft> = {}): CanvasDraft {
  const headline = {
    ...createDefaultTextElement('title', {
      x: 80,
      y: 60,
      width: 600,
      height: 80,
      rotation: 0,
    }),
    role: 'headline' as const,
    content: 'Quarterly Review',
    fontSize: 48,
    fontWeight: 700,
  };

  const base: CanvasDraft = {
    background: { fill: { kind: 'color', value: '#FFFFFF' } },
    elements: [headline],
    assets: [],
  };

  return {
    ...base,
    ...overrides,
    background: overrides.background ?? base.background,
    elements: overrides.elements ?? base.elements,
    assets: overrides.assets ?? base.assets,
  };
}

describe('buildCanvasDraftSchema', () => {
  const schema = buildCanvasDraftSchema(ARTBOARD);

  it('accepts a minimal in-bounds draft', () => {
    expect(schema.safeParse(validDraft()).success).toBe(true);
  });

  it('rejects frames outside the artboard', () => {
    const result = schema.safeParse(
      validDraft({
        elements: [
          {
            ...createDefaultTextElement('title', {
              x: 200,
              y: 60,
              width: 700,
              height: 80,
              rotation: 0,
            }),
            content: 'Too wide',
            fontSize: 48,
            fontWeight: 700,
            color: '#111',
            align: 'left',
          },
        ],
      }),
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => /outside the 794x1123/.test(issue.message))).toBe(
        true,
      );
    }
  });

  it('requires asset:<id> for images and matching assets[]', () => {
    const orphan = schema.safeParse(
      validDraft({
        elements: [
          {
            id: 'hero',
            type: 'image',
            x: 40,
            y: 200,
            width: 400,
            height: 300,
            src: 'https://example.com/x.png',
            alt: 'hero',
            fit: 'cover',
          },
        ],
      }),
    );
    expect(orphan.success).toBe(false);

    const matched = schema.safeParse(
      validDraft({
        elements: [
          {
            id: 'hero',
            type: 'image',
            x: 40,
            y: 200,
            width: 400,
            height: 300,
            src: toDraftAssetSrc('hero-photo'),
            fit: 'cover',
          },
        ],
        assets: [
          {
            id: 'hero-photo',
            kind: 'photo',
            prompt: 'Modern office skyline at dusk, editorial photo',
            target: { kind: 'element', elementId: 'hero' },
          },
        ],
      }),
    );
    expect(matched.success).toBe(true);
  });

  it('requires icon query and rejects duplicate ids', () => {
    const noQuery = schema.safeParse(
      validDraft({
        elements: [
          {
            id: 'ico',
            type: 'image',
            x: 40,
            y: 40,
            width: 64,
            height: 64,
            src: toDraftAssetSrc('star'),
            fit: 'contain',
          },
        ],
        assets: [
          {
            id: 'star',
            kind: 'icon',
            prompt: 'simple star icon',
            target: { kind: 'element', elementId: 'ico' },
          },
        ],
      }),
    );
    expect(noQuery.success).toBe(false);

    const tooManyFallbacks = schema.safeParse(
      validDraft({
        elements: [
          {
            id: 'ico',
            type: 'image',
            x: 40,
            y: 40,
            width: 64,
            height: 64,
            src: toDraftAssetSrc('star'),
            fit: 'contain',
          },
        ],
        assets: [
          {
            id: 'star',
            kind: 'icon',
            query: 'star',
            queryFallbacks: Array.from({ length: 10 }, (_, index) => `star-${index}`),
            prompt: 'simple star icon',
            target: { kind: 'element', elementId: 'ico' },
          },
        ],
      }),
    );
    expect(tooManyFallbacks.success).toBe(false);

    const dup = schema.safeParse(
      validDraft({
        elements: [
          {
            ...createDefaultTextElement('title', {
              x: 80,
              y: 60,
              width: 600,
              height: 80,
              rotation: 0,
            }),
            content: 'A',
            fontSize: 40,
            fontWeight: 700,
            color: '#111',
            align: 'left',
          },
          {
            ...createDefaultTextElement('title', {
              x: 80,
              y: 160,
              width: 600,
              height: 80,
              rotation: 0,
            }),
            content: 'B',
            fontSize: 40,
            fontWeight: 700,
            color: '#111',
            align: 'left',
          },
        ],
      }),
    );
    expect(dup.success).toBe(false);
  });

  it('parses draft asset src helpers', () => {
    expect(toDraftAssetSrc('a1')).toBe('asset:a1');
    expect(draftAssetIdFromSrc('asset:a1')).toBe('a1');
    expect(draftAssetIdFromSrc('https://x')).toBeNull();
  });
});

describe('completeCanvasDraftElement shape stroke', () => {
  const frame = { id: 's1', type: 'shape' as const, x: 0, y: 0, width: 100, height: 100 };

  it('bakes strokeWidth 0 for filled shapes without a stroke color', () => {
    const element = completeCanvasDraftElement({ ...frame, shapeKind: 'rect', fill: '#fff' });
    expect(element.type === 'shape' && element.strokeWidth).toBe(0);
  });

  it('keeps a visible border when the draft names a stroke color', () => {
    const element = completeCanvasDraftElement({ ...frame, shapeKind: 'rect', stroke: '#000' });
    expect(element.type === 'shape' && element.strokeWidth).toBe(2);
  });

  it('keeps line-like shapes visible and respects explicit widths', () => {
    const line = completeCanvasDraftElement({ ...frame, shapeKind: 'line' });
    expect(line.type === 'shape' && line.strokeWidth).toBe(2);
    const explicit = completeCanvasDraftElement({ ...frame, shapeKind: 'rect', strokeWidth: 5 });
    expect(explicit.type === 'shape' && explicit.strokeWidth).toBe(5);
  });
});
