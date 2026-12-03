import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const chartsPageUrl = new URL('./ChartsPage.tsx', import.meta.url);
const chartsPageSource = existsSync(chartsPageUrl) ? readFileSync(chartsPageUrl, 'utf8') : '';

describe('ChartsPage placeholder', () => {
  it('clearly identifies the future chart and map library', () => {
    expect(chartsPageSource).toContain('Chart library');
    expect(chartsPageSource).toContain('Maps included');
    expect(chartsPageSource).toContain('Coming soon');
  });
});
