// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CanvasElement } from '../../lib/canvasModel';

vi.mock('../EChartPreview', () => ({
  EChartPreview: () => {
    throw new Error('bad chart option');
  },
}));

const chart = {
  id: 'chart-1',
  type: 'chart',
  chartType: 'bar',
  name: 'Broken chart',
  x: 10,
  y: 20,
  width: 300,
  height: 200,
  rotation: 0,
  data: { categories: [], series: [] },
} as unknown as CanvasElement;

describe('CanvasElementView error boundary', () => {
  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    // React logs the caught error; keep the test output readable.
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders a placeholder instead of tearing down the slide when an element throws', async () => {
    const { CanvasElementView } = await import('./CanvasElementView');
    const container = globalThis.document.createElement('div');
    globalThis.document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <div>
          <span>sibling</span>
          <CanvasElementView
            element={chart}
            isSelected={false}
            onPointerDown={() => {}}
            onPointerMove={() => {}}
            onPointerUp={() => {}}
            onSelect={() => {}}
            zIndex={1}
          />
        </div>,
      );
    });

    expect(container.textContent).toContain('sibling');
    expect(container.textContent).toContain('chart unavailable');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
