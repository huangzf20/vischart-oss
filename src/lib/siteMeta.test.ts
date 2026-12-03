import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  SITE_ANSWER_FIRST,
  SITE_DESCRIPTION,
  SITE_FAQS,
  SITE_LOGO,
  SITE_NAME,
  SITE_OG_IMAGE,
  SITE_TITLE,
  SITE_URL,
  absoluteUrl,
  buildHomeJsonLdGraph,
  serializeJsonLd,
} from './siteMeta';

describe('siteMeta', () => {
  it('uses keyword-led title and description within SEO length targets', () => {
    expect(SITE_NAME).toBe('vischart');
    expect(SITE_URL).toBe('https://vischart.com');
    expect(SITE_TITLE.toLowerCase()).toContain('data visualization');
    expect(SITE_TITLE).toContain(SITE_NAME);
    expect(SITE_TITLE.length).toBeGreaterThanOrEqual(50);
    expect(SITE_TITLE.length).toBeLessThanOrEqual(65);
    expect(SITE_DESCRIPTION.length).toBeGreaterThanOrEqual(140);
    expect(SITE_DESCRIPTION.length).toBeLessThanOrEqual(165);
    expect(SITE_ANSWER_FIRST.toLowerCase()).toContain('free data visualization canvas');
    expect(SITE_ANSWER_FIRST.toLowerCase()).toContain('and so on');
    expect(SITE_DESCRIPTION.toLowerCase()).toContain('and so on');
    expect(absoluteUrl('/')).toBe('https://vischart.com/');
  });

  it('exposes FAQ copy suitable for GEO citation', () => {
    expect(SITE_FAQS.length).toBeGreaterThanOrEqual(5);
    for (const faq of SITE_FAQS) {
      expect(faq.question.endsWith('?')).toBe(true);
      expect(faq.answer.length).toBeGreaterThan(40);
    }
  });

  it('builds a JSON-LD graph with Organization, WebPage, FAQ, and HowTo', () => {
    const graph = buildHomeJsonLdGraph();
    const types = graph['@graph'].map((node: { '@type': string }) => node['@type']);
    expect(types).toEqual([
      'Organization',
      'WebSite',
      'WebPage',
      'SoftwareApplication',
      'FAQPage',
      'HowTo',
    ]);
    const org = graph['@graph'][0] as { logo?: string };
    expect(org.logo).toBe(SITE_LOGO);
    expect(SITE_LOGO).toBe('https://vischart.com/favicon.svg');
    expect(serializeJsonLd(graph)).not.toContain('<');
  });
});

describe('index.html SEO head', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');

  it('includes canonical, description, Open Graph, and JSON-LD', () => {
    expect(html).toContain(`<title>${SITE_TITLE}</title>`);
    expect(html).toContain(`content="${SITE_DESCRIPTION}"`);
    expect(html).toContain('rel="canonical" href="https://vischart.com/"');
    expect(html).toContain(`property="og:image" content="${SITE_OG_IMAGE}"`);
    expect(html).toContain('application/ld+json');
    expect(html).toContain('"@type":"FAQPage"');
    expect(html).toContain('"@type":"HowTo"');
  });

  it('uses the brand mark as site icons', () => {
    expect(html).toContain('rel="icon" href="/favicon.svg" type="image/svg+xml"');
    expect(html).toContain('rel="icon" href="/favicon.ico" sizes="any"');
    expect(html).toContain('rel="apple-touch-icon" href="/apple-touch-icon.png"');
  });
});

describe('GEO crawl assets', () => {
  it('allows major AI bots in robots.txt', () => {
    const robots = readFileSync(new URL('../../public/robots.txt', import.meta.url), 'utf8');
    for (const bot of ['GPTBot', 'PerplexityBot', 'ClaudeBot', 'ChatGPT-User', 'Bingbot']) {
      expect(robots).toContain(bot);
    }
  });

  it('ships an llms.txt for AI citation guidance', () => {
    const llms = readFileSync(new URL('../../public/llms.txt', import.meta.url), 'utf8');
    expect(llms.toLowerCase()).toContain('vischart');
    expect(llms.toLowerCase()).toContain('data visualization');
    expect(llms).toContain('https://vischart.com/terms');
    expect(llms).toContain('https://vischart.com/privacy');
  });

  it('lists legal pages in the sitemap', () => {
    const sitemap = readFileSync(new URL('../../public/sitemap.xml', import.meta.url), 'utf8');
    expect(sitemap).toContain('https://vischart.com/terms');
    expect(sitemap).toContain('https://vischart.com/privacy');
  });
});
