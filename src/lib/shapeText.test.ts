import { describe, expect, it } from 'vitest';
import {
  createDefaultShapeElement,
  createDefaultShapeText,
  shapeSupportsRichContent,
  type ShapeElement,
} from './canvasModel';
import {
  measureShapeTextHeight,
  shapeTextAsTextElement,
  shapeTextContentBox,
  shapeTextVerticalOffset,
} from './shapeText';

function shapeWithText(
  shapeKind: ShapeElement['shapeKind'],
  text?: Partial<ReturnType<typeof createDefaultShapeText>>,
): ShapeElement {
  return {
    ...createDefaultShapeElement('shape-1', shapeKind, {
      x: 100,
      y: 50,
      width: 200,
      height: 100,
    }),
    strokeWidth: 0,
    text: { ...createDefaultShapeText(), ...text },
  };
}

describe('shapeSupportsRichContent', () => {
  it('covers the launch whitelist', () => {
    for (const kind of [
      'arch',
      'arrowDouble',
      'blockArrow',
      'bookmark',
      'burst8',
      'burst12',
      'chevron',
      'circle',
      'cloud',
      'cross',
      'diamond',
      'heart',
      'hexagon',
      'parallelogram',
      'pentagon',
      'quarterCircle',
      'rect',
      'rectBottom',
      'rectTop',
      'rightTriangle',
      'scallop',
      'semicircle',
      'speechOval',
      'speechRect',
      'star',
      'star4',
      'trapezoid',
      'triangle',
      'triangleDown',
    ] as const) {
      expect(shapeSupportsRichContent(kind)).toBe(true);
    }
  });

  it('excludes line-likes and shapes without a usable interior', () => {
    for (const kind of ['arc', 'arrow', 'curve', 'line', 'ring'] as const) {
      expect(shapeSupportsRichContent(kind)).toBe(false);
    }
  });
});

describe('shapeTextContentBox', () => {
  it('pads the full frame for rectangles', () => {
    expect(shapeTextContentBox(shapeWithText('rect'))).toEqual({
      x: 10,
      y: 10,
      width: 180,
      height: 80,
    });
    expect(shapeTextContentBox(shapeWithText('rectTop'))).toEqual({
      x: 10,
      y: 10,
      width: 180,
      height: 80,
    });
    expect(shapeTextContentBox(shapeWithText('rectBottom'))).toEqual({
      x: 10,
      y: 10,
      width: 180,
      height: 80,
    });
  });

  it('keeps the speech bubble tail clear', () => {
    const box = shapeTextContentBox(shapeWithText('speechRect'));
    expect(box.y + box.height).toBeLessThan(100);
  });

  it('biases triangles toward their wide half', () => {
    const up = shapeTextContentBox(shapeWithText('triangle'));
    const down = shapeTextContentBox(shapeWithText('triangleDown'));
    expect(up.y).toBeGreaterThan(down.y);
    expect(up.width).toBeLessThan(200);
  });

  it('follows the drawn diameter for circles instead of the frame', () => {
    const box = shapeTextContentBox(shapeWithText('circle'));
    expect(box.width).toBe(box.height);
    expect(box.width).toBeCloseTo(100 * 0.68, 5);
    expect(box.x + box.width / 2).toBe(100);
    expect(box.y + box.height / 2).toBe(50);
  });

  it('keeps text inside the solid arms of a cross and a double arrow', () => {
    const cross = shapeTextContentBox(shapeWithText('cross'));
    expect(cross.y).toBeGreaterThanOrEqual(100 / 3);
    expect(cross.y + cross.height).toBeLessThanOrEqual((100 * 2) / 3);

    const arrow = shapeTextContentBox(shapeWithText('arrowDouble'));
    expect(arrow.x).toBeGreaterThanOrEqual(200 * 0.24);
    expect(arrow.x + arrow.width).toBeLessThanOrEqual(200 * 0.76);
    expect(arrow.y).toBeGreaterThanOrEqual(100 * 0.3);
    expect(arrow.y + arrow.height).toBeLessThanOrEqual(100 * 0.7);
  });

  it('keeps semicircle text toward the flat diameter', () => {
    const box = shapeTextContentBox(shapeWithText('semicircle'));
    expect(box.x).toBeGreaterThanOrEqual(200 * 0.12);
    expect(box.x + box.width).toBeLessThanOrEqual(200 * 0.88);
    expect(box.y).toBeGreaterThanOrEqual(100 * 0.34);
    expect(box.y + box.height).toBeLessThanOrEqual(100);
  });

  it('keeps text inside the shaft of a block arrow', () => {
    const box = shapeTextContentBox(shapeWithText('blockArrow'));
    expect(box.x + box.width).toBeLessThan(200 * 0.64);
    expect(box.y).toBeGreaterThanOrEqual(100 * 0.28);
    expect(box.y + box.height).toBeLessThanOrEqual(100 * 0.72);
  });

  it('grows the padding with the border width', () => {
    const thick = shapeTextContentBox({ ...shapeWithText('rect'), strokeWidth: 8 });
    expect(thick.x).toBe(14);
  });
});

describe('shapeTextAsTextElement', () => {
  it('maps typography onto an absolutely positioned text element', () => {
    const synthetic = shapeTextAsTextElement(
      shapeWithText('rect', { align: 'right', content: 'Hello', fontSize: 30 }),
    );

    expect(synthetic).toMatchObject({
      align: 'right',
      content: 'Hello',
      fontSize: 30,
      rotation: 0,
      type: 'text',
      width: 180,
      x: 110,
      y: 60,
    });
  });

  it('returns null when there is no usable content', () => {
    expect(shapeTextAsTextElement(createDefaultShapeElement('s', 'rect'))).toBeNull();
    expect(shapeTextAsTextElement(shapeWithText('rect', { content: '   ' }))).toBeNull();
  });
});

describe('shapeTextVerticalOffset', () => {
  it('places text by vertical alignment', () => {
    expect(shapeTextVerticalOffset('top', 100, 40)).toBe(0);
    expect(shapeTextVerticalOffset('middle', 100, 40)).toBe(30);
    expect(shapeTextVerticalOffset('bottom', 100, 40)).toBe(60);
  });

  it('never pushes overflowing text upward', () => {
    expect(shapeTextVerticalOffset('middle', 40, 100)).toBe(0);
  });
});

describe('measureShapeTextHeight', () => {
  it('multiplies wrapped lines by the resolved line height', () => {
    const synthetic = shapeTextAsTextElement(
      shapeWithText('rect', { content: 'aaa bbb', fontSize: 20, lineHeight: 2 }),
    );
    // 90px per word forces one word per 180px-wide line.
    const height = measureShapeTextHeight(synthetic!, (value) => value.length * 30);
    expect(height).toBe(80);
  });
});
