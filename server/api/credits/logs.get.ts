import { defineEventHandler } from 'nitro/h3';
import { getSupabaseAdmin } from '../../../api/_lib/supabaseAdmin';
import { authenticateRequest, internalErrorResponse, json } from '../../lib/http';

/**
 * Paginated AI request history for the signed-in user.
 * Author: Mike
 */
const MAX_PAGE_SIZE = 50;

function parsePositiveInt(value: string | null, fallback: number, max: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.min(Math.floor(parsed), max) : fallback;
}

export default defineEventHandler(async (event) => {
  const auth = await authenticateRequest(event.req);
  if (auth.response) {
    return auth.response;
  }

  try {
    const url = new URL(event.req.url);
    const page = parsePositiveInt(url.searchParams.get('page'), 1, 10_000);
    const pageSize = parsePositiveInt(url.searchParams.get('pageSize'), 10, MAX_PAGE_SIZE);
    const from = (page - 1) * pageSize;

    const { count, data, error } = await getSupabaseAdmin()
      .from('ai_request_logs')
      .select('id, request_type, status, credits_spent, quantity, created_at', {
        count: 'exact',
      })
      .eq('user_id', auth.user.id)
      .order('created_at', { ascending: false })
      .range(from, from + pageSize - 1);
    if (error) {
      throw new Error(error.message);
    }

    return json({
      items: (data ?? []).map((row) => ({
        createdAt: row.created_at,
        creditsSpent: row.credits_spent,
        id: row.id,
        quantity: row.quantity,
        status: row.status,
        type: row.request_type,
      })),
      page,
      pageSize,
      total: count ?? 0,
    });
  } catch (error) {
    return internalErrorResponse(
      'api/credits/logs',
      error,
      { code: 'CREDITS_LOGS_FAILED', message: 'Could not load credit history.' },
      { userId: auth.user.id },
    );
  }
});
