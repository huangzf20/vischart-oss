import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const legalPageUrl = new URL('./LegalPage.tsx', import.meta.url);
const legalPageSource = existsSync(legalPageUrl) ? readFileSync(legalPageUrl, 'utf8') : '';

describe('LegalPage', () => {
  it('is a text document without a home back-button topbar', () => {
    expect(legalPageSource).toContain('legalDoc.title');
    expect(legalPageSource).toContain('LEGAL_EFFECTIVE_DATE');
    expect(legalPageSource).toContain('SITE_SUPPORT_EMAIL');
    expect(legalPageSource).not.toContain('AppTopbar');
    expect(legalPageSource).not.toContain('Go to home');
    expect(legalPageSource).not.toContain('onGoHome');
  });
});
