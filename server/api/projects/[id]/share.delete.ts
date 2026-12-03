import { defineEventHandler } from 'nitro/h3';
import { clearProjectShare } from '../../../../api/_lib/projectShare';
import { authenticateRequest, json } from '../../../lib/http';

/**
 * Turn off sharing for a project (clear share token).
 * Author: Mike
 */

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
    const ok = await clearProjectShare(auth.user.id, projectId);
    if (!ok) {
      return json({ code: 'NOT_FOUND', message: 'Project not found.' }, 404);
    }
    return json({ ok: true });
  } catch (error) {
    console.error('[api/projects/share.delete] failed', { error, projectId });
    return json(
      { code: 'SHARE_CLEAR_FAILED', message: 'Could not turn off sharing.' },
      500,
    );
  }
});
