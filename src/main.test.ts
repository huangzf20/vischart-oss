import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const sourceUrl = new URL('./main.tsx', import.meta.url);
const source = existsSync(sourceUrl) ? readFileSync(sourceUrl, 'utf8') : '';

describe('app bootstrap', () => {
  it('clears the prerendered homepage before mounting share and other SPA routes', () => {
    expect(source).toContain('shouldDiscardPrerenderedHome');
    expect(source).toContain('replaceChildren');
  });
});
