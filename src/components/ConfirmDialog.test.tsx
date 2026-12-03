import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const sourceUrl = new URL('./ConfirmDialog.tsx', import.meta.url);
const cssUrl = new URL('./ConfirmDialog.module.css', import.meta.url);
const source = existsSync(sourceUrl) ? readFileSync(sourceUrl, 'utf8') : '';
const css = existsSync(cssUrl) ? readFileSync(cssUrl, 'utf8') : '';

describe('ConfirmDialog', () => {
  it('is a portal dialog with cancel and confirm actions', () => {
    expect(source).toContain('createPortal');
    expect(source).toContain('role="dialog"');
    expect(source).toContain('aria-modal="true"');
    expect(source).toContain('onConfirm');
    expect(source).toContain('onCancel');
    expect(source).toContain('confirmLabel');
    expect(source).toContain('cancelLabel');
  });

  it('closes on Escape and backdrop click via onCancel', () => {
    expect(source).toContain("event.key === 'Escape'");
    expect(source).toContain('onClick={onCancel}');
  });

  it('mirrors existing modal chrome tokens', () => {
    expect(css).toContain('backdrop-filter: blur(4px)');
    expect(css).toContain('var(--radius-xl)');
    expect(css).toContain('z-index: 1000');
  });
});
