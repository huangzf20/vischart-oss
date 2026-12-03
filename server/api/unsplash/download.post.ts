import { defineEventHandler } from 'nitro/h3';
import { triggerUnsplashDownload } from '../../../api/_lib/unsplash';
import { authenticateRequest, internalErrorResponse, json } from '../../lib/http';

export default defineEventHandler(async (event) => {
  const auth = await authenticateRequest(event.req);
  if (auth.response) {
    return auth.response;
  }

  const body = (await event.req.json().catch(() => null)) as { photoId?: unknown } | null;
  const photoId = typeof body?.photoId === 'string' ? body.photoId.trim() : '';
  if (!photoId) {
    return json({ code: 'INVALID_REQUEST', message: 'photoId is required.' }, 400);
  }

  try {
    await triggerUnsplashDownload(photoId);
    return json({ ok: true });
  } catch (error) {
    return internalErrorResponse(
      'api/unsplash/download',
      error,
      {
        code: 'UNSPLASH_DOWNLOAD_FAILED',
        message: 'Unsplash download tracking failed.',
      },
      { userId: auth.user.id },
    );
  }
});
