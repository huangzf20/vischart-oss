// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CanvasElement } from '../../lib/canvasModel';

const artwork = `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80">
  <rect fill="#fcea2b" width="80" height="80"/>
</svg>`;

function svgImage(overrides: Record<string, unknown>): CanvasElement {
  return {
    id: 'image-1',
    type: 'image',
    name: 'Logo',
    alt: 'Logo',
    fit: 'cover',
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    rotation: 0,
    ...overrides,
  } as unknown as CanvasElement;
}

async function renderElement(element: CanvasElement, displaySrc: string) {
  const { CanvasElementView } = await import('./CanvasElementView');
  const container = globalThis.document.createElement('div');
  globalThis.document.body.append(container);
  const root = createRoot(container);

  await act(async () => {
    root.render(
      <CanvasElementView
        displaySrc={displaySrc}
        element={element}
        isSelected={false}
        onPointerDown={() => {}}
        onPointerMove={() => {}}
        onPointerUp={() => {}}
        onSelect={() => {}}
        zIndex={1}
      />,
    );
  });

  return container;
}

describe('CanvasElementView SVG recoloring', () => {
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

  it('paints the element colorMap onto the SVG without changing its src', async () => {
    const element = svgImage({
      src: 'asset:user-assets/user/mark.svg',
      colorMap: { '#fcea2b': '#112233' },
    });
    const container = await renderElement(
      element,
      'https://cdn.example.com/recolor-canvas.svg',
    );

    const layer = container.querySelector('[role="img"] > div') as HTMLElement;
    const background = layer.style.backgroundImage || layer.style.background;
    expect(decodeURIComponent(background)).toContain('#112233');
    expect(decodeURIComponent(background)).not.toContain('#fcea2b');
    // Recoloring is a paint-time swap: the stored source is untouched.
    expect((element as unknown as { src: string }).src).toBe('asset:user-assets/user/mark.svg');
    // A recolored data URL must not flip a storage SVG into contain-fitting.
    expect(layer.style.backgroundSize).toBe('cover');
  });

  it('paints the original URL when the element has no color edits', async () => {
    const container = await renderElement(
      svgImage({ src: 'asset:user-assets/user/plain.svg' }),
      'https://cdn.example.com/plain-canvas.svg',
    );

    const layer = container.querySelector('[role="img"] > div') as HTMLElement;
    expect(layer.style.backgroundImage).toContain('https://cdn.example.com/plain-canvas.svg');
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
