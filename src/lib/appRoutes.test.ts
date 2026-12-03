import { describe, expect, it } from 'vitest';
import * as routes from './appRoutes';

describe('application routes', () => {
  it('exposes dedicated public, projects, compose, and charts paths', () => {
    expect(routes).toMatchObject({
      CHARTS_ROUTE: '/charts',
      CREATE_ROUTE: '/compose',
      HOME_ROUTE: '/',
      PRIVACY_ROUTE: '/privacy',
      PROJECTS_ROUTE: '/projects',
      TERMS_ROUTE: '/terms',
    });
  });

  it('recognizes protected top-level routes', () => {
    const isProtectedRoute = Reflect.get(routes, 'isProtectedRoute');

    expect(typeof isProtectedRoute).toBe('function');
    expect(isProtectedRoute('/')).toBe(false);
    expect(isProtectedRoute('/terms')).toBe(false);
    expect(isProtectedRoute('/privacy')).toBe(false);
    expect(isProtectedRoute('/compose')).toBe(true);
    expect(isProtectedRoute('/projects')).toBe(true);
    expect(isProtectedRoute('/charts')).toBe(true);
    expect(isProtectedRoute('/canvas/example')).toBe(true);
  });

  it('treats /s/:token as a public share route', () => {
    expect(routes.SHARE_ROUTE_PREFIX).toBe('/s/');
    expect(routes.isShareRoute('/s/abc')).toBe(true);
    expect(routes.isShareRoute('/canvas/abc')).toBe(false);
    expect(routes.isProtectedRoute('/s/abc')).toBe(false);
    expect(routes.getShareTokenFromPath('/s/abc%2Fdef')).toBe('abc/def');
    expect(routes.getShareTokenFromPath('/projects')).toBeNull();
  });

  it('discards the prerendered homepage on SPA routes such as share links', () => {
    expect(routes.shouldDiscardPrerenderedHome('/')).toBe(false);
    expect(routes.shouldDiscardPrerenderedHome('/terms')).toBe(false);
    expect(routes.shouldDiscardPrerenderedHome('/privacy')).toBe(false);
    expect(routes.shouldDiscardPrerenderedHome('/s/abc')).toBe(true);
    expect(routes.shouldDiscardPrerenderedHome('/projects')).toBe(true);
  });

  it('stores and consumes a protected destination across OAuth redirects', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      removeItem: (key: string) => values.delete(key),
      setItem: (key: string, value: string) => values.set(key, value),
    };
    const storeProtectedDestination = Reflect.get(routes, 'storeProtectedDestination');
    const takeProtectedDestination = Reflect.get(routes, 'takeProtectedDestination');

    expect(typeof storeProtectedDestination).toBe('function');
    expect(typeof takeProtectedDestination).toBe('function');
    storeProtectedDestination(storage, 'blank-canvas');
    expect(takeProtectedDestination(storage)).toBe('blank-canvas');
    expect(takeProtectedDestination(storage)).toBeNull();
  });
});
