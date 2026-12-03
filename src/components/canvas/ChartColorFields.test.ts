/** Author: Mike */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('./ChartColorFields.tsx', import.meta.url), 'utf8');

describe('ChartColorFields swatch keys', () => {
  it('keys each swatch by position, not by its (mutable) color value', () => {
    // Regression guard: keying by `color` makes the popover remount as soon as
    // `onChange` fires mid-edit (e.g. switching the Solid/Gradient tab), which
    // drops its internal open state and makes the panel look like it closes
    // itself. See ChartColorFields.tsx for the full explanation.
    expect(source).toContain('key={index}');
    expect(source).not.toMatch(/key=\{color\}/);
  });
});

describe('ChartColorFields swatch model', () => {
  it('renders one swatch per paintable slot instead of per distinct color', () => {
    // Value-based swatches merged series/categories that happened to share a
    // color, so editing one repainted all of them.
    expect(source).toContain('collectChartColorSlots');
    expect(source).toContain('setChartColorSlot');
    expect(source).not.toContain('collectChartColors(');
    expect(source).not.toContain('replaceChartColor(');
  });

  it('collapses long slot lists behind a show all toggle', () => {
    expect(source).toContain('COLLAPSED_SLOT_COUNT = 12');
    expect(source).toContain('Show all (${slots.length})');
    expect(source).toContain('Show less');
  });
});
