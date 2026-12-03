// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { IconAssetSearch } from './IconAssetSearch';

afterEach(() => vi.unstubAllGlobals());

it('renders collection and icon previews from JSON while preserving the inserted icon identity', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('IntersectionObserver', undefined);
  vi.stubGlobal('fetch', async (input: string | URL) => {
    const url = new URL(input);
    if (url.pathname === '/collections') return Response.json({
      'test-picker': { name: 'Test Icons', total: 1, samples: ['air'] },
    });
    if (url.pathname === '/collection') return Response.json({
      prefix: 'test-picker', uncategorized: ['air'],
    });
    if (url.pathname === '/test-picker.json') return Response.json({
      prefix: 'test-picker', width: 24, height: 24,
      icons: { air: { body: '<path stroke="currentColor" d="M3 8h7" />' } },
    });
    return new Response('', { status: 429 });
  });
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  const inserted: unknown[] = [];
  try {
    await act(async () => root.render(<IconAssetSearch onInsertImage={(icon) => inserted.push(icon)} />));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
    const preview = container.querySelector('img')!;
    expect(preview?.src).toMatch(/^data:image\/svg\+xml/);
    expect(decodeURIComponent(preview.src)).toContain('<path');

    await act(async () => container.querySelector<HTMLButtonElement>('button[title="Test Icons (1)"]')!.click());
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
    expect(container.querySelector('img')?.src).toMatch(/^data:image\/svg\+xml/);
    await act(async () => container.querySelector<HTMLButtonElement>('button[title="test-picker:air"]')!.click());
    expect(inserted).toEqual([expect.objectContaining({
      src: 'https://api.iconify.design/test-picker/air.svg', alt: 'air', fit: 'contain',
    })]);
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});
