import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const modalUrl = new URL('./ChartDataTableModal.tsx', import.meta.url);
const stylesUrl = new URL('./ChartDataTableModal.module.css', import.meta.url);
const source = existsSync(modalUrl) ? readFileSync(modalUrl, 'utf8') : '';
const styles = existsSync(stylesUrl) ? readFileSync(stylesUrl, 'utf8') : '';

describe('ChartDataTableModal table controls', () => {
  it('exposes direct row insert and delete controls beside row numbers', () => {
    expect(source).toContain('aria-label="Insert row below title"');
    expect(source).toContain('aria-label={`Delete row ${rowIndex + 2}`}');
    expect(source).toContain('aria-label={`Insert row below ${rowIndex + 2}`}');
  });

  it('exposes direct column controls in the type header', () => {
    expect(source).toContain('aria-label={`Insert column left of ${column.name}`}');
    expect(source).toContain('aria-label={`Insert column right of ${column.name}`}');
    expect(source).toContain('aria-label={`Delete column ${column.name}`}');
  });

  it('uses dedicated compact control styles without descendant button rules', () => {
    expect(styles).toContain('.tableControl');
    expect(styles).toContain('.rowControls');
    expect(styles).toContain('.columnControls');
    expect(styles).not.toMatch(/\.rowControls\s+button/);
    expect(styles).not.toMatch(/\.columnControls\s+button/);
  });
});
