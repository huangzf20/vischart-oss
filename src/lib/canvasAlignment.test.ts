import { describe, expect, it } from 'vitest';
import { getPageAlignmentPatch } from './canvasAlignment';

const element = {
  height: 160,
  rotation: 0,
  width: 240,
  x: 42,
  y: 84,
};

const page = { height: 900, width: 720 };

describe('getPageAlignmentPatch', () => {
  it.each([
    ['left', { x: 0 }],
    ['center-horizontal', { x: 240 }],
    ['right', { x: 480 }],
    ['top', { y: 0 }],
    ['center-vertical', { y: 370 }],
    ['bottom', { y: 740 }],
  ] as const)('aligns an element %s to the page', (alignment, expected) => {
    expect(getPageAlignmentPatch(element, page, alignment)).toEqual(expected);
  });
});
