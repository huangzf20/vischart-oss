/** Site-wide SEO / GEO constants for vischart. Author: Mike */

export const SITE_URL = 'https://vischart.com';
export const SITE_NAME = 'vischart';
export const SITE_TAGLINE = 'Turn Data into Stories';
/** ~55–60 chars, primary keyword + brand */
export const SITE_TITLE = 'Free Data Visualization Canvas | Charts & Maps — vischart';
/** ~150–160 chars, keyword-led, compelling CTA facts */
export const SITE_DESCRIPTION =
  'Create charts, maps, posters, presentations, and so on in a free browser canvas. Editable visual stories—50+ chart types; AI generation is paid.';
export const SITE_OG_IMAGE = `${SITE_URL}/og.jpg`;
/** Square brand mark (matches topbar logo) for favicon / schema logo. */
export const SITE_LOGO = `${SITE_URL}/favicon.svg`;
export const SITE_TWITTER_HANDLE = '@vischart_canvas';
export const SITE_SUPPORT_EMAIL = 'support@vischart.com';
/** Shown on Terms of Service and Privacy Policy. Author: Mike */
export const LEGAL_EFFECTIVE_DATE = 'November 10, 2026';
export const LEGAL_VERSION = { terms: '1.3', privacy: '1.2' };
/** Official registered name is Chinese; English is a convenience translation (not on the business license). */
export const SITE_LEGAL_NAME_ZH = '苏州卖房宝科技有限公司';
export const SITE_LEGAL_NAME_EN = 'Suzhou Maifangbao Technology Co., Ltd.';
/** English rendering of the entity name for site metadata and display. */
export const SITE_LEGAL_ENTITY = SITE_LEGAL_NAME_EN;
export const SITE_LEGAL_ADDRESS_ZH = '苏州市姑苏区盘胥路859号D-2单元1-E50室';
export const SITE_LEGAL_ADDRESS_EN =
  'Room 1-E50, Unit D-2, No. 859 Panxu Road, Gusu District, Suzhou, Jiangsu, China';
export const SITE_GOVERNING_LAW = "the laws of the People's Republic of China";
export const SITE_KEYWORDS = [
  'data visualization canvas',
  'free chart maker',
  'interactive maps',
  'AI data poster',
  'data storytelling',
  'browser canvas charts',
].join(', ');

/** Answer-first blurb for GEO extractability (visible on homepage). */
export const SITE_ANSWER_FIRST =
  'Vischart is a free data visualization canvas—turn datasets into charts, maps, posters, presentations, and so on.';

export const SITE_STATS = [
  { value: '100%', label: 'free canvas workspace' },
  { value: '50+', label: 'chart types including maps' },
  { value: '100k+', label: 'free assets and growing' },
] as const;

export type SiteFaq = {
  question: string;
  answer: string;
};

export const SITE_FAQS: SiteFaq[] = [
  {
    question: 'What is vischart?',
    answer:
      'vischart is a free data visualization canvas for the browser. It turns datasets into charts, maps, posters, presentations, and so on in one workspace. Teams use it for data storytelling when they need editable visuals—not flattened screenshots.',
  },
  {
    question: 'Is vischart free?',
    answer:
      'Yes. 100% of the canvas workspace is free, including charts, maps, templates, images, and fonts. AI poster generation is a paid add-on, so you can design freely and only pay when you use AI.',
  },
  {
    question: 'How is vischart different from Canva or a generic design tool?',
    answer:
      'vischart is built around data. Charts and maps stay editable and bound to your numbers, so a change in the dataset updates the visual story. Generic design tools typically treat charts as static images you redraw by hand.',
  },
  {
    question: 'Does vischart support maps and geographic charts?',
    answer:
      'Yes. Alongside 50+ chart types—bars, lines, pies, and more—vischart includes geographic map views so regional context stays visible next to the rest of your story.',
  },
  {
    question: 'How does AI poster generation work?',
    answer:
      'Upload a dataset, describe the audience, and vischart generates an editable poster on the canvas—not a flattened PNG. You keep refining layout, charts, and copy after generation.',
  },
  {
    question: 'How do I get started with vischart?',
    answer:
      'Open the free canvas at vischart.com, drop in a chart or map, and export when ready. For AI posters, go to Compose, upload data, and describe the story you want.',
  },
];

