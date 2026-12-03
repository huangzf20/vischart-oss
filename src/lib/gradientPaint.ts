import type { CSSProperties } from 'react';
import {
  isGradientValue,
  parseGradientCss,
  type GradientValue,
} from './colorPalettes';

export function getFallbackSolidColor(value: string): string {
  if (!isGradientValue(value)) {
    return value;
  }

  const parsed = parseGradientCss(value);
  if (!parsed || parsed.stops.length === 0) {
    return '#000000';
  }

  return [...parsed.stops].sort((a, b) => a.offset - b.offset)[0].color;
}

export function getTextPaintStyle(color: string): CSSProperties {
  if (!isGradientValue(color)) {
    return { color };
  }

  return {
    backgroundImage: color,
    backgroundRepeat: 'no-repeat',
    backgroundSize: '100% 100%',
    backgroundClip: 'text',
    WebkitBackgroundClip: 'text',
    color: 'transparent',
    WebkitTextFillColor: 'transparent',
  };
}

/** CSS box fill (solid or gradient). Gradients must not-repeat or a 1px seam of the start color appears on the trailing edge. */
export function getBoxFillStyle(fill: string): CSSProperties {
  if (!isGradientValue(fill)) {
    return { background: fill };
  }

  return {
    backgroundImage: fill,
    backgroundRepeat: 'no-repeat',
    backgroundSize: '100% 100%',
  };
}

export function linearGradientObjectBoxCoords(angleDeg: number) {
  const angleRad = (angleDeg * Math.PI) / 180;
  const sin = Math.sin(angleRad);
  const cos = Math.cos(angleRad);

  return {
    x1: `${50 - sin * 50}%`,
    y1: `${50 + cos * 50}%`,
    x2: `${50 + sin * 50}%`,
    y2: `${50 - cos * 50}%`,
  };
}

export function createCanvasGradientPaint(
  context: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  width: number,
  height: number,
): string | CanvasGradient {
  const parsed = parseGradientCss(value);
  if (!parsed) {
    return getFallbackSolidColor(value);
  }

  const stops = [...parsed.stops].sort((a, b) => a.offset - b.offset);
  const centerX = x + width / 2;
  const centerY = y + height / 2;

  if (parsed.type === 'radial') {
    const radius = Math.max(width, height) / 2;
    const gradient = context.createRadialGradient(centerX, centerY, 0, centerX, centerY, radius);
    for (const stop of stops) {
      gradient.addColorStop(stop.offset / 100, stop.color);
    }
    return gradient;
  }

  const angleRad = (parsed.angle * Math.PI) / 180;
  const sin = Math.sin(angleRad);
  const cos = Math.cos(angleRad);
  const x1 = centerX - (sin * width) / 2;
  const y1 = centerY + (cos * height) / 2;
  const x2 = centerX + (sin * width) / 2;
  const y2 = centerY - (cos * height) / 2;
  const gradient = context.createLinearGradient(x1, y1, x2, y2);
  for (const stop of stops) {
    gradient.addColorStop(stop.offset / 100, stop.color);
  }
  return gradient;
}

export function resolveCanvasFillStyle(
  context: CanvasRenderingContext2D,
  fill: string | undefined,
  x: number,
  y: number,
  width: number,
  height: number,
): string | CanvasGradient {
  if (!fill || fill === 'transparent') {
    return 'transparent';
  }

  if (isGradientValue(fill)) {
    return createCanvasGradientPaint(context, fill, x, y, width, height);
  }

  return fill;
}

export type EChartsColorStop = { offset: number; color: string };

export type EChartsLinearPaint = {
  type: 'linear';
  x: number;
  y: number;
  x2: number;
  y2: number;
  colorStops: EChartsColorStop[];
};

export type EChartsRadialPaint = {
  type: 'radial';
  x: number;
  y: number;
  r: number;
  colorStops: EChartsColorStop[];
};

export type EChartsColorPaint = string | EChartsLinearPaint | EChartsRadialPaint;

function toEchartsColorStops(gradient: GradientValue): EChartsColorStop[] {
  return [...gradient.stops]
    .sort((a, b) => a.offset - b.offset)
    .map((stop) => ({ offset: stop.offset / 100, color: stop.color }));
}

/** Unit-box coords (0–1) matching `linearGradientObjectBoxCoords` math. */
export function linearGradientUnitCoords(angleDeg: number) {
  const angleRad = (angleDeg * Math.PI) / 180;
  const sin = Math.sin(angleRad);
  const cos = Math.cos(angleRad);
  return {
    x: 0.5 - sin * 0.5,
    y: 0.5 + cos * 0.5,
    x2: 0.5 + sin * 0.5,
    y2: 0.5 - cos * 0.5,
  };
}

/**
 * Convert a solid CSS color or CSS gradient string into an ECharts color value.
 * Prefer object-form gradients (no `echarts.graphic` import required).
 */
export function cssColorToEchartsPaint(value: string): EChartsColorPaint {
  if (!isGradientValue(value)) {
    return value;
  }

  const parsed = parseGradientCss(value);
  if (!parsed || parsed.stops.length === 0) {
    return getFallbackSolidColor(value);
  }

  const colorStops = toEchartsColorStops(parsed);
  if (parsed.type === 'radial') {
    return { type: 'radial', x: 0.5, y: 0.5, r: 0.5, colorStops };
  }

  const coords = linearGradientUnitCoords(parsed.angle);
  return { type: 'linear', ...coords, colorStops };
}

/** Convenience for optional series/point overrides. */
export function optionalEchartsPaint(
  value: string | null | undefined,
): EChartsColorPaint | undefined {
  return value ? cssColorToEchartsPaint(value) : undefined;
}
