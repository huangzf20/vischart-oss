// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CanvasElementPatch, ImageElement } from '../../lib/canvasModel';

const artwork = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">
  <rect fill="#fcea2b" width="10" height="10"/>
  <circle cx="5" cy="5" r="2" fill="currentColor"/>
</svg>`;

const element = {
  id: 'image-1',
  type: 'image',
  name: 'Mark',
  alt: 'Mark',
  fit: 'cover',
  x: 0,
  y: 0,
  width: 50,
  height: 50,
  rotation: 0,
  src: 'asset:user-assets/user/fields.svg',
  colorMap: { '#fcea2b': '#112233' },
} as unknown as ImageElement;

describe('SvgColorFields', () => {
  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, text: async () => artwork })),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('lists one swatch per source color and resets the whole map', async () => {
    const { SvgColorFields } = await import('./SvgColorFields');
    const patches: CanvasElementPatch[] = [];
    const container = globalThis.document.createElement('div');
    globalThis.document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <SvgColorFields
          colorLabel="SVG color"
          element={element}
          onChange={(patch) => patches.push(patch)}
          resettable
          src="https://cdn.example.com/fields.svg"
        />,
      );
    });

    const labels = [...container.querySelectorAll('[aria-label]')].map((node) =>
      node.getAttribute('aria-label'),
    );
    expect(labels).toContain('SVG color (currentColor)');
    expect(labels).toContain('SVG color #fcea2b');

    const reset = [...container.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Reset colors'),
    );
    await act(async () => {
      reset?.click();
    });
    expect(patches).toEqual([{ color: undefined, colorMap: undefined }]);
  });

  it('collapses long palettes to 3 rows and expands on click', async () => {
    const fills = Array.from({ length: 20 }, (_, index) => {
      const hex = (index + 1).toString(16).padStart(6, '0');
      return `#${hex}`;
    });
    const manyColorArtwork = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 1">${fills
      .map((fill, index) => `<rect fill="${fill}" height="1" width="1" x="${index}" />`)
      .join('')}</svg>`;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, text: async () => manyColorArtwork })),
    );

    const { SvgColorFields } = await import('./SvgColorFields');
    const container = globalThis.document.createElement('div');
    globalThis.document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <SvgColorFields
          colorLabel="SVG color"
          element={element}
          onChange={() => {}}
          src="https://cdn.example.com/city.svg"
        />,
      );
    });

    const swatchLabels = () =>
      [...container.querySelectorAll('[aria-label]')].map((node) =>
        node.getAttribute('aria-label'),
      );

    expect(swatchLabels()).toHaveLength(18);
    const showAll = [...container.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Show all (20)'),
    );
    expect(showAll).toBeTruthy();

    await act(async () => {
      showAll?.click();
    });
    expect(swatchLabels()).toHaveLength(20);
    expect(
      [...container.querySelectorAll('button')].some((button) =>
        button.textContent?.includes('Show less'),
      ),
    ).toBe(true);
  });
});

describe('ElementInspector SVG wiring', () => {
  // happy-dom rewrites `import.meta.url`, so read from the project root.
  const source = readFileSync('src/components/canvas/ElementInspector.tsx', 'utf8');

  it('offers colors for SVG images alongside the regular image styling', () => {
    expect(source).toMatch(/isSvgImageSrc\(element\.src\)/);
    expect(source).toMatch(/<p>SVG Colors<\/p>/);
    expect(source).toMatch(/src=\{displaySrc \?\? element\.src\}/);
    // Library icons keep their own editor.
    expect(source).toMatch(/isCanvasIconSrc\(element\.src\)/);
  });
});
