import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('AiAssistantPanel text rewrite', () => {
  const dir = dirname(fileURLToPath(import.meta.url));
  const panelSource = readFileSync(join(dir, 'AiAssistantPanel.tsx'), 'utf8');
  const suggestionsSource = readFileSync(join(dir, 'canvasToolPanelContent.ts'), 'utf8');

  it('rewrites selected text through rewriteUserText and onReplaceText', () => {
    expect(panelSource).toMatch(/rewriteUserText/);
    expect(panelSource).toMatch(/onReplaceText/);
    expect(panelSource).toMatch(/currentStyle/);
    expect(panelSource).toMatch(/element\?\.type === ['"]text['"]|element\.type === ['"]text['"]/);
    expect(panelSource).toMatch(/maxLength=\{(?:AI_TEXT_REWRITE_MAX_CHARS|500|maxPromptChars)\}/);
  });

  it('limits the text prompt input to 500 characters (chart target uses its own 5000 cap)', () => {
    expect(panelSource).toMatch(/maxLength=\{(?:AI_TEXT_REWRITE_MAX_CHARS|500|maxPromptChars)\}/);
    expect(panelSource).toMatch(
      /isChartTarget\s*\?\s*AI_CHART_ASSISTANT_MAX_PROMPT_CHARS\s*:\s*AI_TEXT_REWRITE_MAX_CHARS/,
    );
  });

  it('uses marketing, warmer, and artistic typography suggestion chips', () => {
    expect(suggestionsSource).toContain('Rewrite as marketing copy');
    expect(suggestionsSource).toContain('Make it warmer and friendlier');
    expect(suggestionsSource).toContain('Make it bold display typography');
    expect(suggestionsSource).toContain('Arc it like a vintage sign');
    expect(suggestionsSource).not.toContain('Increase font size');
  });
});
