import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Background / Shapes / Icons / Emoji must not show the right-panel AI Assistant tab.
 */
describe('CanvasPage AI assistant visibility', () => {
  const source = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), 'CanvasPage.tsx'),
    'utf8',
  );

  it('gates the AI Assistant tab with shouldShowAiAssistantForElement', () => {
    expect(source).toContain('shouldShowAiAssistantForElement');
    expect(source).toMatch(/const showAiAssistant = shouldShowAiAssistantForElement/);
    expect(source).toMatch(
      /\{showAiAssistant \? \([\s\S]*AI Assistant[\s\S]*\) : null\}/,
    );
    expect(source).toMatch(
      /showAiAssistant && rightPanelTab === 'assistant'/,
    );
  });
});
