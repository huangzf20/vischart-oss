import { describe, expect, it } from 'vitest';
import {
  artboardCenter,
  insertFrameAtCenter,
  viewportCenterToCanvas,
} from './insertPosition';

describe('viewportCenterToCanvas', () => {
  it('maps the stage viewport center into artboard coordinates', () => {
    const stageRect = { left: 100, top: 50, width: 800, height: 600 };
    const artboardRect = { left: 200, top: 100, width: 1155, height: 649 };
    const zoomScale = 1;

    // Stage center: (500, 350) → artboard: (300, 250)
    expect(viewportCenterToCanvas(stageRect, artboardRect, zoomScale)).toEqual({
      x: 300,
      y: 250,
    });
  });

  it('accounts for zoom when converting to canvas space', () => {
    const stageRect = { left: 0, top: 0, width: 400, height: 200 };
    const artboardRect = { left: 0, top: 0, width: 800, height: 400 };
    const zoomScale = 0.5;

    // Stage center: (200, 100) → / 0.5 → (400, 200)
    expect(viewportCenterToCanvas(stageRect, artboardRect, zoomScale)).toEqual({
      x: 400,
      y: 200,
    });
  });
});

describe('insertFrameAtCenter', () => {
  it('places the frame top-left so its center matches the target', () => {
    expect(
      insertFrameAtCenter(
        { width: 200, height: 100 },
        { x: 400, y: 300 },
        0,
        { width: 1155, height: 649 },
      ),
    ).toEqual({ x: 300, y: 250 });
  });

  it('applies cascade offset from the centered position', () => {
    expect(
      insertFrameAtCenter(
        { width: 200, height: 100 },
        { x: 400, y: 300 },
        18,
        { width: 1155, height: 649 },
      ),
    ).toEqual({ x: 318, y: 268 });
  });

  it('clamps the frame inside the artboard', () => {
    expect(
      insertFrameAtCenter(
        { width: 200, height: 100 },
        { x: 50, y: 20 },
        0,
        { width: 400, height: 300 },
      ),
    ).toEqual({ x: 0, y: 0 });

    expect(
      insertFrameAtCenter(
        { width: 200, height: 100 },
        { x: 390, y: 290 },
        40,
        { width: 400, height: 300 },
      ),
    ).toEqual({ x: 200, y: 200 });
  });
});

describe('artboardCenter', () => {
  it('returns the geometric center of the artboard', () => {
    expect(artboardCenter({ width: 1155, height: 650 })).toEqual({
      x: 577.5,
      y: 325,
    });
  });
});
