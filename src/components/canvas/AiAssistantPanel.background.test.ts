import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * With nothing selected, AI Assistant should target the slide background,
 * not ask the user to pick a canvas object.
 */
describe('AiAssistantPanel background mode', () => {
  const source = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), 'AiAssistantPanel.tsx'),
    'utf8',
  );

  it('does not show the select-element empty state', () => {
    expect(source).not.toContain(
      'Select a chart, text, image, or shape on the canvas to start editing with AI.',
    );
  });

  it('offers background editing when no element is selected', () => {
    expect(source).toMatch(/current background|slide background|background/i);
    expect(source).toContain('assistantSuggestions.background');
  });
});