export const SITE_COMPARISON_ROWS = [
  {
    capability: 'Charts stay linked to data',
    vischart: 'Yes — editable and live',
    designTool: 'Often static images',
  },
  {
    capability: 'Geographic maps',
    vischart: 'Built in with 50+ chart types',
    designTool: 'Usually separate plugins',
  },
  {
    capability: 'Canvas price',
    vischart: 'Free',
    designTool: 'Often subscription-gated',
  },
  {
    capability: 'AI output',
    vischart: 'Editable poster on canvas',
    designTool: 'Often flattened graphics',
  },
] as const;

export function absoluteUrl(pathname = '/') {
  const path = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return path === '/' ? `${SITE_URL}/` : `${SITE_URL}${path}`;
}

export function buildOrganizationJsonLd() {
  return {
    '@type': 'Organization',
    '@id': `${SITE_URL}/#organization`,
    name: SITE_NAME,
    url: absoluteUrl('/'),
    description: SITE_DESCRIPTION,
    logo: SITE_LOGO,
    foundingDate: '2026',
  };
}

export function buildWebsiteJsonLd() {
  return {
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    name: SITE_NAME,
    url: absoluteUrl('/'),
    description: SITE_DESCRIPTION,
    inLanguage: 'en-US',
    publisher: { '@id': `${SITE_URL}/#organization` },
  };
}

export function buildWebPageJsonLd() {
  return {
    '@type': 'WebPage',
    '@id': `${SITE_URL}/#webpage`,
    url: absoluteUrl('/'),
    name: SITE_TITLE,
    description: SITE_DESCRIPTION,
    inLanguage: 'en-US',
    isPartOf: { '@id': `${SITE_URL}/#website` },
    about: { '@id': `${SITE_URL}/#software` },
    primaryImageOfPage: SITE_OG_IMAGE,
    speakable: {
      '@type': 'SpeakableSpecification',
      cssSelector: ['[data-seo-answer]', 'h1', '#home-faq-heading'],
    },
  };
}

export function buildSoftwareApplicationJsonLd() {
  return {
    '@type': 'SoftwareApplication',
    '@id': `${SITE_URL}/#software`,
    name: SITE_NAME,
    applicationCategory: 'DesignApplication',
    applicationSubCategory: 'DataVisualizationApplication',
    operatingSystem: 'Web',
    url: absoluteUrl('/'),
    description: SITE_DESCRIPTION,
    featureList: [
      'Free browser canvas',
      '50+ chart types',
      'Geographic maps',
      'AI data poster generation',
      'Templates, images, and fonts',
    ],
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
      description: 'Free canvas workspace. AI generation is paid.',
    },
    publisher: { '@id': `${SITE_URL}/#organization` },
  };
}

export function buildFaqPageJsonLd() {
  return {
    '@type': 'FAQPage',
    '@id': `${SITE_URL}/#faq`,
    mainEntity: SITE_FAQS.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  };
}

export function buildHowToJsonLd() {
  return {
    '@type': 'HowTo',
    '@id': `${SITE_URL}/#howto`,
    name: 'How to create a data story with vischart',
    description:
      'Build charts, maps, posters, presentations, and so on—or AI posters—from a dataset in the free vischart canvas.',
    totalTime: 'PT10M',
    step: [
      {
        '@type': 'HowToStep',
        position: 1,
        name: 'Open the free canvas',
        text: 'Go to vischart.com and open the free browser canvas.',
      },
      {
        '@type': 'HowToStep',
        position: 2,
        name: 'Add charts or maps',
        text: 'Insert from 50+ chart types, including geographic maps, and bind your data.',
      },
      {
        '@type': 'HowToStep',
        position: 3,
        name: 'Optional: generate with AI',
        text: 'Upload a dataset in Compose and generate an editable data poster on the canvas.',
      },
      {
        '@type': 'HowToStep',
        position: 4,
        name: 'Export your story',
        text: 'Refine layout and export when the visual story is ready.',
      },
    ],
  };
}

export function buildHomeJsonLdGraph() {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      buildOrganizationJsonLd(),
      buildWebsiteJsonLd(),
      buildWebPageJsonLd(),
      buildSoftwareApplicationJsonLd(),
      buildFaqPageJsonLd(),
      buildHowToJsonLd(),
    ],
  };
}

export function serializeJsonLd(data: unknown) {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
