import { defineEventHandler } from 'nitro/h3';
import { listPlazaTemplates, parsePlazaTypeFilter } from '../../../api/_lib/plazaTemplates';
import { authenticateRequest, internalErrorResponse, json } from '../../lib/http';

/**
 * List projects shared to the template plaza (auth required).
 * Only rows with shared_to_plaza=true are returned / searchable.
 * Author: Mike
 */

export default defineEventHandler(async (event) => {
  const auth = await authenticateRequest(event.req);
  if (auth.response) {
    return auth.response;
  }

  try {
    const url = new URL(event.req.url);
    const result = await listPlazaTemplates({
      query: url.searchParams.get('query'),
      type: parsePlazaTypeFilter(url.searchParams.get('type')),
      page: Number(url.searchParams.get('page') ?? '1'),
      pageSize: Number(url.searchParams.get('pageSize') ?? '24'),
      viewerUserId: auth.user.id,
    });
    return json(result);
  } catch (error) {
    return internalErrorResponse(
      'api/plaza/templates.get',
      error,
      { code: 'PLAZA_TEMPLATES_FAILED', message: 'Could not load templates.' },
      { userId: auth.user.id },
    );
  }
});
