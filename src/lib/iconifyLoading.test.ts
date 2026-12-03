// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchStyledCanvasIconMarkup, extractCanvasIconColors } from './canvasIconSvg';
import { fetchSvgText } from './canvasSvgImage';

afterEach(() => vi.unstubAllGlobals());

describe('Iconify loading when individual SVG requests are rate limited', () => {
  it('batches icons and shares cached data with canvas recoloring and the color editor', async () => {
    const requests: string[] = [];
    vi.stubGlobal('fetch', async (input: string | URL) => {
      const url = new URL(input);
      requests.push(url.href);
      if (url.pathname !== '/akar-icons.json') return new Response('', { status: 429 });
      return Response.json({
        prefix: 'akar-icons', width: 24, height: 24,
        icons: {
          air: { body: '<path stroke="currentColor" d="M3 8h7" />' },
          airpods: { body: '<circle fill="#112233" r="4" />' },
        },
      });
    });

    const air = 'https://api.iconify.design/akar-icons/air.svg';
    const [first, second, duplicate] = await Promise.all([
      fetchStyledCanvasIconMarkup(air, { color: '#ff0000' }),
      fetchStyledCanvasIconMarkup('https://api.iconify.design/akar-icons/airpods.svg', {}),
      fetchStyledCanvasIconMarkup(air, { color: '#0000ff' }),
    ]);
    expect(first).toContain('stroke="#ff0000"');
    expect(first).toContain('viewBox="0 0 24 24"');
    expect(second).toContain('fill="#112233"');
    expect(duplicate).toContain('stroke="#0000ff"');
    expect(extractCanvasIconColors((await fetchSvgText(air))!)).toEqual(['currentColor']);
    expect(requests).toEqual(['https://api.iconify.design/akar-icons.json?icons=air%2Cairpods']);
  });

  it('preserves alias transforms and sanitizes JSON icon bodies', async () => {
    vi.stubGlobal('fetch', async () => Response.json({
      prefix: 'test-alias', width: 24, height: 16,
      icons: { arrow: { body: '<path fill="currentColor" onclick="alert(1)" d="M0 0h24"/><script>alert(1)</script>' } },
      aliases: { rotated: { parent: 'arrow', rotate: 1 } },
    }));
    const markup = await fetchStyledCanvasIconMarkup('https://api.iconify.design/test-alias/rotated.svg', {});
    expect(markup).toContain('viewBox="0 0 16 24"');
    expect(markup).toContain('transform=');
    expect(markup).not.toMatch(/onclick|<script/);
  });

  it('does not cache failed requests or fall back to the rate-limited SVG endpoint', async () => {
    let fail = true;
    const requests: string[] = [];
    vi.stubGlobal('fetch', async (url: string | URL) => {
      requests.push(String(url));
      return fail ? new Response('', { status: 503 }) : Response.json({
        prefix: 'test-retry', icons: { home: { body: '<path d="M1 2" />' } },
      });
    });
    const src = 'https://api.iconify.design/test-retry/home.svg';
    expect(await fetchStyledCanvasIconMarkup(src, {})).toBeNull();
    fail = false;
    expect(await fetchStyledCanvasIconMarkup(src, {})).toContain('<path');
    expect(requests).toEqual([
      'https://api.iconify.design/test-retry.json?icons=home',
      'https://api.iconify.design/test-retry.json?icons=home',
    ]);
  });

  it('loads a large collection in bounded batches without flooding the API', async () => {
    let active = 0;
    let peak = 0;
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (input: string | URL) => {
      const url = new URL(input);
      urls.push(url.href);
      active += 1;
      peak = Math.max(peak, active);
      await new Promise(resolve => setTimeout(resolve, 1));
      active -= 1;
      if (url.href.length > 500) return new Response('', { status: 414 });
      const names = url.searchParams.get('icons')!.split(',');
      return Response.json({
        prefix: 'test-large',
        icons: Object.fromEntries(names.map(name => [name, { body: '<path d="M1 2" />' }])),
      });
    });
    const markup = await Promise.all(Array.from({ length: 120 }, (_, index) =>
      fetchStyledCanvasIconMarkup(`https://api.iconify.design/test-large/long-icon-name-${index}.svg`, {}),
    ));
    expect(markup).toHaveLength(120);
    expect(markup.every(svg => svg?.includes('<path'))).toBe(true);
    expect(urls.length).toBeGreaterThan(1);
    expect(urls.length).toBeLessThan(120);
    expect(peak).toBeLessThanOrEqual(4);
  });
});
