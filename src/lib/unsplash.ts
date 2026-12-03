import { authHeaders } from './apiAuth';

export type UnsplashSearchType = 'photos' | 'illustrations';

export type UnsplashPhoto = {
  id: string;
  altDescription: string;
  thumbUrl: string;
  regularUrl: string;
  width: number;
  height: number;
  authorName: string;
  authorProfileUrl: string;
  photoUrl: string;
};

export type UnsplashSearchResult = {
  photos: UnsplashPhoto[];
  total: number;
  totalPages: number;
  page: number;
};

export async function searchUnsplashPhotos(input: {
  query: string;
  type: UnsplashSearchType;
  page?: number;
  perPage?: number;
}): Promise<UnsplashSearchResult> {
  const params = new URLSearchParams({
    query: input.query,
    type: input.type,
    page: String(input.page ?? 1),
    perPage: String(input.perPage ?? 20),
  });

  const response = await fetch(`/api/unsplash/search?${params.toString()}`, {
    headers: await authHeaders(),
  });
  const payload = await response.json();

  if (!response.ok) {
    throw new Error(payload.message ?? 'Unsplash search failed.');
  }

  return payload as UnsplashSearchResult;
}

export async function trackUnsplashDownload(photoId: string): Promise<void> {
  await fetch('/api/unsplash/download', {
    method: 'POST',
    headers: await authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ photoId }),
  });
}

export function unsplashAttributionUrl(url: string): string {
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}utm_source=chart&utm_medium=referral`;
}
