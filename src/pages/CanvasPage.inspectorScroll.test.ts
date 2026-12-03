import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Properties panel scroll must reset to top when the selected canvas object
 * changes (switch element / add new / clear selection → artboard).
 */
describe('CanvasPage properties panel scroll reset', () => {
  const source = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), 'CanvasPage.tsx'),
    'utf8',
  );

  it('resets inspectorPanelBody scrollTop when primary selection changes', () => {
    expect(source).toMatch(/inspectorPanelBodyRef/);
    expect(source).toMatch(
      /inspectorPanelBodyRef\.current[\s\S]*?scrollTop\s*=\s*0/,
    );
    expect(source).toMatch(
      /useEffect\(\(\)\s*=>\s*\{[\s\S]*?inspectorPanelBodyRef[\s\S]*?\},\s*\[primarySelectedElementId\]\)/,
    );
    expect(source).toMatch(
      /className=\{styles\.inspectorPanelBody\}[\s\S]*?ref=\{inspectorPanelBodyRef\}|ref=\{inspectorPanelBodyRef\}[\s\S]*?className=\{styles\.inspectorPanelBody\}/,
    );
  });
});
