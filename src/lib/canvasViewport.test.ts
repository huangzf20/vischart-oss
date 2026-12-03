import { describe, expect, it } from 'vitest';
import {
  CANVAS_MAX_ZOOM,
  clampShareZoomFactor,
  computeContainFitScale,
  computeFitZoom,
  SHARE_ZOOM_FACTOR_STEP,
  shareDisplayZoom,
  VIEWPORT_FIT_RATIO,
} from './canvasViewport';

describe('canvasViewport', () => {
  it('targets 100% of the viewport when auto-fitting', () => {
    expect(VIEWPORT_FIT_RATIO).toBe(1);
  });

  it('uses contain fit: min(widthScale, heightScale)', () => {
    const available = { width: 800, height: 600 };
    const targetWidth = 800 * VIEWPORT_FIT_RATIO;
    const targetHeight = 600 * VIEWPORT_FIT_RATIO;

    expect(computeContainFitScale({ width: 1600, height: 1200 }, available)).toBeCloseTo(
      Math.min(targetWidth / 1600, targetHeight / 1200),
    );

    const widescreenScale = computeContainFitScale({ width: 1920, height: 1080 }, available);
    expect(widescreenScale).toBeCloseTo(targetWidth / 1920);
    expect(widescreenScale).toBeLessThan(targetHeight / 1080);
  });

  it('zooms past 100% when the artboard is smaller than the viewport', () => {
    const available = { width: 1000, height: 800 };
    const scale = computeContainFitScale({ width: 400, height: 300 }, available);
    expect(scale).toBeCloseTo(Math.min(1000 / 400, 800 / 300));
    expect(scale).toBeGreaterThan(1);
  });

  it('fits tall posters by the height axis', () => {
    const stage = { clientWidth: 1000, clientHeight: 700 };
    const available = {
      width: 1000 * VIEWPORT_FIT_RATIO,
      height: 700 * VIEWPORT_FIT_RATIO,
    };
    const expected = Math.round(
      Math.min(available.width / 1587, available.height / 2245) * 100,
    );
    expect(computeFitZoom({ width: 1587, height: 2245 }, stage)).toBe(expected);
  });

  it('respects zoom bounds for very large artboards', () => {
    const stage = { clientWidth: 400, clientHeight: 300 };
    expect(computeFitZoom({ width: 8000, height: 6000 }, stage)).toBe(10);
  });

  it('keeps current zoom when the artboard already fits', () => {
    const stage = { clientWidth: 800, clientHeight: 600 };
    expect(
      computeFitZoom(
        { width: 400, height: 300 },
        stage,
        { currentZoom: 84, onlyIfOverflow: true },
      ),
    ).toBe(84);
  });

  it('keeps share zoom at least as large as the fit zoom', () => {
    expect(clampShareZoomFactor(0.5, 80)).toBe(1);
    expect(clampShareZoomFactor(1.25, 80)).toBe(1.25);
    expect(shareDisplayZoom(80, 1)).toBe(80);
    expect(shareDisplayZoom(80, 1 + SHARE_ZOOM_FACTOR_STEP)).toBe(100);
    expect(shareDisplayZoom(80, 99)).toBe(CANVAS_MAX_ZOOM);
  });
});
