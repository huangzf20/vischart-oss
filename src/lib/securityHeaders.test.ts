import { describe, expect, it } from 'vitest';
import { buildContentSecurityPolicy, buildSecurityHeaders } from './securityHeaders';

const SUPABASE_URL = 'https://abcdef.supabase.co';

function directive(policy: string, name: string): string {
  const found = policy
    .split(';')
    .map((part) => part.trim())
    .find((part) => part === name || part.startsWith(`${name} `));
  return found ?? '';
}

describe('buildContentSecurityPolicy', () => {
  it('allows only same-origin scripts', () => {
    expect(directive(buildContentSecurityPolicy(SUPABASE_URL), 'script-src')).toBe(
      "script-src 'self'",
    );
  });

  it('lets the browser reach Supabase over https and websockets', () => {
    const connect = directive(buildContentSecurityPolicy(SUPABASE_URL), 'connect-src');
    expect(connect).toContain('https://abcdef.supabase.co');
    expect(connect).toContain('wss://abcdef.supabase.co');
  });

  it('keeps the origins the canvas loads directly', () => {
    const policy = buildContentSecurityPolicy(SUPABASE_URL);
    expect(directive(policy, 'connect-src')).toContain('https://api.iconify.design');
    expect(directive(policy, 'style-src')).toContain('https://fonts.googleapis.com');
    expect(directive(policy, 'font-src')).toContain('https://fonts.gstatic.com');
    // Canvas elements are styled with the style attribute.
    expect(directive(policy, 'style-src')).toContain("'unsafe-inline'");
  });

  it('blocks plugins and framing', () => {
    const policy = buildContentSecurityPolicy(SUPABASE_URL);
    expect(directive(policy, 'object-src')).toBe("object-src 'none'");
    expect(directive(policy, 'frame-ancestors')).toBe("frame-ancestors 'none'");
  });

  it('still produces a valid policy when the Supabase URL is missing', () => {
    const policy = buildContentSecurityPolicy('');
    expect(directive(policy, 'connect-src')).toBe(
      "connect-src 'self' data: blob: https://api.iconify.design https://fonts.googleapis.com https://fonts.gstatic.com https://images.unsplash.com",
    );
  });
});

describe('buildSecurityHeaders', () => {
  it('ships the policy alongside the other hardening headers', () => {
    expect(Object.keys(buildSecurityHeaders(SUPABASE_URL)).sort()).toEqual([
      'content-security-policy',
      'permissions-policy',
      'referrer-policy',
      'x-content-type-options',
      'x-frame-options',
    ]);
  });
});
