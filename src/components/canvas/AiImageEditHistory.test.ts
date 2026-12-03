import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('AI image edit version history UI', () => {
  const dir = dirname(fileURLToPath(import.meta.url));
  const formSource = readFileSync(join(dir, 'AiImageEditForm.tsx'), 'utf8');
  const assistantSource = readFileSync(join(dir, 'AiAssistantPanel.tsx'), 'utf8');

  it('renders the version strip below Apply in the shared edit form', () => {
    expect(formSource).toMatch(/aria-label="Edit versions"/);
    expect(formSource).toMatch(/versions/);
    expect(formSource).toMatch(/onSelectVersion/);
    expect(formSource.indexOf('Applying…')).toBeLessThan(
      formSource.indexOf('aria-label="Edit versions"'),
    );
  });

  it('keeps frontend-only history in the assistant and switches the canvas on click', () => {
    expect(assistantSource).toMatch(/createOriginalEditVersion|appendEditVersion/);
    expect(assistantSource).toMatch(/onSelectVersion/);
    expect(assistantSource).not.toMatch(/listUserAssets|user_assets/);
  });
});
