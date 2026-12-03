import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const componentUrl = new URL('./BrandPicker.tsx', import.meta.url);
const source = existsSync(componentUrl) ? readFileSync(componentUrl, 'utf8') : '';

describe('BrandPicker UI contract', () => {
  it('uses the approved English tab labels and placeholder', () => {
    expect(source).toContain('Presets');
    expect(source).toContain('My brands');
    expect(source).toContain("placeholder = 'Choose Brand'");
  });

  it('renders a custom tabbed popover instead of a native select', () => {
    expect(source).not.toContain('<select');
    expect(source).toContain('role="tablist"');
    expect(source).toContain('role="tab"');
    expect(source).toContain('createPortal');
  });

  it('offers the same component to compose and the canvas panel', () => {
    expect(source).toContain("variant?: 'composer' | 'panel'");
  });

  it('allows clearing the current selection by clicking the active brand', () => {
    expect(source).toContain('isActive ? null');
  });

  it('contains no Chinese UI copy', () => {
    expect(source).not.toMatch(/[\u3400-\u9fff]/);
  });
});
