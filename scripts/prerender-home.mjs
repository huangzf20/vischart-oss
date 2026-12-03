/**
 * Post-build prerender for public pages.
 * Works with both local Nitro (`node-server`) and Vercel preset outputs.
 * Author: Mike
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { escapeForJsDoubleQuotedString, unescapeJsDoubleQuotedString } from './lib/jsString.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const RENDERER_CANDIDATES = [
  path.join(root, '.vercel/output/functions/__server.func/_chunks/renderer-template.mjs'),
  path.join(root, '.output/server/_chunks/renderer-template.mjs'),
];

const STATIC_INDEX_CANDIDATES = [
  path.join(root, '.vercel/output/static/index.html'),
  path.join(root, '.output/public/index.html'),
  path.join(root, 'dist/index.html'),
];

const RENDERER_HTML_RE =
  /new HTTPResponse\("([\s\S]*?)", \{ headers: \{ "content-type": "text\/html; charset=utf-8" \} \}\)/;

function firstExisting(paths) {
  return paths.find((candidate) => existsSync(candidate)) ?? null;
}

function extractRendererHtml(rendererSource) {
  const match = rendererSource.match(RENDERER_HTML_RE);
  if (!match) {
    throw new Error('Could not locate Nitro renderer HTML payload');
  }
  return unescapeJsDoubleQuotedString(match[1]);
}

function injectRootMarkup(html, markup) {
  if (!html.includes('id="root"')) {
    throw new Error('HTML is missing #root');
  }

  if (/<div id="root"\s*>[\s\S]*?<\/div>\s*<script/.test(html)) {
    return html.replace(
      /<div id="root"\s*>[\s\S]*?<\/div>(\s*<script)/,
      (_match, scriptStart) => `<div id="root">${markup}</div>${scriptStart}`,
    );
  }

  return html.replace(
    /<div id="root"\s*>[\s\S]*?<\/div>/,
    () => `<div id="root">${markup}</div>`,
  );
}

function injectJsonLd(html, jsonLd) {
  if (html.includes('id="site-json-ld"')) {
    return html.replace(
      /<script type="application\/ld\+json" id="site-json-ld">[\s\S]*?<\/script>/,
      `<script type="application/ld+json" id="site-json-ld">${jsonLd}</script>`,
    );
  }

  return html.replace(
    '</head>',
    `  <script type="application/ld+json" id="site-json-ld">${jsonLd}</script>\n  </head>`,
  );
}

function applyPageMeta(html, { title, description, url }) {
  return html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${title}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
      `<meta name="description" content="${description}" />`,
    )
    .replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/,
      `<link rel="canonical" href="${url}" />`,
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/,
      `<meta property="og:url" content="${url}" />`,
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
      `<meta property="og:title" content="${title}" />`,
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
      `<meta property="og:description" content="${description}" />`,
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/,
      `<meta name="twitter:title" content="${title}" />`,
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/,
      `<meta name="twitter:description" content="${description}" />`,
    );
}

function assertBalancedScripts(html, label) {
  const openTags = (html.match(/<script[\s>]/g) ?? []).length;
  const closeTags = (html.match(/<\/script>/g) ?? []).length;
  if (openTags !== closeTags) {
    throw new Error(
      `${label} has unbalanced script tags (${openTags} open, ${closeTags} closed). ` +
        'A leftover escape such as "<\\/script>" is the usual cause.',
    );
  }
}

function writeStaticCopies(relativeFile, html) {
  for (const staticIndexPath of STATIC_INDEX_CANDIDATES) {
    const outPath = path.join(path.dirname(staticIndexPath), relativeFile);
    mkdirSync(path.dirname(outPath), { recursive: true });
    writeFileSync(outPath, html);
    console.log(`[prerender] Wrote ${path.relative(root, outPath)}`);
  }
}

function patchNitroRenderer(rendererSource, htmlDocument) {
  const match = rendererSource.match(RENDERER_HTML_RE);
  if (!match) {
    throw new Error('Could not locate Nitro renderer HTML payload');
  }

  const escaped = escapeForJsDoubleQuotedString(htmlDocument);
  return rendererSource.replace(
    match[0],
    `new HTTPResponse("${escaped}", { headers: { "content-type": "text/html; charset=utf-8" } })`,
  );
}

async function main() {
  const nitroRendererPath = firstExisting(RENDERER_CANDIDATES);
  if (!nitroRendererPath) {
    throw new Error(
      `Missing Nitro renderer template. Looked in:\n${RENDERER_CANDIDATES.join('\n')}`,
    );
  }

  const vite = await createServer({
    root,
    mode: 'test',
    appType: 'custom',
    server: { middlewareMode: true },
  });

  try {
    const [{ renderHomeMarkup }, { renderLegalMarkup }, pricing, routes, meta, legalDocs] = await Promise.all([
      vite.ssrLoadModule('/src/prerender/home.tsx'),
      vite.ssrLoadModule('/src/prerender/legal.tsx'),
      vite.ssrLoadModule('/src/prerender/pricing.tsx'),
      vite.ssrLoadModule('/src/lib/appRoutes.ts'),
      vite.ssrLoadModule('/src/lib/siteMeta.ts'),
      vite.ssrLoadModule('/src/lib/legalDocs.ts'),
    ]);
    const {
      buildHomeJsonLdGraph,
      serializeJsonLd,
      SITE_NAME,
      SITE_SUPPORT_EMAIL,
      SITE_TITLE,
      SITE_DESCRIPTION,
      SITE_OG_IMAGE,
      SITE_KEYWORDS,
      SITE_URL,
      absoluteUrl,
    } = meta;
    const { TERMS_DOCUMENT, PRIVACY_DOCUMENT, legalDocumentTitle } = legalDocs;

    const rendererSource = readFileSync(nitroRendererPath, 'utf8');
    const shellHtml = extractRendererHtml(rendererSource);

    let html = injectRootMarkup(shellHtml, renderHomeMarkup());
    html = injectJsonLd(html, serializeJsonLd(buildHomeJsonLdGraph()));

    html = html
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${SITE_TITLE}</title>`)
      .replace(
        /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
        `<meta name="description" content="${SITE_DESCRIPTION}" />`,
      )
      .replace(
        /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
        `<meta property="og:title" content="${SITE_TITLE}" />`,
      )
      .replace(
        /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
        `<meta property="og:description" content="${SITE_DESCRIPTION}" />`,
      )
      .replace(
        /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/,
        `<meta property="og:image" content="${SITE_OG_IMAGE}" />`,
      )
      .replace(
        /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/,
        `<meta name="twitter:title" content="${SITE_TITLE}" />`,
      )
      .replace(
        /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/,
        `<meta name="twitter:description" content="${SITE_DESCRIPTION}" />`,
      )
      .replace(
        /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/,
        `<meta name="twitter:image" content="${SITE_OG_IMAGE}" />`,
      );

    if (!html.includes('name="keywords"')) {
      html = html.replace(
        '</title>',
        `</title>\n    <meta name="keywords" content="${SITE_KEYWORDS}" />`,
      );
    } else {
      html = html.replace(
        /<meta\s+name="keywords"\s+content="[^"]*"\s*\/?>/,
        `<meta name="keywords" content="${SITE_KEYWORDS}" />`,
      );
    }

    if (!html.includes(SITE_TITLE) || !html.includes('og:image') || !html.includes('data-homepage')) {
      throw new Error(
        'Prerendered HTML is missing expected SEO head or homepage content. ' +
          `title=${html.includes(SITE_TITLE)} og=${html.includes('og:image')} home=${html.includes('data-homepage')}`,
      );
    }

    if (!html.includes(SITE_NAME)) {
      throw new Error('Prerendered HTML is missing brand name');
    }

    assertBalancedScripts(html, 'Prerendered HTML');

    for (const staticIndexPath of STATIC_INDEX_CANDIDATES) {
      mkdirSync(path.dirname(staticIndexPath), { recursive: true });
      writeFileSync(staticIndexPath, html);
      console.log(`[prerender] Wrote ${path.relative(root, staticIndexPath)}`);
    }

    // Homepage markup is only for static `/`. SPA fallbacks (/s/*, /canvas/*, …)
    // must keep an empty #root or the marketing page flashes before React mounts.
    writeFileSync(nitroRendererPath, patchNitroRenderer(rendererSource, shellHtml));
    console.log(`[prerender] Patched ${path.relative(root, nitroRendererPath)}`);

    const publicPages = [
      ...[TERMS_DOCUMENT, PRIVACY_DOCUMENT].map((doc) => ({
        route: doc.route,
        title: legalDocumentTitle(doc.id),
        description: doc.description,
        markup: renderLegalMarkup(doc.id),
        requiredMarkup: [SITE_SUPPORT_EMAIL, `data-legal-page="${doc.id}"`],
      })),
      {
        route: routes.PRICING_ROUTE,
        title: pricing.PRICING_TITLE,
        description: pricing.PRICING_DESCRIPTION,
        markup: pricing.renderPricingMarkup(),
        requiredMarkup: ['data-pricing-page'],
      },
    ];

    for (const { route, title, description, markup, requiredMarkup } of publicPages) {
      const url = absoluteUrl(route);
      if (!requiredMarkup.every((marker) => markup.includes(marker))) {
        throw new Error(`Prerendered ${route} is missing expected content`);
      }
      let pageHtml = injectRootMarkup(shellHtml, markup);
      pageHtml = injectJsonLd(
        pageHtml,
        serializeJsonLd({
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: title,
          url,
          description,
          inLanguage: 'en-US',
          isPartOf: { '@id': `${SITE_URL}/#website` },
        }),
      );
      pageHtml = applyPageMeta(pageHtml, { title, description, url });
      assertBalancedScripts(pageHtml, `Prerendered ${route}`);
      writeStaticCopies(`${route.slice(1)}/index.html`, pageHtml);
    }
  } finally {
    await vite.close();
  }
}

main().catch((error) => {
  console.error('[prerender] Failed:', error);
  process.exitCode = 1;
});
