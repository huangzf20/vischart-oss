import { defineEventHandler } from 'nitro/h3';
import {
  parseExpiresIn,
  upsertProjectShare,
} from '../../../../api/_lib/projectShare';
import { authenticateRequest, json } from '../../../lib/http';

/**
 * Create or update a project's public share link.
 * Author: Mike
 */

function requestOrigin(req: Request): string {
  return req.headers.get('origin') ?? new URL(req.url).origin;
}

export default defineEventHandler(async (event) => {
  const auth = await authenticateRequest(event.req);
  if (auth.response) {
    return auth.response;
  }
  const projectId = event.context.params?.id;
  if (!projectId) {
    return json({ code: 'NOT_FOUND', message: 'Project not found.' }, 404);
  }
  const body = await event.req.json().catch(() => null);
  const expiresIn = parseExpiresIn((body as { expiresIn?: unknown } | null)?.expiresIn);
  if (!expiresIn) {
    return json(
      {
        code: 'INVALID_EXPIRES_IN',
        message: 'expiresIn must be 1d, 7d, 30d, or forever.',
      },
      400,
    );
  }
  try {
    const result = await upsertProjectShare({
      userId: auth.user.id,
      projectId,
      expiresIn,
      origin: requestOrigin(event.req),
    });
    if (!result.ok) {
      return result.reason === 'not_saved'
        ? json(
            {
              code: 'PROJECT_NOT_SAVED',
              message: 'Save this canvas before sharing it.',
            },
            409,
          )
        : json({ code: 'NOT_FOUND', message: 'Project not found.' }, 404);
    }
    return json({
      token: result.status.token,
      url: result.status.url,
      expiresAt: result.status.expiresAt,
    });
  } catch (error) {
    console.error('[api/projects/share.post] failed', { error, projectId });
    return json(
      { code: 'SHARE_UPDATE_FAILED', message: 'Could not update share link.' },
      500,
    );
  }
});
