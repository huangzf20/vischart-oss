import { defineEventHandler } from 'nitro/h3';
import type { UnsplashSearchType } from '../../../src/lib/unsplash';
import { searchUnsplash } from '../../../api/_lib/unsplash';
import { authenticateRequest, internalErrorResponse, json } from '../../lib/http';

function parsePositiveInt(value: string | null, fallback: number, max: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 1
    ? Math.min(Math.floor(parsed), max)
    : fallback;
}

export default defineEventHandler(async (event) => {
  const auth = await authenticateRequest(event.req);
  if (auth.response) {
    return auth.response;
  }

  try {
    const url = new URL(event.req.url);
    const query = url.searchParams.get('query') ?? '';
    const type: UnsplashSearchType =
      url.searchParams.get('type') === 'illustrations' ? 'illustrations' : 'photos';
    const page = parsePositiveInt(url.searchParams.get('page'), 1, 100);
    const perPage = parsePositiveInt(url.searchParams.get('perPage'), 20, 30);
    const result = await searchUnsplash({ page, perPage, query, type });

    return json({
      page,
      photos: result.photos,
      total: result.total,
      totalPages: result.totalPages,
    });
  } catch (error) {
    return internalErrorResponse(
      'api/unsplash/search',
      error,
      { code: 'UNSPLASH_SEARCH_FAILED', message: 'Unsplash search failed.' },
      { userId: auth.user.id },
    );
  }
});
