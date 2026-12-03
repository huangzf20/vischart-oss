import { defineEventHandler } from 'nitro/h3';
import { loadPublicSharePayload } from '../../../api/_lib/projectShare';
import { json } from '../../lib/http';

/**
 * Public read-only canvas payload for a share token (no auth).
 * Author: Mike
 */

export default defineEventHandler(async (event) => {
  const token = event.context.params?.token;
  if (!token) {
    return json({ code: 'NOT_FOUND', message: 'Share link unavailable.' }, 404);
  }
  try {
    const payload = await loadPublicSharePayload(decodeURIComponent(token));
    if (!payload) {
      return json({ code: 'NOT_FOUND', message: 'Share link unavailable.' }, 404);
    }
    return json(payload);
  } catch (error) {
    console.error('[api/share.get] failed', { error });
    return json({ code: 'NOT_FOUND', message: 'Share link unavailable.' }, 404);
  }
});
