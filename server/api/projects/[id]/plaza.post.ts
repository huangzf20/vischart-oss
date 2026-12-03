import { defineEventHandler } from 'nitro/h3';
import { setProjectPlazaShare } from '../../../../api/_lib/projectShare';
import { authenticateRequest, json } from '../../../lib/http';

/**
 * Toggle template-plaza sharing flag for a project.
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
  const body = await event.req.json().catch(() => null);
  const shared = (body as { shared?: unknown } | null)?.shared;
  if (typeof shared !== 'boolean') {
    return json({ code: 'INVALID_BODY', message: 'shared must be a boolean.' }, 400);
  }
  try {
    const result = await setProjectPlazaShare({
      userId: auth.user.id,
      projectId,
      shared,
    });
    if (!result) {
      return json({ code: 'NOT_FOUND', message: 'Project not found.' }, 404);
    }
    return json(result);
  } catch (error) {
    console.error('[api/projects/plaza.post] failed', { error, projectId });
    return json(
      { code: 'PLAZA_UPDATE_FAILED', message: 'Could not update gallery sharing.' },
      500,
    );
  }
});
