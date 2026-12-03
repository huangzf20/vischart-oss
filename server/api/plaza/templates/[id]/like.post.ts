import { defineEventHandler } from 'nitro/h3';
import { togglePlazaTemplateLike } from '../../../../../api/_lib/plazaTemplates';
import {
  authenticateRequest,
  internalErrorResponse,
  json,
} from '../../../../lib/http';

/**
 * Toggle like on a plaza template for the current user.
 * Author: Mike
 */

export default defineEventHandler(async (event) => {
  const auth = await authenticateRequest(event.req);
  if (auth.response) {
    return auth.response;
  }

  const projectId = event.context.params?.id;
  if (!projectId) {
    return json({ code: 'NOT_FOUND', message: 'Template not found.' }, 404);
  }

  try {
    const result = await togglePlazaTemplateLike({
      projectId: decodeURIComponent(projectId),
      userId: auth.user.id,
    });
    if (!result) {
      return json({ code: 'NOT_FOUND', message: 'Template not found.' }, 404);
    }
    return json(result);
  } catch (error) {
    return internalErrorResponse(
      'api/plaza/templates/[id]/like.post',
      error,
      { code: 'PLAZA_LIKE_FAILED', message: 'Could not update like.' },
      { projectId, userId: auth.user.id },
    );
  }
});
