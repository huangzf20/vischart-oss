/** Author: Mike */

import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const componentUrl = new URL('./ChartPatternPicker.tsx', import.meta.url);
const source = existsSync(componentUrl) ? readFileSync(componentUrl, 'utf8') : '';
const cssUrl = new URL('./ChartPatternPicker.module.css', import.meta.url);
const cssSource = existsSync(cssUrl) ? readFileSync(cssUrl, 'utf8') : '';
const colorFieldsUrl = new URL('./ChartColorFields.tsx', import.meta.url);
const colorFieldsSource = existsSync(colorFieldsUrl) ? readFileSync(colorFieldsUrl, 'utf8') : '';
const tileDefUrl = new URL('./PatternTileDef.tsx', import.meta.url);
const tileDefSource = existsSync(tileDefUrl) ? readFileSync(tileDefUrl, 'utf8') : '';
const tileUrl = new URL('../../lib/patternTiles.ts', import.meta.url);
const tileSource = existsSync(tileUrl) ? readFileSync(tileUrl, 'utf8') : '';

describe('ChartPatternPicker UI contract', () => {
  it('uses the shared pattern presets in a portal popover', () => {
    expect(source).toContain('CHART_PATTERN_TEXTURES');
    expect(source).toContain('CHART_PATTERN_ICONS');
    expect(source).toContain('createPortal');
    expect(source).toContain('computeAnchoredPopoverPosition');
  });

  it('draws swatches from the shared tile geometry', () => {
    // Swatch, canvas shape fill and export all build from `patternTiles`, so a
    // preview cannot drift from what gets painted.
    expect(source).toContain('<PatternTileDef');
    expect(tileDefSource).toContain("from '../../lib/patternTiles'");
    expect(tileSource).toContain('CHART_PATTERN_ICON_TILE');
    expect(tileSource).toContain('CHART_PATTERN_ICON_VIEWPORT');
    expect(tileSource).toContain('chartPatternIcon');
    expect(cssSource).not.toContain('max-height');
  });

  it('uses buttons instead of a native select', () => {
    expect(source).not.toContain('<select');
    expect(source).toContain('aria-label={label}');
    expect(source).toContain('role="listbox"');
  });

  it('shows pattern tiles without name labels', () => {
    expect(source).toContain('aria-label={option.label}');
    expect(tileDefSource).toContain('patternUnits="userSpaceOnUse"');
    expect(source).not.toContain('<span>{preset.label}</span>');
    expect(source).not.toContain('<span>None</span>');
    expect(source).not.toContain('Icons');
    expect(source).not.toContain('groupTitle');
    expect(cssSource).toContain('grid-template-columns: repeat(4');
  });

  it('renders supported pattern controls in a separate row below Colors', () => {
    expect(colorFieldsSource).toContain('<ChartPatternPicker');
    expect(colorFieldsSource).toContain('supportsChartPatternSlot');
    expect(colorFieldsSource).toContain('setChartPatternSlot');
    expect(colorFieldsSource).toContain('<span>Patterns</span>');
    expect(colorFieldsSource).toContain('className={styles.patternRow}');
    expect(colorFieldsSource).not.toContain('className={styles.chartPaintSlot}');
  });

  it('exposes a pattern size slider under the Patterns row', () => {
    expect(colorFieldsSource).toContain('Pattern size');
    expect(colorFieldsSource).toContain('type="range"');
    expect(colorFieldsSource).toContain('patternScale');
  });

  it('keeps gradient fills visible underneath the pattern preview', () => {
    expect(source).toContain("color.includes('gradient(')");
    expect(source).toContain('backgroundImage: color');
  });
});
