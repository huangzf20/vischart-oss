import { describe, expect, it } from 'vitest';
import {
  alignRotatedCropFrame,
  commitCropRect,
  cropImageRect,
  moveCropRect,
  resizeCropRect,
} from './imageCrop';

const frame = { x: 100, y: 100, width: 200, height: 100 };

describe('cropImageRect', () => {
  it('returns the frame itself for an uncropped image', () => {
    expect(cropImageRect(frame, { x: 0, y: 0, width: 1, height: 1 })).toEqual(frame);
  });

  it('expands the image around the visible crop', () => {
    expect(
      cropImageRect(frame, { x: 0.25, y: 0.5, width: 0.5, height: 0.5 }),
    ).toEqual({ x: 0, y: 0, width: 400, height: 200 });
  });
});

describe('moveCropRect', () => {
  const imageRect = { x: 0, y: 0, width: 400, height: 200 };

  it('moves the crop by the pointer delta', () => {
    expect(
      moveCropRect({ x: 100, y: 50, width: 100, height: 50 }, imageRect, { x: 20, y: -10 }),
    ).toEqual({ x: 120, y: 40, width: 100, height: 50 });
  });

  it('keeps the crop inside the image', () => {
    expect(
      moveCropRect({ x: 100, y: 50, width: 100, height: 50 }, imageRect, { x: 999, y: 999 }),
    ).toEqual({ x: 300, y: 150, width: 100, height: 50 });
  });
});

describe('resizeCropRect', () => {
  const imageRect = { x: 0, y: 0, width: 400, height: 200 };
  const rect = { x: 100, y: 50, width: 200, height: 100 };

  it('drags the top-left corner and keeps the bottom-right anchored', () => {
    expect(
      resizeCropRect(rect, imageRect, 'top-left', { x: 150, y: 80 }),
    ).toEqual({ x: 150, y: 80, width: 150, height: 70 });
  });

  it('drags the bottom-right corner', () => {
    expect(
      resizeCropRect(rect, imageRect, 'bottom-right', { x: 250, y: 120 }),
    ).toEqual({ x: 100, y: 50, width: 150, height: 70 });
  });

  it('clamps to the image bounds', () => {
    expect(
      resizeCropRect(rect, imageRect, 'bottom-right', { x: 9999, y: 9999 }),
    ).toEqual({ x: 100, y: 50, width: 300, height: 150 });
  });

  it('enforces a minimum crop size', () => {
    const resized = resizeCropRect(rect, imageRect, 'top-left', { x: 999, y: 999 }, 24);
    expect(resized.width).toBe(24);
    expect(resized.height).toBe(24);
    expect(resized.x).toBe(276);
    expect(resized.y).toBe(126);
  });
});

describe('alignRotatedCropFrame', () => {
  const center = { x: 100, y: 100 };

  it('leaves unrotated frames untouched', () => {
    const cropped = { x: 60, y: 80, width: 40, height: 20 };
    expect(alignRotatedCropFrame(cropped, center, 0)).toEqual(cropped);
  });

  it('rotates the frame offset around the old element center', () => {
    // 90° clockwise: an offset of (-20, 0) from the center becomes (0, -20).
    const aligned = alignRotatedCropFrame(
      { x: 60, y: 80, width: 40, height: 40 },
      center,
      90,
    );
    expect(aligned.x).toBeCloseTo(80, 6);
    expect(aligned.y).toBeCloseTo(60, 6);
    expect(aligned.width).toBe(40);
    expect(aligned.height).toBe(40);
  });
});

describe('commitCropRect', () => {
  it('turns the crop rect into the new frame and a normalized crop', () => {
    const imageRect = { x: 0, y: 0, width: 400, height: 200 };
    const result = commitCropRect({ x: 100, y: 50, width: 200, height: 100 }, imageRect);
    expect(result.frame).toEqual({ x: 100, y: 50, width: 200, height: 100 });
    expect(result.crop).toEqual({ x: 0.25, y: 0.25, width: 0.5, height: 0.5 });
  });

  it('round-trips through cropImageRect', () => {
    const imageRect = cropImageRect(frame, { x: 0.25, y: 0.5, width: 0.5, height: 0.5 });
    const committed = commitCropRect(frame, imageRect);
    expect(committed.crop.x).toBeCloseTo(0.25, 6);
    expect(committed.crop.y).toBeCloseTo(0.5, 6);
    expect(committed.crop.width).toBeCloseTo(0.5, 6);
    expect(committed.crop.height).toBeCloseTo(0.5, 6);
  });
});
