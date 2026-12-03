import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('./prerender-home.mjs', import.meta.url), 'utf8');

describe('prerender:home', () => {
  it('keeps the homepage markup on static index.html only', () => {
    expect(source).toMatch(/writeFileSync\(staticIndexPath, html\)/);
    expect(source).toMatch(/patchNitroRenderer\(rendererSource, shellHtml\)/);
    expect(source).not.toMatch(/patchNitroRenderer\(rendererSource, html\)/);
  });
});
