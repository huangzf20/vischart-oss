import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const sourceUrl = new URL('./ProjectWorkspace.tsx', import.meta.url);
const source = existsSync(sourceUrl) ? readFileSync(sourceUrl, 'utf8') : '';

describe('ProjectWorkspace delete confirm', () => {
  it('uses ConfirmDialog instead of window.confirm', () => {
    expect(source).toContain('<ConfirmDialog');
    expect(source).toContain('Delete “');
    expect(source).not.toMatch(/window\.confirm|globalThis\.confirm/);
  });
});
