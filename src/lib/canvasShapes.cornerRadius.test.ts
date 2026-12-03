import { describe, expect, it } from 'vitest';
import type { PathShapeKind, ShapeKind } from './canvasModel';
import {
  shapePathBuilders,
  shapeSupportsCornerRadius,
} from './canvasShapes';

/** @author Mike */

const roundedPathShapeKinds: PathShapeKind[] = [
  'triangle',
  'triangleDown',
  'diamond',
  'pentagon',
  'hexagon',
  'star',
  'star4',
  'cross',
  'parallelogram',
  'trapezoid',
  'rightTriangle',
  'chevron',
  'blockArrow',
  'arrowDouble',
];

describe('shapeSupportsCornerRadius', () => {
  it('supports the requested angular shapes in the Elements picker', () => {
    const supportedKinds: ShapeKind[] = ['rect', 'rectTop', 'rectBottom', ...roundedPathShapeKinds];
    for (const kind of supportedKinds) {
      expect(shapeSupportsCornerRadius(kind), kind).toBe(true);
    }

    for (const kind of ['circle', 'burst8', 'gear'] as const) {
      expect(shapeSupportsCornerRadius(kind), kind).toBe(false);
    }
  });
});

describe('rectTop path', () => {
  it('stays a sharp rectangle when the radius is zero', () => {
    const path = shapePathBuilders.rectTop(180, 140, 0, 0);

    expect(path).toBe('M0,0 L180,0 L180,140 L0,140 Z');
    expect(path).not.toMatch(/[QA]/);
  });

  it('rounds only the top-left and top-right corners', () => {
    const path = shapePathBuilders.rectTop(180, 140, 0, 20);

    expect(path.match(/A/g)).toHaveLength(2);
    expect(path).toContain('L180,140');
    expect(path).toContain('L0,140');
    expect(path).not.toMatch(/NaN|Infinity/);
  });
});

describe('rectBottom path', () => {
  it('stays a sharp rectangle when the radius is zero', () => {
    const path = shapePathBuilders.rectBottom(180, 140, 0, 0);

    expect(path).toBe('M0,0 L180,0 L180,140 L0,140 Z');
    expect(path).not.toMatch(/[QA]/);
  });

  it('rounds only the bottom-left and bottom-right corners', () => {
    const path = shapePathBuilders.rectBottom(180, 140, 0, 20);

    expect(path.match(/A/g)).toHaveLength(2);
    expect(path).toContain('L180,0');
    expect(path).toContain('M0,0');
    expect(path).not.toMatch(/NaN|Infinity/);
  });
});

describe('rounded shape paths', () => {
  it('keeps the original sharp path when the radius is zero', () => {
    const path = shapePathBuilders.triangle(180, 140, 0, 0);

    expect(path).toBe('M90,0 L180,140 L0,140 Z');
    expect(path).not.toContain('Q');
  });

  it('rounds every vertex when the radius is positive', () => {
    for (const kind of roundedPathShapeKinds) {
      const path = shapePathBuilders[kind](180, 140, 0, 12);

      expect(path, kind).toContain('Q');
      expect(path, kind).not.toMatch(/NaN|Infinity/);
    }
  });

  it('clamps oversized radii on short and concave edges', () => {
    const starPath = shapePathBuilders.star(24, 16, 1, 10_000);
    const crossPath = shapePathBuilders.cross(18, 12, 1, 10_000);

    expect(starPath).not.toMatch(/NaN|Infinity/);
    expect(crossPath).not.toMatch(/NaN|Infinity/);
    expect(starPath.match(/Q/g)).toHaveLength(10);
    expect(crossPath.match(/Q/g)).toHaveLength(12);
  });
});
