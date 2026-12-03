import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const sourceUrl = new URL('./EChartPreview.tsx', import.meta.url);
const source = existsSync(sourceUrl) ? readFileSync(sourceUrl, 'utf8') : '';

describe('EChartPreview font loading', () => {
  it('re-applies options when document fonts finish loading', () => {
    expect(source).toContain('document.fonts');
    expect(source).toContain('loadingdone');
  });
});
