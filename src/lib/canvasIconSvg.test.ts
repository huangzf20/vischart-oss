/** Author: Mike */
/** @vitest-environment happy-dom */

import { describe, expect, it } from 'vitest';
import {
  CURRENT_COLOR_KEY,
  applyCanvasIconStyles,
  displayColorForIconSlot,
  extractCanvasIconColors,
  extractSvgColorsByFrequency,
  normalizeSvgColor,
  resolveCanvasIconColorMap,
} from './canvasIconSvg';

describe('extractSvgColorsByFrequency', () => {
  it('ranks solid paints by how often they appear, without a DOM', () => {
    const svg = [
      '<svg xmlns="http://www.w3.org/2000/svg">',
      '<rect fill="#2b5cff" />',
      '<path fill="#2b5cff" stroke="none" />',
      "<circle style='fill: #eeeeee' />",
      '<path fill="url(#grad)" />',
      '</svg>',
    ].join('');

    expect(extractSvgColorsByFrequency(svg)).toEqual(['#2b5cff', '#eeeeee']);
  });

  it('puts currentColor first for monochrome artwork', () => {
    const svg = '<svg><path fill="currentColor" /><rect fill="#123456" /><rect fill="#123456" /></svg>';
    expect(extractSvgColorsByFrequency(svg)[0]).toBe(CURRENT_COLOR_KEY);
  });

  it('returns nothing for artwork with no solid paints', () => {
    expect(extractSvgColorsByFrequency('<svg><path fill="none" /></svg>')).toEqual([]);
  });
});

describe('normalizeSvgColor', () => {
  it('normalizes hex, short hex, rgb, and named colors', () => {
    expect(normalizeSvgColor('#FCEA2B')).toBe('#fcea2b');
    expect(normalizeSvgColor('#fff')).toBe('#ffffff');
    expect(normalizeSvgColor('rgb(252, 234, 43)')).toBe('#fcea2b');
    expect(normalizeSvgColor('black')).toBe('#000000');
    expect(normalizeSvgColor('currentColor')).toBe(CURRENT_COLOR_KEY);
  });

  it('skips non-solid paints', () => {
    expect(normalizeSvgColor('none')).toBeNull();
    expect(normalizeSvgColor('transparent')).toBeNull();
    expect(normalizeSvgColor('url(#grad)')).toBeNull();
    expect(normalizeSvgColor('rgba(0,0,0,0.5)')).toBeNull();
  });
});

describe('extractCanvasIconColors', () => {
  it('lists unique solid colors and currentColor in stable order', () => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72">
        <rect fill="#fcea2b" width="72" height="72"/>
        <path fill="none" stroke="#000" d="M0 0"/>
        <path fill="black" d="M1 1"/>
        <circle fill="currentColor" cx="10" cy="10" r="4"/>
        <path style="fill:#ea5a47;stroke:none" d="M2 2"/>
      </svg>
    `;
    expect(extractCanvasIconColors(svg)).toEqual([
      CURRENT_COLOR_KEY,
      '#000000',
      '#ea5a47',
      '#fcea2b',
    ]);
  });
});

describe('applyCanvasIconStyles', () => {
  it('remaps the same original color across fill and stroke', () => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">
        <rect fill="#fcea2b" width="10" height="10"/>
        <path fill="none" stroke="#fcea2b" d="M0 0h10"/>
        <path fill="#000000" d="M1 1"/>
      </svg>
    `;
    const next = applyCanvasIconStyles(svg, {
      colorMap: { '#fcea2b': '#ff6600', '#000000': '#111111' },
    });
    expect(next).toContain('fill="#ff6600"');
    expect(next).toContain('stroke="#ff6600"');
    expect(next).toContain('fill="#111111"');
    expect(next).not.toContain('#fcea2b');
  });

  it('applies legacy color to currentColor', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg"><path fill="currentColor"/></svg>`;
    const next = applyCanvasIconStyles(svg, { color: '#4285f4' });
    expect(next).toContain('#4285f4');
    expect(next.toLowerCase()).not.toContain('currentcolor');
  });

  it('strips event handlers, scripts and external references', () => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)">
        <script>alert(2)</script>
        <path d="M0 0h10" onclick="alert(3)" fill="#000000"/>
        <circle r="1"><animate attributeName="onbegin" to="alert(4)"/></circle>
        <image href="https://evil.example/x.svg"/>
        <use xlink:href="#glyph"/>
        <foreignObject><div>x</div></foreignObject>
      </svg>
    `;
    const next = applyCanvasIconStyles(svg, {});

    expect(next).not.toMatch(/onload|onclick|onbegin/i);
    expect(next).not.toContain('<script');
    expect(next.toLowerCase()).not.toContain('foreignobject');
    expect(next).not.toContain('evil.example');
    // Same-document references are how icons reuse defs, so they stay.
    expect(next).toContain('#glyph');
    expect(next).toContain('fill="#000000"');
  });

  it('returns nothing when the markup does not parse as SVG', () => {
    expect(applyCanvasIconStyles('<not-svg>', {})).toBe('');
  });
});

describe('resolveCanvasIconColorMap / displayColorForIconSlot', () => {
  it('merges legacy color into currentColor slot', () => {
    expect(resolveCanvasIconColorMap({ color: '#4285f4' })).toEqual({
      [CURRENT_COLOR_KEY]: '#4285f4',
    });
    expect(
      resolveCanvasIconColorMap({
        color: '#4285f4',
        colorMap: { [CURRENT_COLOR_KEY]: '#111111', '#000000': '#ffffff' },
      }),
    ).toEqual({
      [CURRENT_COLOR_KEY]: '#111111',
      '#000000': '#ffffff',
    });
  });

  it('returns display value for each slot', () => {
    expect(
      displayColorForIconSlot('#fcea2b', { colorMap: { '#fcea2b': '#ff6600' } }),
    ).toBe('#ff6600');
    expect(displayColorForIconSlot(CURRENT_COLOR_KEY, { color: '#4285f4' })).toBe('#4285f4');
    expect(displayColorForIconSlot('#000000', {})).toBe('#000000');
  });
});
