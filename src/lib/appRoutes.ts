import { sampleProjects, type WorkspaceProject } from './projectCatalog';

export const HOME_ROUTE = '/';
export const PROJECTS_ROUTE = '/projects';
export const CHARTS_ROUTE = '/charts';
export const CANVAS_ROUTE_PREFIX = '/canvas/';
export const SHARE_ROUTE_PREFIX = '/s/';
export const CREATE_ROUTE = '/compose';
export const TERMS_ROUTE = '/terms';
export const PRIVACY_ROUTE = '/privacy';
export const PRICING_ROUTE = '/pricing';
export const PRICING_SECTION_ID = 'pricing';
export const PRICING_LINK = `${HOME_ROUTE}#${PRICING_SECTION_ID}`;
export const REFUND_SECTION_ID = 'refunds';
export const REFUND_POLICY_ROUTE = `${TERMS_ROUTE}#${REFUND_SECTION_ID}`;
export const CONTENT_REPORT_SECTION_ID = 'report-ai-content';
export const CONTENT_REPORT_ROUTE = `${TERMS_ROUTE}#${CONTENT_REPORT_SECTION_ID}`;

export type ProtectedDestination = 'blank-canvas' | 'charts' | 'compose' | 'projects';

type ProtectedDestinationStorage = {
  getItem: (key: string) => string | null;
  removeItem: (key: string) => unknown;
  setItem: (key: string, value: string) => unknown;
};

const PROTECTED_DESTINATION_KEY = 'vischart:protected-destination';
const protectedDestinations = new Set<ProtectedDestination>([
  'blank-canvas',
  'charts',
  'compose',
  'projects',
]);

export function storeProtectedDestination(
  storage: ProtectedDestinationStorage,
  destination: ProtectedDestination,
) {
  storage.setItem(PROTECTED_DESTINATION_KEY, destination);
}

export function takeProtectedDestination(storage: ProtectedDestinationStorage) {
  const destination = storage.getItem(PROTECTED_DESTINATION_KEY);
  storage.removeItem(PROTECTED_DESTINATION_KEY);
  return protectedDestinations.has(destination as ProtectedDestination)
    ? (destination as ProtectedDestination)
    : null;
}

export function getCanvasProjectPath(projectId: string) {
  return `${CANVAS_ROUTE_PREFIX}${encodeURIComponent(projectId)}`;
}

export function isCanvasRoute(pathname: string) {
  return pathname.startsWith(CANVAS_ROUTE_PREFIX);
}

export function getSharePath(token: string) {
  return `${SHARE_ROUTE_PREFIX}${encodeURIComponent(token)}`;
}

export function isShareRoute(pathname: string) {
  return pathname.startsWith(SHARE_ROUTE_PREFIX) && pathname.length > SHARE_ROUTE_PREFIX.length;
}

export function getShareTokenFromPath(pathname: string): string | null {
  if (!isShareRoute(pathname)) {
    return null;
  }
  return decodeURIComponent(pathname.slice(SHARE_ROUTE_PREFIX.length));
}

export function isTermsRoute(pathname: string) {
  return pathname === TERMS_ROUTE;
}

export function isPrivacyRoute(pathname: string) {
  return pathname === PRIVACY_ROUTE;
}

export function isLegalRoute(pathname: string) {
  return isTermsRoute(pathname) || isPrivacyRoute(pathname);
}

export function isPricingRoute(pathname: string) {
  return pathname === PRICING_ROUTE || pathname === `${PRICING_ROUTE}/`;
}

/** Keep the markup on public pages with their own prerendered HTML. */
export function shouldDiscardPrerenderedHome(pathname: string) {
  return pathname !== HOME_ROUTE && !isLegalRoute(pathname) && !isPricingRoute(pathname);
}

export function isCreateRoute(pathname: string) {
  return pathname === CREATE_ROUTE;
}

export function isProjectsRoute(pathname: string) {
  return pathname === PROJECTS_ROUTE;
}

export function isChartsRoute(pathname: string) {
  return pathname === CHARTS_ROUTE;
}

/**
 * Routes that require a signed-in session.
 */
export function isProtectedRoute(pathname: string) {
  return (
    isCreateRoute(pathname) ||
    isProjectsRoute(pathname) ||
    isChartsRoute(pathname) ||
    isCanvasRoute(pathname)
  );
}

export function getCanvasProjectFromPath(
  pathname: string,
  projects: WorkspaceProject[] = sampleProjects,
) {
  if (!isCanvasRoute(pathname)) {
    return null;
  }

  const projectId = decodeURIComponent(pathname.slice(CANVAS_ROUTE_PREFIX.length));
  return projects.find((project) => project.id === projectId) ?? null;
}
