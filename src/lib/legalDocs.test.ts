import { describe, expect, it } from 'vitest';
import {
  PRIVACY_DOCUMENT,
  TERMS_DOCUMENT,
  type LegalDocument,
} from './legalDocs';
import { SITE_LEGAL_NAME_EN, SITE_SUPPORT_EMAIL } from './siteMeta';
import { renderLegalMarkup } from '../prerender/legal';

function documentText(legalDoc: LegalDocument) {
  return legalDoc.sections
    .flatMap((section) => [
      section.heading,
      ...section.blocks.flatMap((block) => (block.type === 'p' ? [block.text] : block.items)),
    ])
    .join('\n');
}

describe('legal documents', () => {
  it('covers billing, refunds, and a contact email for payment-platform review', () => {
    const terms = documentText(TERMS_DOCUMENT).toLowerCase();
    expect(TERMS_DOCUMENT.title).toBe('Terms of Service');
    expect(terms).toContain('refund');
    expect(terms).toContain('credits');
    expect(terms).toContain('subscription');
    expect(terms).toContain('payment');
    expect(terms).toContain('chargeback');
    expect(terms).toContain(SITE_SUPPORT_EMAIL.toLowerCase());
    expect(terms).toContain(SITE_LEGAL_NAME_EN.toLowerCase());
    expect(terms).toContain("people's republic of china");
    expect(terms).toContain('suzhou');
    expect(terms).toContain('panxu road');
    expect(terms).not.toContain('trial');
    expect(terms).not.toContain('soft launch');
  });

  it('covers privacy, cookies, AI processors, and consumer rights', () => {
    const privacy = documentText(PRIVACY_DOCUMENT).toLowerCase();
    expect(PRIVACY_DOCUMENT.title).toBe('Privacy Policy');
    expect(privacy).toContain('cookie');
    expect(privacy).toContain('payment');
    expect(privacy).toContain('ai');
    expect(privacy).toContain('california');
    expect(privacy).toContain('gdpr');
    expect(privacy).toContain('delet');
    expect(privacy).toContain(SITE_SUPPORT_EMAIL);
    expect(privacy).toContain(SITE_LEGAL_NAME_EN.toLowerCase());
    expect(privacy).toContain('pipl');
    expect(privacy).not.toContain('trial');
  });

  it('prerenders the refund section and links to the privacy policy from the terms', () => {
    const html = renderLegalMarkup('terms');

    expect(html).toContain('id="refunds"');
    expect(html).toContain('href="/privacy">Privacy Policy</a>.</p>');
  });
});
