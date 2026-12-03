import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const layerInspectorSource = readFileSync(new URL('./LayerInspector.tsx', import.meta.url), 'utf8');

describe('LayerInspector layout', () => {
  it('renders layer rows directly without an inner Layers section wrapper', () => {
    expect(layerInspectorSource).not.toContain('className={styles.section}');
    expect(layerInspectorSource).not.toContain('<p>Layers</p>');
  });
});
