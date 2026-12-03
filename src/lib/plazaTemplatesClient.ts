import type { TemplateArtKind } from '../data/createTemplates';
import { authHeaders } from './apiAuth';
import type { CanvasDocument } from './canvasModel';
import {
  PROJECT_TYPE_LABELS,
  PROJECT_TYPES,
  type ProjectThumbnail,
  type ProjectType,
} from './projectCatalog';

/**
 * Client helpers for template plaza listing / document clone.
 * Author: Mike
 */

export type PlazaTypeFilter = 'all' | ProjectType;

export const PLAZA_TYPE_FILTER_OPTIONS: Array<{
  label: string;
  value: PlazaTypeFilter;
}> = [
  { label: 'All', value: 'all' },
  ...PROJECT_TYPES.map((type) => ({
    label: PROJECT_TYPE_LABELS[type],
    value: type,
  })),
];

export type PlazaTemplateItem = {
  id: string;
  name: string;
  type: ProjectType;
  accent: string;
  thumbnail: ProjectThumbnail;
  pageCount: number;
  previewUrl: string | null;
  sharedToPlazaAt: string | null;
  editedAt: string;
  authorName: string;
  aspectRatio: number;
  likeCount: number;
  likedByMe: boolean;
};

/** UI shape for compose gallery cards (plaza-backed). */
export type PlazaTemplateCard = {
  id: string;
  title: string;
  projectType: ProjectType;
  tag: string;
  kind: TemplateArtKind;
  accent: string;
  monogram: string;
  metric: string;
  thumbnail: ProjectThumbnail;
  previewUrl: string | null;
  pageCount: number;
  authorName: string;
  editedAt: string;
  editedAtLabel: string;
  aspectRatio: number;
  likeCount: number;
  likedByMe: boolean;
};

export type PlazaTemplateDocumentPayload = {
  id: string;
  name: string;
  type: ProjectType;
  accent: string;
  thumbnail: ProjectThumbnail;
  pageCount: number;
  document: CanvasDocument;
  assetUrlMap: Record<string, string>;
};

export type FetchPlazaTemplatesResult = {
  items: PlazaTemplateCard[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
};

async function readError(response: Response): Promise<string> {
  const payload = (await response.json().catch(() => ({}))) as { message?: string };
  return payload.message ?? 'Request failed.';
}

const thumbnailToKind: Record<ProjectThumbnail, TemplateArtKind> = {
  finance: 'finance',
  storm: 'chalkboard',
  ranking: 'donut',
  market: 'growth',
  retail: 'radial',
  deck: 'growth',
};

function monogramFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return 'TP';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

export function formatPlazaEditedAt(iso: string): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) {
    return 'Updated recently';
  }
  const deltaMs = Date.now() - time;
  const minutes = Math.floor(deltaMs / 60_000);
  if (minutes < 1) {
    return 'Updated just now';
  }
  if (minutes < 60) {
    return `Updated ${minutes}m ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `Updated ${hours}h ago`;
  }
  const days = Math.floor(hours / 24);
  if (days < 7) {
    return `Updated ${days}d ago`;
  }
  return `Updated ${new Date(time).toLocaleDateString()}`;
}

export function toPlazaTemplateCard(item: PlazaTemplateItem): PlazaTemplateCard {
  return {
    id: item.id,
    title: item.name,
    projectType: item.type,
    tag: PROJECT_TYPE_LABELS[item.type] ?? 'Template',
    kind: thumbnailToKind[item.thumbnail] ?? 'growth',
    accent: item.accent,
    monogram: monogramFromName(item.name),
    metric: String(item.pageCount),
    thumbnail: item.thumbnail,
    previewUrl: item.previewUrl,
    pageCount: item.pageCount,
    authorName: item.authorName,
    editedAt: item.editedAt,
    editedAtLabel: formatPlazaEditedAt(item.editedAt),
    aspectRatio: item.aspectRatio,
    likeCount: Math.max(0, Number(item.likeCount) || 0),
    likedByMe: Boolean(item.likedByMe),
  };
}

/** Search API only runs after more than one character. */
export const PLAZA_SEARCH_MIN_LENGTH = 2;

export function toPlazaSearchQuery(query: string | null | undefined): string {
  const trimmed = (query ?? '').trim();
  return trimmed.length >= PLAZA_SEARCH_MIN_LENGTH ? trimmed : '';
}

export async function fetchPlazaTemplates(input: {
  query?: string;
  type?: PlazaTypeFilter;
  page?: number;
  pageSize?: number;
}): Promise<FetchPlazaTemplatesResult> {
  const params = new URLSearchParams();
  const searchQuery = toPlazaSearchQuery(input.query);
  if (searchQuery) {
    params.set('query', searchQuery);
  }
  if (input.type && input.type !== 'all') {
    params.set('type', input.type);
  }
  params.set('page', String(Math.max(1, input.page ?? 1)));
  params.set('pageSize', String(input.pageSize ?? 24));

  const response = await fetch(`/api/plaza/templates?${params.toString()}`, {
    headers: await authHeaders(),
  });
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  const payload = (await response.json()) as {
    items: PlazaTemplateItem[];
    page: number;
    pageSize: number;
    total: number;
    hasMore: boolean;
  };
  return {
    items: (payload.items ?? []).map(toPlazaTemplateCard),
    page: payload.page,
    pageSize: payload.pageSize,
    total: payload.total,
    hasMore: Boolean(payload.hasMore),
  };
}

export async function fetchPlazaTemplateDocument(
  projectId: string,
): Promise<PlazaTemplateDocumentPayload> {
  const response = await fetch(`/api/plaza/templates/${encodeURIComponent(projectId)}`, {
    headers: await authHeaders(),
  });
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  return (await response.json()) as PlazaTemplateDocumentPayload;
}

export async function togglePlazaTemplateLike(
  projectId: string,
): Promise<{ likeCount: number; likedByMe: boolean }> {
  const response = await fetch(
    `/api/plaza/templates/${encodeURIComponent(projectId)}/like`,
    {
      method: 'POST',
      headers: await authHeaders(),
    },
  );
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  const payload = (await response.json()) as {
    likeCount?: number;
    likedByMe?: boolean;
  };
  return {
    likeCount: Math.max(0, Number(payload.likeCount) || 0),
    likedByMe: Boolean(payload.likedByMe),
  };
}
