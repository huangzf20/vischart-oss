/**
 * Tests for CSS → ECharts paint conversion.
 * Author: Mike
 */
import { describe, expect, it } from 'vitest';
import { createCanvasGradientPaint, cssColorToEchartsPaint } from './gradientPaint';

function mockLinearGradientContext() {
  const colorStops: { offset: number; color: string }[] = [];
  const context = {
    createLinearGradient: () => ({
      addColorStop: (offset: number, color: string) => {
        colorStops.push({ offset, color });
      },
    }),
  } as unknown as CanvasRenderingContext2D;
  return { colorStops, context };
}

describe('cssColorToEchartsPaint', () => {
  it('passes solid colors through', () => {
    expect(cssColorToEchartsPaint('#4285f4')).toBe('#4285f4');
    expect(cssColorToEchartsPaint('rgba(0,0,0,0.5)')).toBe('rgba(0,0,0,0.5)');
  });

  it('converts linear gradients to ECharts object form', () => {
    const paint = cssColorToEchartsPaint(
      'linear-gradient(90deg, #ff0000 0%, #0000ff 100%)',
    );
    expect(paint).toMatchObject({
      type: 'linear',
      colorStops: [
        { offset: 0, color: '#ff0000' },
        { offset: 1, color: '#0000ff' },
      ],
    });
    if (typeof paint === 'string' || paint.type !== 'linear') {
      throw new Error('expected linear paint');
    }
    expect(paint.x).toBeCloseTo(0, 5);
    expect(paint.y).toBeCloseTo(0.5, 5);
    expect(paint.x2).toBeCloseTo(1, 5);
    expect(paint.y2).toBeCloseTo(0.5, 5);
  });

  it('converts radial gradients to ECharts object form', () => {
    expect(
      cssColorToEchartsPaint('radial-gradient(circle, #ffffff 0%, #000000 100%)'),
    ).toEqual({
      type: 'radial',
      x: 0.5,
      y: 0.5,
      r: 0.5,
      colorStops: [
        { offset: 0, color: '#ffffff' },
        { offset: 1, color: '#000000' },
      ],
    });
  });

  it('falls back to first stop for unparseable gradient-looking values', () => {
    expect(cssColorToEchartsPaint('linear-gradient(bad)')).toBe('#000000');
  });
});

describe('createCanvasGradientPaint', () => {
  it('paints rgba stops that omit CSS percentages, like the live canvas does', () => {
    const { colorStops, context } = mockLinearGradientContext();
    const paint = createCanvasGradientPaint(
      context,
      'linear-gradient(90deg, rgba(4,20,42,0.98), rgba(7,15,32,0.96))',
      0,
      0,
      100,
      40,
    );

    expect(typeof paint).not.toBe('string');
    expect(colorStops).toEqual([
      { offset: 0, color: 'rgba(4,20,42,0.98)' },
      { offset: 1, color: 'rgba(7,15,32,0.96)' },
    ]);
  });
});
