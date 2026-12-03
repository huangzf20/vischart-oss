import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Left tool panel scroll must reset to top when switching tools
 * (chart / text / shape / … share one overflow container).
 */
describe('LeftToolPanel scroll reset', () => {
  const source = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), 'LeftToolPanel.tsx'),
    'utf8',
  );

  it('resets content scrollTop when activeTool changes', () => {
    expect(source).toMatch(/contentRef/);
    expect(source).toMatch(/contentRef\.current[\s\S]*?scrollTop\s*=\s*0/);
    expect(source).toMatch(
      /useEffect\(\(\)\s*=>\s*\{[\s\S]*?contentRef[\s\S]*?\},\s*\[activeTool\]\)/,
    );
    expect(source).toMatch(
      /className=\{styles\.content\}[\s\S]*?ref=\{contentRef\}|ref=\{contentRef\}[\s\S]*?className=\{styles\.content\}/,
    );
  });
});
