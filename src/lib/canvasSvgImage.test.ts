/** Author: Mike */
/** @vitest-environment happy-dom */

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchRecoloredSvgSrc,
  fetchSvgText,
  hasSvgColorOverrides,
  isSvgImageSrc,
  peekSvgText,
  recolorSvgMarkup,
  svgMarkupToDataUrl,
} from './canvasSvgImage';
import { CURRENT_COLOR_KEY } from './canvasIconSvg';

const artwork = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60" viewBox="0 0 120 60">
  <rect fill="#FCEA2B" width="120" height="60"/>
  <path d="M0 0h10" stroke="#fcea2b" fill="none"/>
  <circle cx="10" cy="10" r="4" fill="currentColor"/>
  <path d="M2 2" style="fill:#ea5a47"/>
</svg>`;

function mockSvgResponse(text = artwork, ok = true) {
  const fetchMock = vi.fn(async () => ({
    ok,
    text: async () => text,
  })) as unknown as typeof fetch;
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock as unknown as ReturnType<typeof vi.fn>;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('isSvgImageSrc', () => {
  it('accepts SVG data URLs, asset refs and storage URLs', () => {
    expect(isSvgImageSrc('data:image/svg+xml;charset=utf-8,%3Csvg%3E')).toBe(true);
    expect(isSvgImageSrc('asset:user-assets/user/logo.svg')).toBe(true);
    expect(isSvgImageSrc('https://cdn.example.com/a/logo.SVG?token=1')).toBe(true);
    expect(isSvgImageSrc('/icons/openmoji/1F600.svg')).toBe(true);
  });

  it('rejects bitmaps, gradients and empty sources', () => {
    expect(isSvgImageSrc('https://cdn.example.com/a/photo.png')).toBe(false);
    expect(isSvgImageSrc('data:image/png;base64,AAA')).toBe(false);
    expect(isSvgImageSrc('linear-gradient(90deg, #fff, #000)')).toBe(false);
    expect(isSvgImageSrc('')).toBe(false);
  });
});

describe('hasSvgColorOverrides', () => {
  it('is false without edits', () => {
    expect(hasSvgColorOverrides(undefined)).toBe(false);
    expect(hasSvgColorOverrides({})).toBe(false);
    expect(hasSvgColorOverrides({ '#fcea2b': '#112233' })).toBe(true);
  });
});

describe('recolorSvgMarkup', () => {
  it('remaps one original color everywhere and keeps the intrinsic size', () => {
    const markup = recolorSvgMarkup(artwork, { '#fcea2b': '#112233' })!;
    expect(markup).toContain('fill="#112233"');
    expect(markup).toContain('stroke="#112233"');
    // Untouched paints and the artwork's own geometry survive.
    expect(markup).toContain('fill:#ea5a47');
    expect(markup).toContain('viewBox="0 0 120 60"');
    expect(markup).toContain('width="120"');
    expect(markup).not.toContain('%');
  });

  it('replaces currentColor and leaves non-solid paints alone', () => {
    const markup = recolorSvgMarkup(artwork, { [CURRENT_COLOR_KEY]: '#00ff00' })!;
    expect(markup).toContain('fill="#00ff00"');
    expect(markup).not.toContain('currentColor');
    expect(markup).toContain('fill="none"');
  });

  it('strips scripts and event handlers from the recolored markup', () => {
    const hostile = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">
      <script>alert(1)</script>
      <rect fill="#fcea2b" width="10" height="10" onload="alert(2)"/>
    </svg>`;
    const markup = recolorSvgMarkup(hostile, { '#fcea2b': '#112233' })!;
    expect(markup).not.toContain('script');
    expect(markup).not.toContain('onload');
    expect(markup).toContain('#112233');
  });

  it('returns null without overrides or for unparseable markup', () => {
    expect(recolorSvgMarkup(artwork, {})).toBeNull();
    expect(recolorSvgMarkup('<svg><rect', { '#fcea2b': '#112233' })).toBeNull();
  });
});

describe('svgMarkupToDataUrl', () => {
  it('escapes characters that would break a CSS url()', () => {
    const url = svgMarkupToDataUrl('<svg fill="#fff"/>');
    expect(url.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    expect(url).not.toContain('"');
    expect(url).not.toContain('#');
  });
});

describe('fetchSvgText', () => {
  it('fetches once and serves later reads from the cache', async () => {
    const fetchMock = mockSvgResponse();
    const src = 'https://cdn.example.com/cached-once.svg';

    expect(await fetchSvgText(src)).toContain('<svg');
    expect(await fetchSvgText(src)).toContain('<svg');
    expect(peekSvgText(src)).toContain('<svg');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not cache failures, so a later render retries', async () => {
    const fetchMock = mockSvgResponse('nope', false);
    const src = 'https://cdn.example.com/missing.svg';

    expect(await fetchSvgText(src)).toBeNull();
    expect(peekSvgText(src)).toBeNull();
    expect(await fetchSvgText(src)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('ignores responses that are not SVG', async () => {
    mockSvgResponse('<html>login</html>');
    expect(await fetchSvgText('https://cdn.example.com/redirected.svg')).toBeNull();
  });
});

describe('fetchRecoloredSvgSrc', () => {
  it('returns a recolored data URL for SVG artwork with edits', async () => {
    mockSvgResponse();
    const src = await fetchRecoloredSvgSrc('https://cdn.example.com/logo.svg', {
      '#fcea2b': '#112233',
    });
    expect(src).toContain('data:image/svg+xml');
    expect(decodeURIComponent(src!)).toContain('#112233');
  });

  it('returns null for bitmaps and for artwork without edits', async () => {
    mockSvgResponse();
    expect(await fetchRecoloredSvgSrc('https://cdn.example.com/photo.png', { a: 'b' })).toBeNull();
    expect(await fetchRecoloredSvgSrc('https://cdn.example.com/logo2.svg', {})).toBeNull();
  });
});
