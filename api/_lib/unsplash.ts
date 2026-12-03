import type { UnsplashPhoto, UnsplashSearchType } from '../../src/lib/unsplash';
import { getEnv } from './localEnv';

const UNSPLASH_API = 'https://api.unsplash.com';

type UnsplashApiPhoto = {
  id: string;
  width: number;
  height: number;
  alt_description: string | null;
  description: string | null;
  urls: {
    thumb: string;
    small: string;
    regular: string;
  };
  user: {
    name: string;
    links: {
      html: string;
    };
  };
  links: {
    html: string;
    download_location: string;
  };
};

type UnsplashSearchResponse = {
  total: number;
  total_pages: number;
  results: UnsplashApiPhoto[];
};

export function getUnsplashAccessKey(): string {
  const key = getEnv('UNSPLASH_ACCESS_KEY');
  if (!key) {
    throw new Error('UNSPLASH_ACCESS_KEY is not configured.');
  }
  return key;
}

export function buildUnsplashSearchQuery(query: string, type: UnsplashSearchType): string {
  const trimmed = query.trim();
  if (type === 'illustrations') {
    return trimmed ? `${trimmed} illustration` : 'illustration';
  }
  return trimmed || 'nature';
}

function mapPhoto(photo: UnsplashApiPhoto): UnsplashPhoto {
  return {
    id: photo.id,
    altDescription: photo.alt_description ?? photo.description ?? 'Unsplash photo',
    thumbUrl: photo.urls.small ?? photo.urls.thumb,
    regularUrl: photo.urls.regular,
    width: photo.width,
    height: photo.height,
    authorName: photo.user.name,
    authorProfileUrl: photo.user.links.html,
    photoUrl: photo.links.html,
  };
}

export async function searchUnsplash(input: {
  query: string;
  type: UnsplashSearchType;
  page: number;
  perPage: number;
}): Promise<{ photos: UnsplashPhoto[]; total: number; totalPages: number }> {
  const accessKey = getUnsplashAccessKey();
  const searchQuery = buildUnsplashSearchQuery(input.query, input.type);
  const params = new URLSearchParams({
    query: searchQuery,
    page: String(input.page),
    per_page: String(input.perPage),
    order_by: 'relevant',
  });

  const response = await fetch(`${UNSPLASH_API}/search/photos?${params.toString()}`, {
    headers: {
      Authorization: `Client-ID ${accessKey}`,
      'Accept-Version': 'v1',
    },
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Unsplash API error (${response.status}): ${body}`);
  }

  const data = (await response.json()) as UnsplashSearchResponse;
  return {
    photos: data.results.map(mapPhoto),
    total: data.total,
    totalPages: data.total_pages,
  };
}

export async function triggerUnsplashDownload(photoId: string): Promise<void> {
  const accessKey = getUnsplashAccessKey();
  const response = await fetch(`${UNSPLASH_API}/photos/${photoId}/download`, {
    headers: {
      Authorization: `Client-ID ${accessKey}`,
      'Accept-Version': 'v1',
    },
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Unsplash download tracking failed (${response.status}): ${body}`);
  }
}
