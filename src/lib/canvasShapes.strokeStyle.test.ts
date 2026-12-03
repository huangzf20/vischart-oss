import { describe, expect, it } from 'vitest';
import {
  resolveShapeStrokeStyle,
  shapeStrokeDashPattern,
  shapeStrokeDasharrayCss,
} from './canvasShapes';
import { createDefaultShapeElement } from './canvasModel';

describe('resolveShapeStrokeStyle', () => {
  it('defaults closed shapes to solid', () => {
    expect(resolveShapeStrokeStyle({ shapeKind: 'rect' })).toBe('solid');
  });

  it('treats legacy lineDashed without strokeStyle as dashed', () => {
    expect(resolveShapeStrokeStyle({ shapeKind: 'lineDashed' })).toBe('dashed');
  });

  it('lets explicit strokeStyle override shapeKind', () => {
    expect(
      resolveShapeStrokeStyle({ shapeKind: 'lineDashed', strokeStyle: 'solid' }),
    ).toBe('solid');
    expect(resolveShapeStrokeStyle({ shapeKind: 'rect', strokeStyle: 'dotted' })).toBe(
      'dotted',
    );
  });
});

describe('shapeStrokeDashPattern', () => {
  it('returns null for solid', () => {
    expect(shapeStrokeDashPattern('solid', 4)).toBeNull();
  });

  it('scales dashed and dotted patterns with stroke width', () => {
    expect(shapeStrokeDashPattern('dashed', 4)).toEqual([8, Math.max(4, 4 * 1.4)]);
    expect(shapeStrokeDashPattern('dotted', 4)).toEqual([
      Math.max(1, 4 * 0.35),
      Math.max(4 * 1.8, 4),
    ]);
  });

  it('exposes a CSS strokeDasharray string', () => {
    expect(shapeStrokeDasharrayCss('solid', 4)).toBeUndefined();
    expect(shapeStrokeDasharrayCss('dashed', 4)).toBe('8 5.6');
  });
});

describe('createDefaultShapeElement strokeStyle', () => {
  it('sets dashed for lineDashed and solid otherwise', () => {
    expect(createDefaultShapeElement('a', 'lineDashed').strokeStyle).toBe('dashed');
    expect(createDefaultShapeElement('b', 'line').strokeStyle).toBe('solid');
    expect(createDefaultShapeElement('c', 'rect').strokeStyle).toBe('solid');
  });

  it('defaults rectTop and rectBottom to a rounded-side radius', () => {
    expect(createDefaultShapeElement('d', 'rectTop').radius).toBe(20);
    expect(createDefaultShapeElement('e', 'rectBottom').radius).toBe(20);
  });
});
