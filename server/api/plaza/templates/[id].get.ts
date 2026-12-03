import { defineEventHandler } from 'nitro/h3';
import { loadPlazaTemplateDocument } from '../../../../api/_lib/plazaTemplates';
import { authenticateRequest, internalErrorResponse, json } from '../../../lib/http';

/**
 * Load a plaza template document for cloning into a new project.
 * Rejects projects that are not shared_to_plaza.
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
    const payload = await loadPlazaTemplateDocument(decodeURIComponent(projectId));
    if (!payload) {
      return json({ code: 'NOT_FOUND', message: 'Template not found.' }, 404);
    }
    return json(payload);
  } catch (error) {
    return internalErrorResponse(
      'api/plaza/templates/[id].get',
      error,
      { code: 'PLAZA_TEMPLATE_FAILED', message: 'Could not load template.' },
      { projectId, userId: auth.user.id },
    );
  }
});
