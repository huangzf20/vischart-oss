import { defineEventHandler } from 'nitro/h3';
import {
  getOwnedProjectShare,
  toShareStatus,
} from '../../../../api/_lib/projectShare';
import { authenticateRequest, json } from '../../../lib/http';

/**
 * Owner share status for the Share dialog.
 * Author: Mike
 */

function requestOrigin(req: Request): string {
  const origin = req.headers.get('origin');
  if (origin) {
    return origin;
  }
  return new URL(req.url).origin;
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
  try {
    const row = await getOwnedProjectShare(auth.user.id, projectId);
    if (!row || row.status === 'trashed') {
      return json({ code: 'NOT_FOUND', message: 'Project not found.' }, 404);
    }
    return json(toShareStatus(row, requestOrigin(event.req)));
  } catch (error) {
    console.error('[api/projects/share.get] failed', { error, projectId });
    return json(
      { code: 'SHARE_STATUS_FAILED', message: 'Could not load share status.' },
      500,
    );
  }
});
