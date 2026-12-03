import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { runRecraftUtility } from './recraftNative';

/**
 * Opt-in smoke test against the live Recraft API. It consumes API units, so it only
 * runs with RUN_RECRAFT_API_TESTS=1 and a configured token.
 * Author: Mike
 */
const token = process.env.RECRAFT_API_TOKEN;
const enabled = process.env.RUN_RECRAFT_API_TESTS === '1' && Boolean(token);

// 1200x800 JPEG: within Recraft's 256px minimum, 4096px maximum and 10MB limit.
const fixture = join(dirname(fileURLToPath(import.meta.url)), '../../../public/og.jpg');
const imageUrl = `data:image/jpeg;base64,${readFileSync(fixture).toString('base64')}`;

describe.runIf(enabled)('Recraft utility live smoke', () => {
  it('removes the background', async () => {
    const image = await runRecraftUtility({ action: 'remove_bg', imageUrl, token });

    expect(image.base64.length).toBeGreaterThan(0);
    expect(image.mediaType).toMatch(/^image\//);
  }, 180_000);

  it('returns SVG for vectorize', async () => {
    const image = await runRecraftUtility({ action: 'vectorize', imageUrl, token });

    expect(image.mediaType).toBe('image/svg+xml');
    expect(Buffer.from(image.base64, 'base64').toString('utf8').trimStart()).toMatch(/^<(\?xml|svg)/);
  }, 180_000);

  it('crisp upscales', async () => {
    const image = await runRecraftUtility({ action: 'upscale', imageUrl, token });

    expect(image.base64.length).toBeGreaterThan(0);
    expect(image.mediaType).toMatch(/^image\//);
  }, 180_000);
});
