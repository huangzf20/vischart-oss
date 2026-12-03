/**
 * Response headers applied to every route by the Nitro route rules.
 *
 * The canvas injects third-party icon SVG with innerHTML and renders documents
 * that other people authored, so the CSP is the second line of defence behind
 * the sanitizer in canvasIconSvg.ts.
 *
 * Author: Mike
 */

/** Origins the browser talks to directly. Everything else goes through /api. */
const ICONIFY_ORIGIN = 'https://api.iconify.design';
const GOOGLE_FONTS_CSS_ORIGIN = 'https://fonts.googleapis.com';
const GOOGLE_FONTS_FILE_ORIGIN = 'https://fonts.gstatic.com';
const UNSPLASH_IMAGE_ORIGIN = 'https://images.unsplash.com';

function supabaseOrigins(supabaseUrl: string): string[] {
  try {
    const { origin, host } = new URL(supabaseUrl);
    return [origin, `wss://${host}`];
  } catch {
    return [];
  }
}

export function buildContentSecurityPolicy(supabaseUrl: string): string {
  const supabase = supabaseOrigins(supabaseUrl);

  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'base-uri': ["'self'"],
    'object-src': ["'none'"],
    'frame-src': ["'none'"],
    // Nothing in the product renders inside an iframe.
    'frame-ancestors': ["'none'"],
    'form-action': ["'self'"],
    // Every script is a bundled same-origin file; the only inline block is
    // JSON-LD, which browsers never execute.
    'script-src': ["'self'"],
    // Element style attributes are the canvas rendering model, so inline
    // styles cannot be dropped here.
    'style-src': ["'self'", "'unsafe-inline'", GOOGLE_FONTS_CSS_ORIGIN],
    'font-src': ["'self'", 'data:', 'blob:', GOOGLE_FONTS_FILE_ORIGIN, ...supabase],
    // Users paste image URLs from arbitrary hosts, so images stay open to https.
    'img-src': ["'self'", 'data:', 'blob:', 'https:'],
    'media-src': ["'self'", 'data:', 'blob:'],
    'worker-src': ["'self'", 'blob:'],
    'connect-src': [
      "'self'",
      'data:',
      'blob:',
      ICONIFY_ORIGIN,
      GOOGLE_FONTS_CSS_ORIGIN,
      GOOGLE_FONTS_FILE_ORIGIN,
      UNSPLASH_IMAGE_ORIGIN,
      ...supabase,
    ],
  };

  const serialized = Object.entries(directives).map(
    ([name, values]) => `${name} ${values.join(' ')}`,
  );
  serialized.push('upgrade-insecure-requests');
  return serialized.join('; ');
}

export function buildSecurityHeaders(supabaseUrl: string): Record<string, string> {
  return {
    'content-security-policy': buildContentSecurityPolicy(supabaseUrl),
    'referrer-policy': 'strict-origin-when-cross-origin',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'permissions-policy': 'camera=(), microphone=(), geolocation=(), browsing-topics=()',
  };
}
