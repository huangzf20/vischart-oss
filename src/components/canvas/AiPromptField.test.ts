import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('AiPromptField source contract', () => {
  const dir = dirname(fileURLToPath(import.meta.url));
  const source = readFileSync(join(dir, 'AiPromptField.tsx'), 'utf8');
  const css = readFileSync(join(dir, 'AiPromptField.module.css'), 'utf8');

  it('renders an accessible optimize action inside the prompt field', () => {
    expect(source).toMatch(/WandSparkles/);
    expect(source).toMatch(/aria-label="Optimize prompt"/);
    expect(source).toMatch(/title="Optimize prompt"/);
    expect(source).toMatch(/onOptimize/);
  });

  it('disables optimization for short prompts and while busy', () => {
    expect(source).toMatch(/value\.trim\(\)\.length < AI_PROMPT_OPTIMIZE_MIN_CHARS/);
    expect(source).toMatch(/disabled \|\| optimizing/);
  });

  it('uses a yellow-white treatment without leaking button styles', () => {
    expect(css).toMatch(/#fff9db|#fff8cc|#fffbeb/);
    expect(css).toMatch(/appearance:\s*none/);
    expect(css).toMatch(/padding:\s*0/);
  });
});
