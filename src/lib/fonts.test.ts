import { describe, expect, it } from 'vitest';
import {
  buildCanvasContextFont,
  canvasFontFace,
  collectCanvasFontRequests,
  normalizeCanvasFontFamily,
  resolveCanvasTextFontWeight,
} from './fonts';
import { clampFontWeightToMeta } from './googleFonts';
import type { CanvasElement, ShapeElement, TextElement } from './canvasModel';
import { createDefaultShapeElement, createDefaultShapeText } from './canvasModel';

function textElement(overrides: Partial<TextElement> = {}): TextElement {
  return {
    id: 't1',
    type: 'text',
    name: 'Text',
    x: 0,
    y: 0,
    width: 400,
    height: 80,
    rotation: 0,
    content: 'Hello',
    color: '#000',
    fontSize: 36,
    fontWeight: 800,
    align: 'left',
    fontFamily: '"Fredoka", "Segoe UI", Arial, sans-serif',
    ...overrides,
  };
}

describe('normalizeCanvasFontFamily', () => {
  it('keeps a Google font stack instead of matching its fallbacks', () => {
    const value = '"Fredoka", "Segoe UI", Arial, sans-serif';
    expect(normalizeCanvasFontFamily(value)).toBe(value);
    expect(canvasFontFace(value)).toBe('Fredoka');
  });

  it('maps a bare system family name to its full option value', () => {
    expect(normalizeCanvasFontFamily('Arial')).toBe('Arial, Helvetica, sans-serif');
    expect(canvasFontFace('Arial')).toBe('Arial');
  });

  it('builds a Google font stack from a bare family name', () => {
    expect(canvasFontFace('Fredoka')).toBe('Fredoka');
  });
});

describe('clampFontWeightToMeta', () => {
  it('clamps weight 800 to 700 for Fredoka variable axis', () => {
    expect(
      clampFontWeightToMeta(800, {
        weights: [300, 400, 500, 600, 700],
        wghtAxis: { min: 300, max: 700 },
      }),
    ).toBe(700);
  });

  it('snaps to nearest discrete weight when no axis is available', () => {
    expect(clampFontWeightToMeta(800, { weights: [400, 700] })).toBe(700);
  });
});

describe('buildCanvasContextFont', () => {
  it('keeps system font weight unchanged', () => {
    const element = textElement({
      fontWeight: 800,
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif',
    });
    expect(resolveCanvasTextFontWeight(element)).toBe(800);
    expect(buildCanvasContextFont(element)).toContain('800 36px');
  });
});

describe('collectCanvasFontRequests', () => {
  it('includes text held inside shapes so exports preload the same fonts', () => {
    const shape: ShapeElement = {
      ...createDefaultShapeElement('shape-1', 'rect'),
      text: {
        ...createDefaultShapeText(),
        fontFamily: '"Fredoka", "Segoe UI", Arial, sans-serif',
      },
    };

    const requests = collectCanvasFontRequests([textElement(), shape]);
    expect(requests).toHaveLength(2);
    expect(canvasFontFace(requests[1]?.fontFamily)).toBe('Fredoka');
  });

  it('skips shapes without text', () => {
    expect(collectCanvasFontRequests([createDefaultShapeElement('s', 'rect')])).toEqual([]);
  });
});

describe('collectCanvasFontRequests for charts', () => {
  const chart = {
    id: 'c1',
    type: 'chart',
    name: 'Chart',
    chartType: 'bar',
    title: 'Revenue',
    seriesLabel: 'Value',
    palette: ['#4285f4'],
    data: { xAxis: ['Jan'], series: [{ name: 'Revenue', data: [1] }] },
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    rotation: 0,
    chartSettings: {
      titleStyle: { fontFamily: 'Playfair Display', fontSize: 22, fontWeight: 700 },
      valueLabelStyle: { fontFamily: 'Inter', fontSize: 11 },
      legendStyle: { fontSize: 12 },
    },
  } as unknown as CanvasElement;

  it('gathers chart title and label families so exports embed them', () => {
    expect(collectCanvasFontRequests([chart])).toEqual([
      { fontFamily: 'Playfair Display', fontSize: 22, fontWeight: 700 },
      { fontFamily: 'Inter', fontSize: 11, fontWeight: 400 },
    ]);
  });

  it('skips chart styles that never set a family', () => {
    const plain = { ...chart, chartSettings: { legendStyle: { fontSize: 12 } } } as CanvasElement;
    expect(collectCanvasFontRequests([plain])).toEqual([]);
  });
});
