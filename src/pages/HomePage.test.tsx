import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const homePageUrl = new URL('./HomePage.tsx', import.meta.url);
const homePageSource = existsSync(homePageUrl) ? readFileSync(homePageUrl, 'utf8') : '';

describe('HomePage messaging', () => {
  it('makes the free canvas the primary action without a pricing entry point', () => {
    expect(homePageSource).toContain('Turn Data');
    expect(homePageSource).toContain('Open the free canvas');
    expect(homePageSource).not.toContain('PRICING_ROUTE');
    expect(homePageSource).not.toContain('AI features are paid');
  });

  it('features AI posters, maps, charts, templates, images, and fonts', () => {
    expect(homePageSource).toContain('AI data posters');
    expect(homePageSource).toContain('50+ chart types—including maps');
    expect(homePageSource).toContain('A free library of templates, images, and fonts—and growing.');
    expect(homePageSource).toContain('Rich creative assets, always free.');
  });

  it('connects every protected navigation action to a supplied callback', () => {
    expect(homePageSource).toContain('onOpenCanvas');
    expect(homePageSource).toContain('onOpenCharts');
    expect(homePageSource).toContain('onOpenCompose');
    expect(homePageSource).toContain('onOpenProjects');
  });

  it('includes GEO answer-first copy, comparison, how-to, and FAQ', () => {
    expect(homePageSource).toContain('SITE_ANSWER_FIRST');
    expect(homePageSource).toContain('SITE_COMPARISON_ROWS');
    expect(homePageSource).toContain('home-howto-heading');
    expect(homePageSource).toContain('SITE_FAQS');
    expect(homePageSource).toContain('home-faq-heading');
    expect(homePageSource).toContain('faqSection');
    expect(homePageSource).toContain('Free data visualization canvas');
  });

  it('places Terms and Privacy beside the copyright and opens them in a new tab', () => {
    expect(homePageSource).toContain('footerBrand');
    expect(homePageSource).toContain('footerLegal');
    expect(homePageSource).toContain('TERMS_ROUTE');
    expect(homePageSource).toContain('PRIVACY_ROUTE');
    expect(homePageSource).toContain('Terms of Service');
    expect(homePageSource).toContain('Privacy Policy');
    expect(homePageSource).toContain('target="_blank"');
    expect(homePageSource).not.toContain(
      'FREE CANVAS FOR AI-ENHANCED CHARTS, MAPS, POSTERS, PRESENTATIONS, AND SO ON',
    );
  });

  it('puts the support email next to the X account in the footer', () => {
    expect(homePageSource).toContain('footerContact');
    expect(homePageSource).toContain('SITE_SUPPORT_EMAIL');
    expect(homePageSource).toContain('mailto:${SITE_SUPPORT_EMAIL}');
    expect(homePageSource).toContain('<Mail aria-hidden="true" size={14} />');
    expect(homePageSource).toContain('https://x.com/vischart_canvas');
  });
});
